// Depth proof for 071-slime-lab: node tests/depth-071.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (FIZZ charge claim 60-99 bonus Fizz Crystal ingredient /
// 100 FOAM-OVER losing the last ingredient, NEON/BOUNCE first-to-3 vote with
// real charge effects, ACID DRIP vs VENT x3 + expiry curdling the slime and
// losing an ingredient, STIR x3 queued-ingredients rescue comeback, GOLDEN
// GLOOP every 5 gifts stir-boost+shield, Lab Crew XP ranks persisted in
// localStorage), normal comment/gift/follow flow unchanged, showcase
// celebration guard + fresh-bowl restart resetting depth, 0 pageerrors,
// screenshots tests/screenshots/depth/071-*.png.
// Showcase is 12s, so the guard section polls through it into bowl 2.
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
const URL1 = `http://127.0.0.1:${port}/games/071-slime-lab/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: fizz 0, no votes/mode, no acid/stir/gloop/shield/crew, periodic acid armed, mixing',
  s.fizz === 0 && s.fizzClaims === 0 && s.neonVotes === 0 && s.bounceVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.stir === null && s.shield === false &&
  s.topCrew === null && s.phase === 'mixing' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `fizz=${s.fizz} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sl-header'), scene: r('#sl-scene'),
    cta: document.getElementById('sl-cta').textContent, ctaBottom: r('#sl-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 866px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 866 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches FIZZ/VENT/GLOOP', /FIZZ/.test(rects.cta) && /VENT/.test(rects.cta) && /GLOOP/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '071-idle.png') });

// ---- 2) normal comment+gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: ingredient drops, fizz +6, Ava +5 XP
s = await pollUntil(x => x.ingredientCount === 1, 20);
check('normal comment+gift: ingredient landed, fizz 12, Ava 6 XP, giftsSeen 1',
  s.ingredientCount === 1 && s.fizz === 12 && s.crew.Ava.xp === 6 &&
  s.giftsSeen === 1 && s.mode === null,
  `fizz=${s.fizz} count=${s.ingredientCount}`);
await emit([ // VENT no acid, STIR not open, GLOOP none pending, ACID <3 crew
  { type: 'comment', name: 'Cleo', text: 'VENT' }, { type: 'comment', name: 'Dan', text: 'STIR' },
  { type: 'comment', name: 'Eve', text: 'GLOOP' }, { type: 'comment', name: 'Finn', text: 'ACID' }]);
s = await state();
check('VENT/STIR/GLOOP/ACID with nothing active: no-op, no XP, fizz untouched',
  s.ventWins === 0 && s.stirWins === 0 && s.gloopClaims === 0 && s.hazards === 0 &&
  s.fizz === 12 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `fizz=${s.fizz}`);
await comment('Hank', 'fizz please'); // exact-word only: normal chat charge
s = await state();
check('"fizz please" is not a command: fizz 15, Hank 1 XP, no claim',
  s.fizz === 15 && s.fizzClaims === 0 && s.crew.Hank.xp === 1, `fizz=${s.fizz}`);
await emit([{ type: 'follow', name: 'Maya' }]); // sprinkle ingredient, fizz +5
s = await pollUntil(x => x.ingredientCount === 2, 20);
check('follow unchanged: sprinkle landed, fizz 20, Maya 5 XP',
  s.ingredientCount === 2 && s.fizz === 20 && s.crew.Maya.xp === 5, `fizz=${s.fizz}`);

// ---- 3) NEON/BOUNCE vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'NEON' },
  { type: 'comment', name: 'Ben', text: 'bounce' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'NEON' }]);
s = await state();
check('NEON leading 2-1 but under 3: no style yet, voters +2 XP, texture smooth',
  s.mode === null && s.neonVotes === 2 && s.bounceVotes === 1 && s.crew.Ava.xp === 2 &&
  s.texture === 'smooth',
  `mode=${s.mode} votes=${s.neonVotes}-${s.bounceVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BOUNCE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'BOUNCE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.neonVotes === 1 && s.bounceVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.neonVotes}-${s.bounceVotes}`);
await comment('Dave', 'BOUNCE'); // third bounce vote
s = await state();
check('first to 3: BOUNCE style ~45s, votes reset, slime bubbly',
  s.mode === 'bounce' && s.neonVotes === 0 && s.bounceVotes === 0 &&
  s.modeRemainingMs > 40000 && s.texture === 'bubbly',
  `mode=${s.mode} remaining=${s.modeRemainingMs} texture=${s.texture}`);
