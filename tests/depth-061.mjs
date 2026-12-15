// Depth proof for 061-country-rumble: node tests/depth-061.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ANTHEM charge claim 60-99 +2 attack/+10 shield / 100
// OFF-KEY leader -8 HP, BLITZ/BUNKER first-to-3 vote with real effects,
// arena QUAKE vs BRACE x3 + expiry leader -12 HP, RALLY x3 weakest-nation
// comeback, GOLDEN FLAG every 5 gifts + shield, Rumble Ranks XP persisted
// in localStorage), normal country/like/gift flow unchanged, ceremony
// guard, per-round reset with XP persisting, 0 pageerrors, screenshots
// tests/screenshots/depth/061-*.png. Lobby is only 3.5s, so exact HP/shield
// assertions run inside the lobby; battle-phase assertions use ranges.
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
const URL1 = `http://127.0.0.1:${port}/games/061-country-rumble/?sim=1`;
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
  await page.waitForTimeout(450); // gift queue FIFO gap 350ms + run, inside 3.5s lobby
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function poll(fn, timeoutMs) {
  const t0 = Date.now();
  let s = await state();
  while (!fn(s) && Date.now() - t0 < timeoutMs) { await page.waitForTimeout(200); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk (906 baseline) ----
let s = await state();
check('idle defaults: lobby, charge 0, no votes/mode, no quake/rally/flag/shield/crew, periodic quake armed, 0 countries',
  s.phase === 'lobby' && s.charge === 0 && s.anthems === 0 && s.blitzVotes === 0 && s.bunkerVotes === 0 &&
  s.mode === null && s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.topCrew === null && Object.keys(s.countries).length === 0 && s.viewers === 0 &&
  s.quakes === 0 && s.quakeInMs > 0 && s.quakeInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} quakeInMs=${s.quakeInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cr-header'), scene: r('#cr-scene'),
    cta: document.getElementById('cr-cta').textContent, ctaBottom: r('#cr-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=906px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 906 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches ANTHEM/BLITZ/BRACE/FLAG', /ANTHEM/.test(rects.cta) && /BLITZ/.test(rects.cta) &&
  /BRACE/.test(rects.cta) && /FLAG/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '061-idle.png') });

// ---- 2) normal country/like/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'india' }]);
s = await gift('Liam', 10); // small heal (HP capped), charge 6+6
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // morale +5 attack, charge +2
s = await state();
check('normal join/gift/likes: Ava BR/Liam IN, charge 14, BR attack +5, Liam 15 pts/6 XP, giftsSeen 1',
  s.viewerInfo.Ava.country === 'BR' && s.viewerInfo.Liam.country === 'IN' &&
  s.charge === 14 && s.countries.BR.attack === 5 && s.countries.IN.hp === 100 &&
  s.viewerInfo.Liam.points === 15 && s.crew.Liam.xp === 6 && s.giftsSeen === 1 && s.mode === null,
  `charge=${s.charge} BR=${JSON.stringify(s.countries.BR)}`);
await emit([ // BRACE no quake, RALLY not open, FLAG none pending, QUAKE <3 real viewers
  { type: 'comment', name: 'Cleo', text: 'BRACE' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'FLAG' }, { type: 'comment', name: 'Finn', text: 'QUAKE' }]);
s = await state();
check('BRACE/RALLY/FLAG/QUAKE with nothing active: no-op, no XP, charge/viewers untouched',
  s.braceWins === 0 && s.rallyWins === 0 && s.flagClaims === 0 && s.quakes === 0 &&
  s.charge === 14 && s.viewers === 2 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `charge=${s.charge} viewers=${s.viewers}`);
await comment('Hank', 'anthem please'); // exact-word only: normal hype comment
s = await state();
check('"anthem please" is not a command: Hank teamless, hype 1, charge 17, Hank 1 XP, no anthem sung',
  !s.viewerInfo.Hank && s.hype === 1 && s.charge === 17 && s.anthems === 0 && s.crew.Hank.xp === 1,
  `hype=${s.hype} charge=${s.charge}`);

// ---- 3) BLITZ/BUNKER vote: switchable, first to 3, both effects real ----
await reset();
await comment('Ava3', 'Brazil'); // charge 3
await emit([{ type: 'comment', name: 'Ben', text: 'BLITZ' },
  { type: 'comment', name: 'Cleo', text: 'bunker' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BLITZ' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'BLITZ' }]); // duplicate vote
s = await state();
check('BLITZ leading 2-0 after switch, duplicate no-op: no plan yet, voters +2 XP, nobody new joined',
  s.mode === null && s.blitzVotes === 2 && s.bunkerVotes === 0 && s.crew.Cleo.xp === 2 && s.viewers === 1,
  `mode=${s.mode} votes=${s.blitzVotes}-${s.bunkerVotes}`);
await comment('Dave', 'BLITZ'); // third blitz vote
s = await state();
check('first to 3: BLITZ war plan for ~45s, votes reset',
  s.mode === 'blitz' && s.blitzVotes === 0 && s.bunkerVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Ava3', count: 10 }]); // 1 bucket, blitz doubles it
s = await state();
check('BLITZ effect: 10 likes grant +2 attack (not +1), charge 3',
  s.countries.BR.attack === 2 && s.charge === 3,
  `attack=${s.countries.BR.attack} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Eve', text: 'BUNKER' },
  { type: 'comment', name: 'Finn', text: 'BUNKER' }, { type: 'comment', name: 'Grace', text: 'BUNKER' }]);
s = await state();
check('fresh vote first to 3: BUNKER replaces BLITZ', s.mode === 'bunker' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Maya', 199); // joins BR, medium: fighter + shield 15+15 bunker
check('BUNKER effect: medium gift shield +30 (15+15), fighters 2, charge 13, Maya 8 XP',
  s.viewerInfo.Maya.country === 'BR' && s.countries.BR.shield === 30 &&
  s.countries.BR.fighters === 2 && s.charge === 13 && s.crew.Maya.xp === 8,
  `BR=${JSON.stringify(s.countries.BR)} charge=${s.charge}`);
s = await gift('Maya', 10); // small gift bunker shield +5
check('BUNKER effect: small gift adds +5 shield (35 before any battle absorb), charge 19, giftsSeen 2',
  s.countries.BR.shield >= 5 && s.charge === 19 && s.giftsSeen === 2,
  `shield=${s.countries.BR.shield} charge=${s.charge}`);

// ---- 4) ANTHEM charges then sings at 60 ----
await reset();
await emit([{ type: 'comment', name: 'Ava4', text: 'Brazil' },
  { type: 'comment', name: 'Liam4', text: 'India' }]); // charge 6
await emit(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9']
  .map(n => ({ type: 'comment', name: n, text: 'ANTHEM' }))); // 9 taps +54 = 60
s = await state();
check('ANTHEM taps charge to 60 (window), no anthem sung yet, tappers joined nations',
  s.charge === 60 && s.anthems === 0 && s.viewers === 11,
  `charge=${s.charge} viewers=${s.viewers}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows ANTHEM ready/vote/flag/rank',
  /ANTHEM 60/.test(stripDom.charge) && /BLITZ 0/.test(stripDom.vote) &&
  /flag 0\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '061-feature.png') });
await comment('Ava4', 'ANTHEM'); // sings: BR +2 attack, +10 shield, +15 pts
s = await state();
check('ANTHEM at 60: sung, charge spent, BR attack +2/shield 10, Ava4 20 pts, Ava4 Flagbearer (11 XP)',
  s.anthems === 1 && s.charge === 0 && s.countries.BR.attack === 2 && s.countries.BR.shield >= 5 && // +10, battle may absorb
  s.viewerInfo.Ava4.points === 20 && s.crew.Ava4.xp === 11 && s.crew.Ava4.rank === 1,
  `anthems=${s.anthems} BR=${JSON.stringify(s.countries.BR)}`);

// ---- 5) charge hitting 100 unspent: OFF-KEY ANTHEM ----
await reset();
await emit([{ type: 'comment', name: 'Ava5', text: 'Brazil' },
  { type: 'comment', name: 'Liam5', text: 'India' }]); // charge 6
await emit(['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9']
  .map(n => ({ type: 'comment', name: n, text: 'ANTHEM' }))); // taps +54 = 60
await emit(Array.from({ length: 13 }, (_, i) => 'N' + i)
  .map(n => ({ type: 'comment', name: n, text: 'go go go' }))); // chat +39 = 99 (ANTHEM would sing)
s = await state();
check('charge at 99 (window edge), no fizzle yet, both nations 100 HP',
  s.charge === 99 && s.fizzles === 0 && s.countries.BR.hp === 100 && s.countries.IN.hp === 100,
  `charge=${s.charge}`);
await comment('N99', 'go go go'); // +3 = 102 unspent -> off-key, leader BR -8
s = await state();
check('charge hitting 100 unspent: OFF-KEY ANTHEM, leader BR 92 HP, IN holds 100, charge spent',
  s.fizzles === 1 && s.charge === 0 && s.countries.BR.hp === 92 && s.countries.IN.hp === 100,
  `fizzles=${s.fizzles} BR=${s.countries.BR.hp} IN=${s.countries.IN.hp}`);

// ---- 6) arena QUAKE vs BRACE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava6', text: 'Brazil' },
  { type: 'comment', name: 'Liam6', text: 'India' },
  { type: 'comment', name: 'Maya6', text: 'Turkey' }]); // charge 9, 3 real viewers
await comment('Chaos1', 'QUAKE');
s = await state();
check('QUAKE spotted: hazard on, BRACE open, spotter tally up',
  s.quakeActive === true && s.quakes === 1 && s.brace === 0 &&
  s.topQuakeCaller.name === 'Chaos1' && s.viewers === 3,
  `quakes=${s.quakes} brace=${s.brace}`);
await page.screenshot({ path: path.join(OUT, '061-hazard.png') });
await comment('Chaos2', 'QUAKE'); // active / 20s cooldown
s = await state();
check('second QUAKE inside cooldown is a no-op', s.quakes === 1, `quakes=${s.quakes}`);
await emit([{ type: 'comment', name: 'L1', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' }]); // duplicate
s = await state();
check('BRACE x2 distinct (duplicate ignored): quake still shaking at 2/3',
  s.brace === 2 && s.braceWins === 0 && s.quakeActive === true, `brace=${s.brace}`);
await comment('L3', 'BRACE');
s = await state();
check('3rd BRACE steadies the arena: +10 charge (19), brace crew +5 XP each, nations intact',
  s.braceWins === 1 && s.brace === null && s.quakeActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5 && s.countries.BR.hp >= 55, // battle may start during hazard shot
  `wins=${s.braceWins} charge=${s.charge}`);

// ---- 7) GOLDEN FLAG at 5th gift; shield absorbs OFF-KEY penalty ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'India' }]); // charge 6
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ava', coins: 10 })));
s = await poll(x => x.goldenPending === 1, 8000); // gift FIFO drains (slow headless)
check('5th gift: GOLDEN FLAG pending, charge 36, Ava Captain (26 XP), 55 pts',
  s.goldenPending === 1 && s.giftsSeen === 5 && s.charge === 36 &&
  s.crew.Ava.xp === 26 && s.crew.Ava.rank === 2 && s.viewerInfo.Ava.points === 55,
  `golden=${s.goldenPending} charge=${s.charge} phase=${s.phase}`);
await comment('Vic', 'FLAG'); // claims: joins BR, +15 shield, +20 pts, golden shield
s = await state();
check('FLAG claims golden flag: Vic on BR, shield up, Vic 25 pts/15 XP',
  s.flagClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.viewerInfo.Vic.country === 'BR' && s.countries.BR.shield >= 5 &&
  s.viewerInfo.Vic.points === 25 && s.crew.Vic.xp === 15,
  `claims=${s.flagClaims} shield=${s.countries.BR.shield} phase=${s.phase}`);
await emit(Array.from({ length: 22 }, (_, i) => 'F' + i)
  .map(n => ({ type: 'comment', name: n, text: 'sing sing' }))); // chat +66: 36->102 overflow
s = await state();
check('off-key overflow: golden shield absorbs the leader penalty (shield spent, charge 0)',
  s.fizzles === 1 && s.charge === 0 && s.shield === false && s.shieldedPenalties === 1,
  `fizzles=${s.fizzles} shielded=${s.shieldedPenalties} phase=${s.phase}`);

// ---- 7b) quake expiry penalty (fresh lobby, expiry lands mid-battle) ----
await reset();
await emit([{ type: 'comment', name: 'Ava7', text: 'Brazil' },
  { type: 'comment', name: 'Liam7', text: 'India' },
  { type: 'comment', name: 'Maya7', text: 'Turkey' }]); // charge 9, 3 real viewers
await comment('Chaos7', 'QUAKE');
s = await state();
check('quake incoming for expiry test', s.quakeActive === true && s.brace === 0 && s.charge === 9,
  `quakes=${s.quakes} phase=${s.phase}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
const totalHp = Object.values(s.countries).reduce((a, c) => a + c.hp, 0);
check('quake expiry: quake wins, leader cracked -12 (total HP <=288 of 300, combat only lowers), charge holds',
  s.quakeWins === 1 && s.quakeActive === false && s.brace === null &&
  s.shieldedPenalties === 0 && s.charge === 9 && totalHp <= 288,
  `wins=${s.quakeWins} phase=${s.phase} totalHp=${totalHp}`);

// ---- 8) RALLY x3 weakest-nation comeback (mid-battle join at 60 HP) ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'India' }]);
s = await poll(x => x.phase === 'battle', 6000);
check('battle starts with 2 real nations (no bots needed)',
  s.phase === 'battle' && Object.keys(s.countries).length === 2, `phase=${s.phase}`);
await comment('Maya', 'Turkey'); // mid-battle spawn 60 HP, trails leader 25+
s = await poll(x => x.rallyCode === 'TR', 3000);
check('Turkey spawns at 60 HP trailing by 25+: RALLY comeback opens for TR',
  s.rally === 0 && s.rallyCode === 'TR' && s.countries.TR.hp <= 60,
  `rally=${s.rally}/${s.rallyCode} TR=${s.countries.TR.hp}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
const trHpBefore = s.countries.TR.hp;
await comment('W3', 'RALLY');
s = await state();
await page.screenshot({ path: path.join(OUT, '061-rally.png') });
check('3rd RALLY surges Turkey +25 HP/+1 attack, rally crew +10 XP, comeback spent',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.countries.TR.attack === 1 && s.countries.TR.hp >= trHpBefore + 10 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} TR=${JSON.stringify(s.countries.TR)}`);

// ---- 9) Rumble Ranks XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (W1 10 XP Flagbearer on top), charge fresh',
  s.topCrew && s.topCrew.name === 'W1' && s.topCrew.xp === 10 && s.topCrew.rank === 'Flagbearer' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('061-country-rumble-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) ceremony guard; next round resets depth, XP persists ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'India' }]); // charge 6
s = await poll(x => x.phase === 'ceremony', 18000); // lobby 3.5s + battle 9s timer
check('round reaches ceremony on the timer, charge 6 banked',
  s.phase === 'ceremony' && s.charge === 6 && !!s.winner,
  `phase=${s.phase} winner=${s.winner} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ANTHEM' }, { type: 'comment', name: 'Dan', text: 'BLITZ' },
  { type: 'comment', name: 'Eve', text: 'BRACE' }, { type: 'comment', name: 'Finn', text: 'FLAG' }]);
s = await gift('Leo', 10); // gift during ceremony: normal heal only, no depth effects
await page.screenshot({ path: path.join(OUT, '061-results.png') });
check('ceremony guard: depth words + gift are no-ops (charge/votes/flag frozen, no Leo XP)',
  s.phase === 'ceremony' && s.anthems === 0 && s.blitzVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.flagClaims === 0 && s.charge === 6 && s.giftsSeen === 0 && !s.crew.Leo,
  `phase=${s.phase} charge=${s.charge} giftsSeen=${s.giftsSeen}`);
s = await poll(x => x.phase === 'lobby', 16000); // ceremony 12s -> next round
check('next round auto-starts: depth reset, nations cleared, crew XP persists (Ava 1), round 2',
  s.phase === 'lobby' && s.round === 2 && s.charge === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 &&
  Object.keys(s.countries).length === 0 && s.crew.Ava.xp === 1,
  `phase=${s.phase} round=${s.round} charge=${s.charge} countries=${Object.keys(s.countries)}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['Brazil', 'India', 'Turkey', 'ANTHEM', 'BLITZ', 'BUNKER', 'QUAKE', 'BRACE', 'RALLY', 'FLAG'];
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
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (charge 75, quake brace 2/3, 3 gifts, 12 crew)',
  s.totalGifts === 3 && s.giftsSeen === 3 && s.charge === 75 && s.anthems === 0 && s.fizzles === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === null && s.blitzVotes === 2 && s.bunkerVotes === 2 &&
  s.quakes === 1 && s.quakeActive === true && s.brace === 2 &&
  s.rally === null && Object.keys(s.countries).length >= 3,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} countries=${Object.keys(s.countries)} votes=${s.blitzVotes}-${s.bunkerVotes}`);
await page.screenshot({ path: path.join(OUT, '061-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '061-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-061: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
