// Depth proof for 089-world-conquest: node tests/depth-089.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (war-drum DRUM claim 60-99 +25 soldiers/tank incl. 59 pump /
// 60 / 99 boundaries, 100 mutiny floored at 5 soldiers with territories safe,
// BLITZ/FORTIFY first-to-3 war vote with real march-rally +3 and gift +5
// effects, DESERTION x3 distinct vs RALLY x3 + expiry trim + shield block,
// REINFORCE x3 weakest-army comeback re-armed per map, GOLDEN BANNER every
// 5 gifts +shield, General XP ranks persisted in localStorage), normal
// country/ME landing, like remainder, gift tiers, share/follow/join flow
// unchanged (depth words intercepted before land/march and never land or
// march themselves; only a successful DRUM/BANNER benefit lands an army),
// 0 pageerrors, screenshots tests/screenshots/depth/089-*.png. Exact
// accounting uses sync before/after snapshots so queued dice battles
// (850ms) and the 12s test session timer cannot interleave; hazard expiry
// waits are the 8s counter window, comeback re-arm waits out one map
// (12s session + 6s ruler).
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
const URL1 = `http://127.0.0.1:${port}/games/089-world-conquest/?sim=1`;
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
// emit + read before/after in one JS turn so dice battles/timers cannot interleave
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const army = (st, name) => st.armies.find(a => a.name === name) || null;

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: no armies, drum 0, no votes/mode/desertion/comeback/banner/shield/crew, periodic desertion armed, 30 neutral territories',
  s.armyCount === 0 && s.charge === 0 && s.drumClaims === 0 && s.blitzVotes === 0 &&
  s.fortifyVotes === 0 && s.warMode === null && s.goldenPending === 0 && s.comeback === null &&
  s.shield === false && s.desertionVotes === 0 && s.topCrew === null && s.phase === 'war' &&
  s.territories.length === 30 && s.territories.every(t => t.owner === null) &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} mode=${s.warMode} hazardInMs=${s.hazardInMs} armies=${s.armyCount}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#wc-header'),
    scene: r('#wc-scene'), cta: document.getElementById('wc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 951px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 950 && rects.scene.height <= 952,
  JSON.stringify(rects));
check('CTA teaches DRUM/RALLY/BANNER', /DRUM/.test(rects.cta) && /RALLY/.test(rects.cta) && /BANNER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '089-idle.png') });