await emit([{ type: 'share', name: 'Eve' }]); // bounce: share fizz double +10
s = await state();
check('BOUNCE effect: share charges fizz double (+10), Eve 3 XP', s.fizz === 10 && s.crew.Eve.xp === 3,
  `fizz=${s.fizz}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'NEON' },
  { type: 'comment', name: 'Jack', text: 'NEON' }, { type: 'comment', name: 'Kim', text: 'NEON' }]);
s = await state();
check('fresh vote first to 3: NEON replaces BOUNCE, slime glowing',
  s.mode === 'neon' && s.modeRemainingMs > 40000 && s.texture === 'glowing',
  `mode=${s.mode} texture=${s.texture}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // neon: likes fizz double +20
s = await state();
check('NEON effect: 200 likes charge fizz double (10->30)', s.fizz === 30, `fizz=${s.fizz}`);

// ---- 4) FIZZ taps then drops a bonus ingredient at 60+; GOLDEN GLOOP at 5th gift ----
await reset();
await comment('Mia', 'FIZZ'); // under 60: taps the bowl +6, no XP
s = await state();
check('FIZZ under 60 adds fizz: 6, no claim, no XP',
  s.fizz === 6 && s.fizzClaims === 0 && !s.crew.Mia, `fizz=${s.fizz}`);
s = await gift('Ava', 10);   // fizz 12, gifts 1
s = await gift('Liam', 10);  // fizz 18, gifts 2
s = await gift('Ava', 10);   // fizz 24, gifts 3
s = await gift('Liam', 10);  // fizz 30, gifts 4
check('fizz charged to 30 (tap+gifts), no gloop yet',
  s.fizz === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `fizz=${s.fizz}`);
s = await gift('Ava', 10); // 5th gift: golden gloop dropped, fizz 36
check('5th gift: GOLDEN GLOOP pending, fizz 36',
  s.goldenPending === 1 && s.fizz === 36, `golden=${s.goldenPending} fizz=${s.fizz}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 fizz = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // fizz 56, 2 sprinkles
await comment('Heidi', 'go lab!'); // chat charge +3 = 59
await comment('Nina', 'FIZZ'); // bowl tap +6 = 65 (FIZZ window)
s = await pollUntil(x => x.ingredientCount >= 7, 40); // 5 gifts + 2 sprinkles landed (batch splash may land extra queued)
check('likes/share/follow/chat/tap charge fizz to 65 (FIZZ window), 7+ ingredients in',
  s.fizz === 65 && s.ingredientCount >= 7, `fizz=${s.fizz} count=${s.ingredientCount}`);
const stripDom = await page.evaluate(() => ({
  fizz: document.getElementById('d-fizz').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows FIZZ ready/vote/context/rank (STIR armed by the gift queue outranks GLOOP)',
  /FIZZ 65/.test(stripDom.fizz) && /NEON 0/.test(stripDom.vote) &&
  /STIR 0\/3/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '071-feature.png') });
await comment('Vic', 'FIZZ'); // bonus Fizz Crystal: fizz spent, Vic 10 XP
s = await pollUntil(x => x.ingredients.includes('Fizz Crystal'), 20);
check('FIZZ at 65: bonus Fizz Crystal landed, fizz spent, Vic 10 XP, stir boost up',
  s.fizzClaims === 1 && s.fizz === 0 && s.crew.Vic.xp === 10 &&
  s.ingredients.includes('Fizz Crystal') && s.stirBoostRemainingMs > 0,
  `claims=${s.fizzClaims} count=${s.ingredientCount} ings=${JSON.stringify(s.ingredients)}`);
await comment('Vic', 'GLOOP'); // claims golden gloop: stir boost + shield
s = await state();
check('GLOOP claims golden gloop: shield up, long stir boost, Vic 25 XP Slime Tech',
  s.gloopClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.stirBoostRemainingMs > 5000 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2,
  `claims=${s.gloopClaims} boost=${s.stirBoostRemainingMs}`);

// ---- 5) ACID DRIP vs VENT x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // fizz 9, crew 3
await comment('Chaos1', 'ACID');
s = await state();
check('ACID spotted: hazard on, VENT open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.vent === 0 &&
  s.topAcidCaller.name === 'Chaos1',
  `hazards=${s.hazards} vent=${s.vent}`);
await page.screenshot({ path: path.join(OUT, '071-hazard.png') });
await comment('Chaos2', 'ACID'); // active / 20s cooldown
s = await state();
check('second ACID inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'VENT' },
  { type: 'comment', name: 'L2', text: 'VENT' },
  { type: 'comment', name: 'L2', text: 'VENT' }]); // duplicate
s = await state();
check('VENT x2 distinct (duplicate ignored): acid still dripping at 2/3',
  s.vent === 2 && s.ventWins === 0 && s.hazardActive === true, `vent=${s.vent}`);
await comment('L3', 'VENT');
s = await state();
check('3rd VENT vents the acid: +10 fizz, vent crew +5 XP each',
  s.ventWins === 1 && s.vent === null && s.hazardActive === false &&
  s.fizz === 19 && s.crew.L1.xp === 5,
  `wins=${s.ventWins} fizz=${s.fizz}`);

// ---- 6) acid expiry penalty: slime curdles, last ingredient lost, STIR opens ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // fizz 9, crew 3
s = await gift('Ava', 10); // fizz 15, ingredient incoming
s = await pollUntil(x => x.ingredientCount === 1, 20);
await comment('Chaos1', 'ACID');
s = await state();
check('expiry setup: acid dripping, 1 ingredient in, fizz 15',
  s.hazardActive === true && s.vent === 0 && s.ingredientCount === 1 && s.fizz === 15,
  `fizz=${s.fizz} count=${s.ingredientCount}`);
s = await pollUntil(x => x.hazardWins === 1, 60); // 8s window expires uncountered
check('acid expiry: slime curdled, ingredient lost, rescue STIR opens',
  s.hazardWins === 1 && s.vent === null && s.ingredientCount === 0 &&
  s.texture === 'curdled' && s.stir === 0,
  `count=${s.ingredientCount} texture=${s.texture} stir=${s.stir}`);

// ---- 7) STIR x3 queued-ingredients rescue comeback ----
await reset();
await emit(['Ava', 'Liam', 'Maya', 'Noah'].map(name => ({ type: 'gift', name, coins: 10 })));
// gift 1 drops (busy), gifts 2-4 queue 3 deep -> STIR opens; fizz 24
s = await state();
check('3+ ingredients queued: STIR comeback opens, fizz 24',
  s.stir === 0 && s.queueLength === 3 && s.fizz === 24 && s.phase === 'mixing',
  `stir=${s.stir} queue=${s.queueLength} fizz=${s.fizz}`);
await emit([{ type: 'comment', name: 'W1', text: 'STIR' },
  { type: 'comment', name: 'W2', text: 'STIR' }, { type: 'comment', name: 'W2', text: 'STIR' }]); // duplicate
s = await state();
check('STIR x2 distinct (duplicate ignored): still open at 2/3',
  s.stir === 2 && s.stirWins === 0, `stir=${s.stir}`);
await comment('W3', 'STIR');
s = await state();
check('3rd STIR rescue-stirs the bowl: +20 fizz, long stir boost, comeback spent, stir crew +10 XP',
  s.stirWins === 1 && s.stir === null && s.stirUsed === true &&
  s.fizz === 44 && s.stirBoostRemainingMs > 8000 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.stirWins} fizz=${s.fizz} boost=${s.stirBoostRemainingMs}`);
await page.screenshot({ path: path.join(OUT, '071-comeback.png') });
s = await pollUntil(x => x.ingredientCount === 4, 40);
check('queued ingredients all land after the rescue stir', s.ingredientCount === 4,
  `count=${s.ingredientCount}`);

// ---- 8) fizz hitting 100 unspent: FOAM-OVER ----
await reset();
await comment('Ava', 'go!'); // fizz 3
s = await gift('Ava', 199); // medium: fizz 13, ingredient incoming
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // fizz 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // fizz +2 = 99
s = await pollUntil(x => x.ingredientCount === 1, 20);
check('fizz at 99 (FIZZ-window edge), no foam-over yet, 1 ingredient in',
  s.fizz === 99 && s.overflows === 0 && s.ingredientCount === 1, `fizz=${s.fizz}`);
s = await page.evaluate(() => { // emit + read synchronously
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return window.__tiklive.state();
}); // chat charge +3 = 102 unspent -> foam-over
check('fizz hitting 100 unspent: FOAM-OVER, fizz spent, ingredient lost, slime flat, STIR opens',
  s.overflows === 1 && s.fizz === 0 && s.ingredientCount === 0 &&
  s.texture === 'flat' && s.stir === 0,
  `overflows=${s.overflows} count=${s.ingredientCount} texture=${s.texture}`);

// ---- 9) acid expiry penalty absorbed by golden-gloop shield ----
await reset();
await comment('Ruby', 'go!'); // fizz 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // fizz 33, gloop pending, Ruby 26 XP
await comment('Vic', 'GLOOP'); // stir boost + shield
await comment('Nina', 'go!'); // 3rd crew so ACID can be spotted, fizz 36
s = await pollUntil(x => x.ingredientCount === 5, 40);
check('shield setup: gloop claimed, shield up, fizz 36, Ruby 26 XP, 5 ingredients in',
  s.shield === true && s.gloopClaims === 1 && s.fizz === 36 && s.crew.Ruby.xp === 26 &&
  s.ingredientCount === 5,
  `fizz=${s.fizz} shield=${s.shield} count=${s.ingredientCount}`);
await comment('Chaos1', 'ACID');
s = await state();
check('acid drip incoming for shield test', s.hazardActive === true && s.vent === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 60); // 8s window expires uncountered
check('acid expiry: golden shield absorbs the curdle (ingredients hold, shield spent)',
  s.hazardWins === 1 && s.vent === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.ingredientCount === 5 && s.texture !== 'curdled',
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} count=${s.ingredientCount}`);

// ---- 10) Lab Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Slime Tech on top), fizz fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Slime Tech' && s.fizz === 0,
  `topCrew=${JSON.stringify(s.topCrew)} fizz=${s.fizz}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('071-slime-lab-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) showcase celebration guard + fresh bowl resets depth ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'NEON' },
  { type: 'comment', name: 'Ben', text: 'NEON' },
  { type: 'comment', name: 'Cleo', text: 'NEON' }]); // neon mode
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'gift', name: 'G' + (i + 1), coins: 10 })));
// fizz 60, golden gloop at gift 5 and 10, 10 ingredients -> showcase
s = await pollUntil(x => x.phase === 'showcase', 40);
check('guard setup: showcase up, neon mode, fizz 60, 2 golden gloops pending, slime finished',
  s.phase === 'showcase' && s.mode === 'neon' && s.fizz === 60 &&
  s.goldenPending === 2 && s.finishedCount === 1 && s.giftsSeen === 10,
  `phase=${s.phase} fizz=${s.fizz} golden=${s.goldenPending}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FIZZ' },
  { type: 'comment', name: 'Dan', text: 'BOUNCE' },
  { type: 'comment', name: 'Eve', text: 'VENT' },
  { type: 'comment', name: 'Finn', text: 'GLOOP' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during showcase: ingredient queues only
s = await state();
check('showcase guard: depth words + gift are no-ops (fizz/votes/gloop frozen, no Quinn XP, gift queued)',
  s.phase === 'showcase' && s.fizz === 60 && s.fizzClaims === 0 && s.bounceVotes === 0 &&
  s.mode === 'neon' && s.goldenPending === 2 && s.gloopClaims === 0 && s.giftsSeen === 10 &&
  !s.crew.Quinn && s.queueLength === 1,
  `phase=${s.phase} fizz=${s.fizz} giftsSeen=${s.giftsSeen} queue=${s.queueLength}`);
await page.screenshot({ path: path.join(OUT, '071-showcase.png') });
s = await pollUntil(x => x.bowl === 2 && x.phase === 'mixing', 80); // 12s showcase expires
check('fresh bowl auto-starts: bowl 2, fizz/mode/shield/gloop/stir reset, crew XP persists (G1 5)',
  s.bowl === 2 && s.fizz === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.stirUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 5,
  `bowl=${s.bowl} fizz=${s.fizz} crewG1=${s.crew.G1 && s.crew.G1.xp}`);
s = await pollUntil(x => x.ingredientCount === 1, 20); // Quinn's queued gift lands in bowl 2
check('gift queued during showcase lands in the fresh bowl', s.ingredientCount === 1,
  `count=${s.ingredientCount}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['go!', 'NEON', 'BOUNCE', 'FIZZ', 'ACID', 'VENT', 'STIR', 'GLOOP', 'go!', 'NEON'];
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
check('flood survived, caps hold, depth state sane (fizz 70, neon mode, vote 1-1, acid spotted + VENT 2/3, 12 crew)',
  s.totalGifts === 3 && s.fizz === 70 && s.fizzClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'neon' && s.neonVotes === 1 && s.bounceVotes === 1 &&
  s.hazards === 1 && s.vent === 2 && s.phase === 'mixing',
  `gifts=${s.totalGifts} fizz=${s.fizz} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.neonVotes}-${s.bounceVotes} hazards=${s.hazards} vent=${s.vent}`);
await page.screenshot({ path: path.join(OUT, '071-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '071-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-071: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