// ---- 2) inactive depth words land/march nothing; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'RALLY' },
  { type: 'comment', name: 'Dan', text: 'REINFORCE' },
  { type: 'comment', name: 'Eve', text: 'BANNER' },
]); // nothing active: no army, no charge, no XP
s = r.after;
check('RALLY/REINFORCE/BANNER with nothing active: no army landed, no charge/XP',
  s.armyCount === 0 && !army(s, 'Cleo') && !army(s, 'Dan') && !army(s, 'Eve') &&
  s.charge === 0 && s.rallyWins === 0 && s.comebackWins === 0 &&
  s.bannerClaims === 0 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `armies=${s.armyCount} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'drum please' }]); // not exact-match
s = r.after;
check('"drum please" is not a command: unlanded prompt only, no army/charge/XP/claim',
  s.armyCount === 0 && !army(s, 'Hank') && s.charge === 0 && s.drumClaims === 0 && !s.crew.Hank,
  `armies=${s.armyCount} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'join', name: 'Ava' },                          // prompt only, no army
  { type: 'comment', name: 'Ava', text: 'Canada' },       // land 10, drum 3, 1 XP
  { type: 'comment', name: 'Liam', text: 'me' },          // land 10 independent, drum 6
  { type: 'comment', name: 'Maya', text: 'Brazil' },      // land 10, drum 9
  { type: 'like', name: 'Ava', count: 5 },                // remainder 5, +0
  { type: 'like', name: 'Ava', count: 5 },                // batch of 10: +1 soldier, drum 10
  { type: 'gift', name: 'Liam', coins: 10 },              // small +10, drum 16
  { type: 'share', name: 'Maya' },                        // +5, drum 21
  { type: 'follow', name: 'Ethan' },                      // land 20, drum 26
]);
s = r.after;
check('join prompt, country/ME landings, like remainder, small gift, share, follow unchanged: soldiers/drum 26 exact, 4 territories held',
  s.armyCount === 4 && army(s, 'Ava').soldiers === 11 && army(s, 'Ava').country === 'Canada' &&
  army(s, 'Liam').soldiers === 20 && army(s, 'Liam').country === 'Independent' &&
  army(s, 'Maya').soldiers === 15 && army(s, 'Ethan').soldiers === 20 &&
  s.armies.reduce((n, a) => n + a.territories, 0) === 4 && s.charge === 26 &&
  s.battlesFought === 0 && s.crew.Ava.xp === 1 && s.crew.Liam.xp === 6 &&
  s.crew.Maya.xp === 4 && s.crew.Ethan.xp === 5 && s.totalJoins === 1,
  `armies=${s.armyCount} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'gift', name: 'Maya', coins: 199 },   // medium: land 10 +25 +tank, drum 10
  { type: 'gift', name: 'Noah', coins: 999 },   // large: land 10 +60 +plane, battle queued, drum 24
]);
s = r.after;
check('medium/large gifts unchanged: Maya 35 +tank, Noah 70 +plane, battle queued not resolved, drum 24',
  army(s, 'Maya').soldiers === 35 && army(s, 'Maya').tanks === 1 &&
  army(s, 'Noah').soldiers === 70 && army(s, 'Noah').planes === 1 &&
  s.battlesFought === 0 && s.charge === 24 && s.crew.Maya.xp === 8 && s.crew.Noah.xp === 20,
  `charge=${s.charge} battles=${s.battlesFought}`);

// ---- 3) BLITZ/FORTIFY war vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BLITZ' },
  { type: 'comment', name: 'Ben', text: 'fortify' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BLITZ' }]);
s = await state();
check('BLITZ leading 2-1 but under 3: no war mode, voters +2 XP, no army/charge',
  s.warMode === null && s.blitzVotes === 2 && s.fortifyVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && s.armyCount === 0 && !army(s, 'Ava'),
  `mode=${s.warMode} votes=${s.blitzVotes}-${s.fortifyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FORTIFY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FORTIFY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.warMode === null && s.blitzVotes === 1 && s.fortifyVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.blitzVotes}-${s.fortifyVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'FORTIFY' }]); // third fortify vote
s = await state();
check('first to 3: FORTIFY war for ~45s, votes reset, Dave landed no army',
  s.warMode === 'fortify' && s.blitzVotes === 0 && s.fortifyVotes === 0 &&
  s.modeRemainingMs > 40000 && !army(s, 'Dave'),
  `mode=${s.warMode} remaining=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'gift', name: 'Frank', coins: 10 }]);
s = r.after;
check('FORTIFY effect: small gift lands Frank at 25 (10+10+5 extra), drum 6',
  army(s, 'Frank').soldiers === 25 && s.charge === 6 && s.giftsSeen === 1 && s.crew.Frank.xp === 5,
  `soldiers=${army(s, 'Frank').soldiers} charge=${s.charge} xp=${s.crew.Frank && s.crew.Frank.xp} battles=${s.battlesFought}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'BLITZ' },
  { type: 'comment', name: 'Jack', text: 'BLITZ' }, { type: 'comment', name: 'Kim', text: 'BLITZ' }]);
s = await state();
check('fresh vote first to 3: BLITZ war replaces FORTIFY', s.warMode === 'blitz' && s.modeRemainingMs > 40000,
  `mode=${s.warMode}`);
r = await emitAround([{ type: 'comment', name: 'Frank', text: 'charge!' }]);
s = r.after;
check('BLITZ effect: comment march rallies +3 (25->28) before the queued battle, drum 9, Frank 6 XP',
  army(s, 'Frank').soldiers === 28 && s.charge === 9 && s.crew.Frank.xp === 6 && s.battlesFought === r.before.battlesFought,
  `soldiers=${army(s, 'Frank').soldiers} charge=${s.charge} xp=${s.crew.Frank && s.crew.Frank.xp} battles=${s.battlesFought}`);

// ---- 4) DRUM pump, GOLDEN BANNER at 5th gift, drum to 61, claim ----
await reset();
await comment('Mia', 'DRUM'); // under 60: pumps drum +6, no army/XP
s = await state();
check('DRUM under 60 pumps drum: charge 6, no claim, no army/XP',
  s.charge === 6 && s.drumClaims === 0 && s.armyCount === 0 && !army(s, 'Mia') && !s.crew.Mia,
  `charge=${s.charge}`);
r = await emitAround(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
s = r.after;
check('5 small gifts: each lands at 20 soldiers, drum 36, GOLDEN BANNER pending',
  s.charge === 36 && s.giftsSeen === 5 && s.goldenPending === 1 &&
  s.armyCount === 5 && army(s, 'Ruby').soldiers === 20,
  `charge=${s.charge} golden=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BANNER' }]);
s = r.after;
check('BANNER claims golden banner: Vic lands at 30, shield up, 15 XP Soldier on top',
  s.bannerClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  army(s, 'Vic').soldiers === 30 && s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 &&
  s.topCrew.name === 'Vic',
  `topCrew=${JSON.stringify(s.topCrew)}`);
r = await emitAround([
  { type: 'share', name: 'Ava' },        // +5 soldiers, drum 41
  { type: 'follow', name: 'Liam' },      // +20 soldiers, drum 46
  { type: 'comment', name: 'Heidi', text: 'Canada' }, // land 10, drum 49
  { type: 'comment', name: 'Nina', text: 'DRUM' },    // pump 55, no army
  { type: 'comment', name: 'Omar', text: 'DRUM' },    // pump 61 (DRUM window), no army
]);
s = r.after;
check('share/follow/landing/pumps charge drum to 61, pumpers land no army',
  s.charge === 61 && army(s, 'Ava').soldiers === 25 && army(s, 'Liam').soldiers === 40 &&
  !army(s, 'Nina') && !army(s, 'Omar'),
  `charge=${s.charge} armies=${s.armyCount}`);
const stripDom = await page.evaluate(() => ({
  drum: document.getElementById('d-drum').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows DRUM ready/vote/context/rank',
  /DRUM 61/.test(stripDom.drum) && /BLITZ 0/.test(stripDom.vote) &&
  /shield/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '089-feature.png') });
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'DRUM' }]); // claim at 61
s = r.after;
check('DRUM at 61: surge Vic 30->55 +tank, drum spent, Vic 25 XP Sergeant',
  s.drumClaims === 1 && s.charge === 0 && army(s, 'Vic').soldiers === 55 &&
  army(s, 'Vic').tanks === 1 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2,
  `soldiers=${army(s, 'Vic').soldiers} charge=${s.charge}`);
// exact claim at 60 by a brand-new viewer: benefit lands the army
await reset();
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'DRUM' })));
s = await state();
check('ten pumps charge drum to exactly 60, no armies/XP',
  s.charge === 60 && s.armyCount === 0 && Object.keys(s.crew).length === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vince', text: 'DRUM' }]);
s = r.after;
check('DRUM claim at exactly 60 by new viewer: lands at 35 +tank, drum spent, 10 XP',
  s.drumClaims === 1 && s.charge === 0 && army(s, 'Vince').soldiers === 35 &&
  army(s, 'Vince').tanks === 1 && army(s, 'Vince').territories === 1 && s.crew.Vince.xp === 10,
  `soldiers=${army(s, 'Vince').soldiers}`);
// 59 boundary: DRUM pumps instead of claiming; 99 boundary: claim succeeds
await reset();
await emit(Array.from({ length: 9 }, (_, i) => ({ type: 'comment', name: 'PumpB' + i, text: 'DRUM' }))); // 54
r = await emitAround([
  { type: 'comment', name: 'Heidi', text: 'Canada' }, // land 10, drum 57
  { type: 'like', name: 'Heidi', count: 20 },         // +2 soldiers, drum 59
]);
s = r.after;
check('drum at 59 (claim-window edge), no claim yet',
  s.charge === 59 && s.drumClaims === 0 && army(s, 'Heidi').soldiers === 12,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Mia', text: 'DRUM' }]); // at 59: pump, not claim
s = r.after;
check('DRUM at 59 pumps to 65 instead of claiming, Mia lands no army',
  s.charge === 65 && s.drumClaims === 0 && !army(s, 'Mia'),
  `charge=${s.charge} claims=${s.drumClaims}`);
r = await emitAround([{ type: 'comment', name: 'Nina', text: 'DRUM' }]); // now in window: claim (fresh viewer: engine dedupes Mia's repeat)
s = r.after;
check('DRUM at 65 claims: Nina lands at 35 +tank, drum spent',
  s.drumClaims === 1 && s.charge === 0 && army(s, 'Nina').soldiers === 35 && army(s, 'Nina').tanks === 1,
  `soldiers=${army(s, 'Nina') && army(s, 'Nina').soldiers} charge=${s.charge}`);
await reset();
await emit(Array.from({ length: 9 }, (_, i) => ({ type: 'comment', name: 'PumpC' + i, text: 'DRUM' }))); // 54 (a 10th pump would claim at 60)
await emit(Array.from({ length: 15 }, (_, i) => ({ type: 'comment', name: 'LandC' + i, text: 'Canada' }))); // landings +3 each: drum 99
s = await state();
check('drum at 99 (claim-window edge), no mutiny yet',
  s.charge === 99 && s.overflows === 0 && s.drumClaims === 0 && army(s, 'LandC0').soldiers === 10,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'LandC0', text: 'DRUM' }]); // claim at 99
s = r.after;
check('DRUM claim at 99: LandC0 10->35 +tank, drum spent, no mutiny',
  s.drumClaims === 1 && s.overflows === 0 && s.charge === 0 &&
  army(s, 'LandC0').soldiers === 35 && army(s, 'LandC0').tanks === 1 && s.crew.LandC0.xp === 11,
  `soldiers=${army(s, 'LandC0').soldiers} charge=${s.charge}`);

// ---- 5) drum hitting 100 unspent: MUTINY floored at 5, land safe ----
await reset();
await emit([
  { type: 'comment', name: 'Ava', text: 'Canada' },  // land 10, drum 3
  { type: 'comment', name: 'Liam', text: 'me' },     // land 10, drum 6
]);
await emit(Array.from({ length: 8 }, (_, i) => ({ type: 'comment', name: 'PumpD' + i, text: 'DRUM' }))); // drum 54
await emit(Array.from({ length: 14 }, (_, i) => ({ type: 'comment', name: 'LandD' + i, text: 'Canada' }))); // landings +3 each: drum 96
r = await emitAround([{ type: 'like', name: 'Ava', count: 40 }]); // Ava +4, drum 100 unspent -> mutiny
s = r.after;
check('drum hitting 100 unspent: MUTINY trims 8/army floored at 5 (Ava 14->6, Liam/landers 10->5), territories kept, no army deleted',
  s.overflows === 1 && s.charge === 0 && s.armyCount === 16 &&
  army(s, 'Ava').soldiers === 6 && army(s, 'Ava').territories === 1 &&
  army(s, 'Liam').soldiers === 5 && army(s, 'Liam').territories === 1 &&
  army(s, 'LandD0').soldiers === 5 && army(s, 'LandD0').territories === 1,
  `overflows=${s.overflows} Ava=${army(s, 'Ava').soldiers} Liam=${army(s, 'Liam').soldiers}`);

// ---- 6) mutiny absorbed by golden-banner shield; XP persists ----
await reset();
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // Ruby 60, drum 30, banner pending
await comment('Vic', 'BANNER'); // shield up, Vic lands 30
s = await state();
check('shield setup: banner claimed, shield up, drum 30, Ruby 25 XP Sergeant',
  s.shield === true && s.bannerClaims === 1 && s.charge === 30 && s.crew.Ruby.xp === 25 &&
  s.crew.Ruby.rank === 2 && army(s, 'Ruby').soldiers === 60,
  `charge=${s.charge} shield=${s.shield}`);
await emit(Array.from({ length: 5 }, (_, i) => ({ type: 'comment', name: 'ShieldPump' + i, text: 'DRUM' }))); // drum 60 (stop: next DRUM would claim)
await emit(Array.from({ length: 12 }, (_, i) => ({ type: 'comment', name: 'ShieldChat' + i, text: 'Canada' }))); // landings drum 96
await emit([{ type: 'comment', name: 'HeidiS', text: 'Canada' }]); // drum 99
r = await emitAround([{ type: 'like', name: 'Ivan', count: 20 }]); // unlanded liker, drum 101 -> mutiny, shielded
s = r.after;
check('mutiny: golden shield absorbs it (shield spent, soldiers/territories untouched, unlanded liker still charges drum)',
  s.overflows === 1 && s.charge === 0 && s.shield === false && s.shieldedPenalties === 1 &&
  army(s, 'Ruby').soldiers === 60 && army(s, 'Vic').soldiers === 30 &&
  army(s, 'HeidiS').soldiers === 10 && !army(s, 'Ivan') && s.armyCount === 15,
  `overflows=${s.overflows} shielded=${s.shieldedPenalties} armies=${s.armyCount}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 25 XP Sergeant on top), drum fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 25 && s.topCrew.rank === 'Sergeant' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('089-world-conquest-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) DESERTION x3 distinct vs RALLY x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'Brazil' }]); // drum 9
await emit([{ type: 'comment', name: 'Chaos1', text: 'DESERTION' },
  { type: 'comment', name: 'Chaos2', text: 'DESERTION' },
  { type: 'comment', name: 'Chaos1', text: 'DESERTION' }]); // duplicate chanter
s = await state();
check('DESERTION x2 distinct (duplicate ignored): chant at 2/3, no hazard, chanters no army/XP',
  s.desertionVotes === 2 && s.hazards === 0 && s.hazardActive === false && !s.crew.Chaos1 &&
  !army(s, 'Chaos1'),
  `desertion=${s.desertionVotes}`);
await comment('Chaos3', 'DESERTION'); // 3rd distinct chanter summons it
s = await state();
check('3rd DESERTION starts the hazard: RALLY open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.rally === 0 && s.desertionVotes === 0,
  `hazards=${s.hazards} rally=${s.rally}`);
await comment('Chaos4', 'DESERTION'); // active / 20s cooldown
s = await state();
check('DESERTION inside cooldown is a no-op', s.hazards === 1 && s.desertionVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'RALLY' },
  { type: 'comment', name: 'L2', text: 'RALLY' },
  { type: 'comment', name: 'L2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): hazard still on at 2/3, no armies from RALLY',
  s.rally === 2 && s.rallyWins === 0 && s.hazardActive === true && !army(s, 'L1'),
  `rally=${s.rally}`);
await comment('L3', 'RALLY');
s = await state();
check('3rd RALLY rallies the armies: +10 drum (9->19), hazard spent, ralliers +5 XP, soldiers untouched',
  s.rallyWins === 1 && s.rally === null && s.hazardActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5 && army(s, 'Ava').soldiers === 10,
  `wins=${s.rallyWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'Brazil' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'DESERTION' })));
s = await pollUntil(x => x.hazardActive && x.rally === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows RALLY 0/3 for the screenshot', /RALLY 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '089-hazard.png') });

// ---- 8) desertion expiry penalty: -6 floored, drum -15; shield blocks ----
await reset();
await emit([{ type: 'gift', name: 'Maya', coins: 199 },   // land 35 +tank, drum 10
  { type: 'gift', name: 'Ruby', coins: 199 },             // land 35 +tank, drum 20
  { type: 'gift', name: 'Ava', coins: 10 }]);             // land 20, drum 26
s = await state();
check('expiry setup: drum 26, Maya/Ruby 35 +tank, Ava 20',
  s.charge === 26 && army(s, 'Maya').soldiers === 35 && army(s, 'Maya').tanks === 1 &&
  army(s, 'Ava').soldiers === 20,
  `charge=${s.charge}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'DESERTION' })));
s = await state();
check('desertion incoming for expiry test', s.hazardActive === true && s.rally === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('desertion expiry: bite trims 6/army (Maya/Ruby 35->29, Ava 20->14), drum 26->11, territories/tanks safe',
  s.hazardWins === 1 && s.rally === null && s.charge === 11 &&
  army(s, 'Maya').soldiers === 29 && army(s, 'Ruby').soldiers === 29 &&
  army(s, 'Ava').soldiers === 14 && army(s, 'Maya').tanks === 1 &&
  army(s, 'Maya').territories === 1,
  `wins=${s.hazardWins} charge=${s.charge}`);
await reset();
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // Ruby 60, drum 30, banner pending
await comment('Vic', 'BANNER'); // shield up, Vic 30
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'DESERTION' })));
s = await pollUntil(x => x.hazardWins === 1, 56); // expiry, shielded
check('desertion expiry: golden shield absorbs the bite (shield spent, soldiers and drum untouched)',
  s.hazardWins === 1 && s.shield === false && s.shieldedPenalties === 1 &&
  army(s, 'Ruby').soldiers === 60 && army(s, 'Vic').soldiers === 30 && s.charge === 30,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge}`);

// ---- 9) REINFORCE x3 weakest-army comeback; re-arms per map ----
await reset();
r = await emitAround([
  { type: 'gift', name: 'Noah', coins: 999 },     // land 70 +plane, drum 14, battle queued
  { type: 'comment', name: 'Ava', text: 'Canada' }, // land 10, drum 17
  { type: 'comment', name: 'Liam', text: 'me' },    // land 10, drum 20; weakest 60 behind strongest
]);
s = r.after;
check('weakest human 60 soldiers behind strongest: REINFORCE comeback opens locked on Ava',
  s.comeback === 0 && s.comebackTarget === 'Ava' && s.comebackUsed === false && s.charge === 20,
  `comeback=${s.comeback}->${s.comebackTarget} charge=${s.charge}`);
r = await emitAround([
  { type: 'comment', name: 'W1', text: 'REINFORCE' },
  { type: 'comment', name: 'W2', text: 'REINFORCE' },
  { type: 'comment', name: 'W2', text: 'REINFORCE' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'REINFORCE' },
]);
s = r.after;
check('3rd REINFORCE reinforces Ava 10->40 +tank, voters 10 XP/no army, comeback spent for this map',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  army(s, 'Ava').soldiers === 40 && army(s, 'Ava').tanks === 1 &&
  s.crew.W1.xp === 10 && !army(s, 'W1'),
  `wins=${s.comebackWins} soldiers=${army(s, 'Ava').soldiers}`);
await page.screenshot({ path: path.join(OUT, '089-comeback.png') });
await page.waitForTimeout(400);
r = await emitAround([{ type: 'comment', name: 'W4', text: 'REINFORCE' }]);
check('REINFORCE spent until the next map: still closed, no-op',
  r.after.comebackWins === 1 && r.after.comeback === null && r.after.comebackUsed === true,
  `wins=${r.after.comebackWins} comeback=${r.after.comeback}`);
s = await pollUntil(x => x.mapNumber >= 2 && x.phase === 'war', 100); // 12s session + 6s ruler
check('fresh map loads: armies re-land at 10, REINFORCE re-armed',
  s.mapNumber >= 2 && s.phase === 'war' && s.comebackUsed === false && s.comeback === null &&
  army(s, 'Noah').soldiers === 10 && army(s, 'Ava').soldiers === 10 && army(s, 'Liam').soldiers === 10,
  `map=${s.mapNumber} phase=${s.phase} used=${s.comebackUsed}`);
r = await emitAround([{ type: 'gift', name: 'Noah', coins: 999 }]); // Noah 70 again, gap 60
s = r.after;
check('comeback reopens on the new map locked on Ava (drum 20+14=34 carried over)',
  s.comeback === 0 && s.comebackTarget === 'Ava' && s.charge === 34 &&
  army(s, 'Noah').soldiers === 70,
  `comeback=${s.comeback}->${s.comebackTarget} charge=${s.charge}`);

// ---- 10) flood ----
await reset();
const flood = [];
const texts = ['Canada', 'DRUM', 'BLITZ', 'FORTIFY', 'DESERTION', 'RALLY', 'REINFORCE', 'BANNER', 'Brazil', 'Japan'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood); // 6 landings (+18 drum) + 2 pumps (+12) = 30; votes 2-2; desertion chant 2
await emit([{ type: 'gift', name: 'Fan0', coins: 10 }]);   // Fan0 20, drum 36
await emit([{ type: 'gift', name: 'Fan2', coins: 199 }]);  // Fan2 lands 35 +tank, drum 46
await emit([{ type: 'gift', name: 'Fan5', coins: 999 }]);  // Fan5 lands 70 +plane, drum 60, comeback opens
await emit([{ type: 'like', name: 'Fan0', count: 100 }]);  // Fan0 30, drum 70 (like charge capped +10)
await emit([{ type: 'share', name: 'Fan0' }]);             // Fan0 35, drum 75
await emit([{ type: 'follow', name: 'Fan2' }]);            // Fan2 55, drum 80
s = await state();
check('flood survived, depth state sane (drum 80, votes 2-2, DESERTION chant 2/3, REINFORCE open on Fan8, no banner yet)',
  s.totalGifts === 3 && s.charge === 80 && s.drumClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 && s.armyCount === 8 &&
  s.warMode === null && s.blitzVotes === 2 && s.fortifyVotes === 2 &&
  s.hazards === 0 && s.desertionVotes === 2 && s.comeback === 0 && s.comebackTarget === 'Fan8' &&
  army(s, 'Fan5').soldiers === 70 && army(s, 'Fan2').soldiers === 55 && army(s, 'Fan0').soldiers === 35,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} votes=${s.blitzVotes}-${s.fortifyVotes} desertion=${s.desertionVotes} armies=${s.armyCount}`);
await page.screenshot({ path: path.join(OUT, '089-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '089-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-089: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
