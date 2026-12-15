// Depth proof for 070-fishing-pond: node tests/depth-070.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (TIDE charge REEL claim 60-99 +5kg haul / 100 TIDE SURGE
// washing 6kg off the leader, LURE/BAIT first-to-3 vote with real charge
// effects, HERON vs SCARE x3 + expiry stealing 3kg from the leader,
// SPLASH x3 trailing-angler comeback +10kg, GOLDEN BOBBER every 5 gifts
// +2kg/shield, Dock Crew XP ranks persisted in localStorage), normal
// ME/FISH seat + gift/follow flow unchanged, ceremony guard + next-round
// restart resetting depth, 0 pageerrors, screenshots
// tests/screenshots/depth/070-*.png.
// Round is 11s (test-shortened), so each section resets into a fresh round
// and expiry assertions track leader kilos across the 8s hazard window.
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
const URL1 = `http://127.0.0.1:${port}/games/070-fishing-pond/?sim=1`;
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
const kilosOf = (s, name) => { const a = s.topAnglers.find(x => x.name === name); return a ? a.kilos : null; };
// Track leader kilos across a hazard expiry (catches may still be landing
// early in the window, so pin the last pre-expiry reading).
const trackExpiry = () => page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let before = null, s = window.__tiklive.state();
  for (let i = 0; i < 160 && s.hazardWins === 0; i++) {
    before = { leaderKilos: s.leaderKilos, leader: s.leader };
    await sleep(100); s = window.__tiklive.state();
  }
  return { before, after: s };
});

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: tide 0, no votes/mode, no heron/comeback/bobber/shield/crew, periodic heron armed, fishing phase',
  s.tide === 0 && s.tideClaims === 0 && s.lureVotes === 0 && s.baitVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.comeback === null && s.shield === false &&
  s.topCrew === null && s.phase === 'fishing' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `tide=${s.tide} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#fp-header'),
    scene: r('#fp-scene'), cta: document.getElementById('fp-cta').textContent, ctaBottom: r('#fp-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1006 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches REEL/SCARE/BOBBER', /REEL/.test(rects.cta) && /SCARE/.test(rects.cta) && /BOBBER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '070-idle.png') });

// ---- 2) normal ME/FISH seat + gift unchanged; inactive depth words no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'fish' },
  { type: 'comment', name: 'Ava', text: 'me' }, // repeat seat = no-op
  { type: 'comment', name: 'Maya', text: 'tight lines!' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: catch queued, tide +6, Ava +5 XP
check('normal seats+chat+gift: 2 seated, tide 15, Ava 6 XP, giftsSeen 1',
  s.seated === 2 && s.tide === 15 && s.crew.Ava.xp === 6 &&
  s.giftsSeen === 1 && s.mode === null,
  `tide=${s.tide} seated=${s.seated}`);
s = await pollUntil(x => x.catches >= 1, 20); // reel-in lands ~1.4s
check('gift catch lands: Ava leads with kilos', s.catches >= 1 && s.leader === 'Ava' && s.leaderKilos > 0,
  `catches=${s.catches} leader=${s.leader} ${s.leaderKilos}kg`);
await emit([ // SCARE no heron, SPLASH not open, BOBBER none pending
  { type: 'comment', name: 'Dan', text: 'SCARE' }, { type: 'comment', name: 'Eve', text: 'SPLASH' },
  { type: 'comment', name: 'Finn', text: 'BOBBER' }]);
s = await state();
check('SCARE/SPLASH/BOBBER with nothing active: no-op, no XP, tide untouched',
  s.scareWins === 0 && s.comebackWins === 0 && s.bobberClaims === 0 &&
  s.tide === 15 && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `tide=${s.tide}`);
await comment('Hank', 'reel please'); // exact-word only: normal chat charge
s = await state();
check('"reel please" is not a command: tide 18, Hank 1 XP, no claim',
  s.tide === 18 && s.tideClaims === 0 && s.crew.Hank.xp === 1, `tide=${s.tide}`);
await emit([{ type: 'follow', name: 'Maya' }]); // free small catch, tide +5
s = await state();
check('follow unchanged: free catch, Maya seated, tide 23, Maya 6 XP',
  s.tide === 23 && s.crew.Maya.xp === 6 && s.seated === 3, `tide=${s.tide} seated=${s.seated}`);

// ---- 3) LURE/BAIT vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LURE' },
  { type: 'comment', name: 'Ben', text: 'bait' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'LURE' }]);
s = await state();
check('LURE leading 2-1 but under 3: no style yet, voters +2 XP',
  s.mode === null && s.lureVotes === 2 && s.baitVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.lureVotes}-${s.baitVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BAIT' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'BAIT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.lureVotes === 1 && s.baitVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.lureVotes}-${s.baitVotes}`);
await comment('Dave', 'BAIT'); // third bait vote
s = await state();
check('first to 3: BAIT style for ~45s, votes reset',
  s.mode === 'bait' && s.lureVotes === 0 && s.baitVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // bait: share tide double +10
s = await state();
check('BAIT effect: share charges tide double (+10), Eve 3 XP', s.tide === 10 && s.crew.Eve.xp === 3,
  `tide=${s.tide}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'LURE' },
  { type: 'comment', name: 'Jack', text: 'LURE' }, { type: 'comment', name: 'Kim', text: 'LURE' }]);
s = await state();
check('fresh vote first to 3: LURE style replaces BAIT', s.mode === 'lure' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // lure: likes tide double +20
s = await state();
check('LURE effect: 200 likes charge tide double (10->30)', s.tide === 30, `tide=${s.tide}`);

// ---- 4) REEL taps then lands tide haul at 60+; GOLDEN BOBBER at 5th gift ----
await reset();
await comment('Mia', 'REEL'); // under 60: stirs the tide +6, no XP
s = await state();
check('REEL under 60 adds tide: 6, no claim, no XP',
  s.tide === 6 && s.tideClaims === 0 && !s.crew.Mia, `tide=${s.tide}`);
s = await gift('Ava', 10);   // tide 12, gifts 1
s = await gift('Liam', 10);  // tide 18, gifts 2
s = await gift('Ava', 10);   // tide 24, gifts 3
s = await gift('Liam', 10);  // tide 30, gifts 4
check('tide charged to 30 (tap+gifts), no bobber yet',
  s.tide === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `tide=${s.tide}`);
s = await gift('Ava', 10); // 5th gift: golden bobber dropped, tide 36
check('5th gift: GOLDEN BOBBER pending, tide 36',
  s.goldenPending === 1 && s.tide === 36, `golden=${s.goldenPending} tide=${s.tide}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 tide = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // tide 56
await comment('Heidi', 'go anglers!'); // chat charge +3 = 59
await comment('Nina', 'REEL'); // tide stir +6 = 65 (REEL window)
s = await state();
check('likes/share/follow/chat/tap charge tide to 65 (REEL window)',
  s.tide === 65, `tide=${s.tide}`);
const stripDom = await page.evaluate(() => ({
  tide: document.getElementById('d-tide').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows TIDE ready/vote/bobber/rank',
  /TIDE 65/.test(stripDom.tide) && /LURE 0/.test(stripDom.vote) &&
  /BOBBER/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '070-feature.png') });
await comment('Vic', 'REEL'); // tide haul: tide spent, Vic +5kg, 10 XP
s = await state();
check('REEL at 65: tide haul lands +5.0kg for Vic, tide spent, Vic 10 XP',
  s.tideClaims === 1 && s.tide === 0 && s.crew.Vic.xp === 10 && kilosOf(s, 'Vic') === 5,
  `claims=${s.tideClaims} vicKg=${kilosOf(s, 'Vic')}`);
await comment('Vic', 'BOBBER'); // claims golden bobber: +2kg + shield
s = await state();
check('BOBBER claims golden bobber: shield up, Vic 7.0kg, 25 XP Angler Pro on top',
  s.bobberClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  kilosOf(s, 'Vic') === 7 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 &&
  s.topCrew.name === 'Vic',
  `claims=${s.bobberClaims} vicKg=${kilosOf(s, 'Vic')} topCrew=${s.topCrew && s.topCrew.name}`);

// ---- 5) HERON vs SCARE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'fish' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // tide 9, crew 3
await comment('Chaos1', 'HERON');
s = await state();
check('HERON spotted: hazard on, SCARE open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.scare === 0 &&
  s.topHeronCaller.name === 'Chaos1',
  `hazards=${s.hazards} scare=${s.scare}`);
await page.screenshot({ path: path.join(OUT, '070-hazard.png') });
await comment('Chaos2', 'HERON'); // active / 20s cooldown
s = await state();
check('second HERON inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SCARE' },
  { type: 'comment', name: 'L2', text: 'SCARE' },
  { type: 'comment', name: 'L2', text: 'SCARE' }]); // duplicate
s = await state();
check('SCARE x2 distinct (duplicate ignored): heron still diving at 2/3',
  s.scare === 2 && s.scareWins === 0 && s.hazardActive === true, `scare=${s.scare}`);
await comment('L3', 'SCARE');
s = await state();
check('3rd SCARE scares the heron off: +10 tide, scare crew +5 XP each',
  s.scareWins === 1 && s.scare === null && s.hazardActive === false &&
  s.tide === 19 && s.crew.L1.xp === 5,
  `wins=${s.scareWins} tide=${s.tide}`);

// ---- 6) heron expiry penalty: steals 3kg from the leader ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'fish' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // tide 9, crew 3
s = await gift('Ava', 999); // large catch 20-100kg, tide 23
s = await pollUntil(x => x.leaderKilos >= 20, 20); // catch lands
check('expiry setup: Ava leads big, tide 23',
  s.leader === 'Ava' && s.leaderKilos >= 20 && s.tide === 23,
  `leader=${s.leader} ${s.leaderKilos}kg tide=${s.tide}`);
await comment('Chaos1', 'HERON');
s = await state();
check('heron diving for expiry test', s.hazardActive === true && s.scare === 0, `hazards=${s.hazards}`);
const expiry = await trackExpiry(); // 8s window expires uncountered
check('heron expiry: steals 3.0kg from the leader, heron spent',
  expiry.after.hazardWins === 1 && expiry.after.scare === null &&
  Math.abs(expiry.after.leaderKilos - (expiry.before.leaderKilos - 3)) < 0.05,
  `before=${expiry.before.leaderKilos} after=${expiry.after.leaderKilos}`);

// ---- 7) SPLASH x3 trailing-angler comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'fish' },
  { type: 'comment', name: 'Maya', text: 'me' }]);
s = await gift('Ava', 999); // large catch: leader 20+kg ahead of trailing Liam
s = await pollUntil(x => x.comeback !== null, 24); // catch lands, gap opens SPLASH
check('leader 20+kg clear: SPLASH comeback opens for trailing Liam',
  s.comeback === 0 && s.comebackTarget === 'Liam' && s.phase === 'fishing',
  `comeback=${s.comeback} target=${s.comebackTarget} leaderKg=${s.leaderKilos}`);
await emit([{ type: 'comment', name: 'W1', text: 'SPLASH' },
  { type: 'comment', name: 'W2', text: 'SPLASH' }, { type: 'comment', name: 'W2', text: 'SPLASH' }]); // duplicate
s = await state();
check('SPLASH x2 distinct (duplicate ignored): still open at 2/3',
  s.comeback === 2 && s.comebackWins === 0, `comeback=${s.comeback}`);
await comment('W3', 'SPLASH');
s = await state();
check('3rd SPLASH lands comeback haul: Liam +10.0kg, comeback spent, splash crew +10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  kilosOf(s, 'Liam') === 10 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.comebackWins} liamKg=${kilosOf(s, 'Liam')}`);
await page.screenshot({ path: path.join(OUT, '070-comeback.png') });

// ---- 8) tide hitting 100 unspent: TIDE SURGE ----
await reset();
await comment('Ava', 'me'); // tide 3
s = await gift('Ava', 199); // medium catch 3-15kg: tide 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // tide 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // tide +2 = 99
s = await pollUntil(x => x.catches >= 1 && x.tide === 99, 20); // catch lands, leader has kilos
check('tide at 99 (REEL-window edge), no surge yet, leader has kilos',
  s.tide === 99 && s.overflows === 0 && s.leaderKilos > 0,
  `tide=${s.tide} leaderKg=${s.leaderKilos}`);
const leaderBeforeSurge = s.leaderKilos;
s = await page.evaluate(() => { // emit + read synchronously
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return window.__tiklive.state();
}); // chat charge +3 = 102 unspent -> surge
const expectedAfterSurge = leaderBeforeSurge > 6
  ? Math.round((leaderBeforeSurge - 6) * 10) / 10 : 0;
check('tide hitting 100 unspent: TIDE SURGE, tide spent, 6kg washed off leader',
  s.overflows === 1 && s.tide === 0 && Math.abs(s.leaderKilos - expectedAfterSurge) < 0.05,
  `overflows=${s.overflows} leaderKg ${leaderBeforeSurge}->${s.leaderKilos}`);

// ---- 9) heron expiry penalty absorbed by golden-bobber shield ----
await reset();
await comment('Ruby', 'go!'); // tide 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // tide 33, bobber pending, Ruby 26 XP
await comment('Vic', 'BOBBER'); // +2kg + shield
await comment('Nina', 'go!'); // 3rd crew so HERON can be spotted, tide 36
s = await state();
check('shield setup: bobber claimed, shield up, tide 36, Ruby 26 XP',
  s.shield === true && s.bobberClaims === 1 && s.tide === 36 && s.crew.Ruby.xp === 26,
  `tide=${s.tide} shield=${s.shield}`);
await comment('Chaos1', 'HERON');
s = await state();
check('heron diving for shield test', s.hazardActive === true && s.scare === 0, `hazards=${s.hazards}`);
const shielded = await trackExpiry(); // 8s window expires uncountered
check('heron expiry: golden shield absorbs the steal (leader kilos hold, shield spent)',
  shielded.after.hazardWins === 1 && shielded.after.scare === null &&
  shielded.after.shield === false && shielded.after.shieldedPenalties === 1 &&
  Math.abs(shielded.after.leaderKilos - shielded.before.leaderKilos) < 0.05,
  `wins=${shielded.after.hazardWins} shielded=${shielded.after.shieldedPenalties} before=${shielded.before.leaderKilos} after=${shielded.after.leaderKilos}`);

// ---- 10) Dock Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Angler Pro on top), tide fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Angler Pro' && s.tide === 0,
  `topCrew=${JSON.stringify(s.topCrew)} tide=${s.tide}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('070-fishing-pond-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) ceremony guard + next-round restart resets depth ----
await reset();
await comment('Zoe', 'me'); // tide 3, round clock starts
await emit([{ type: 'comment', name: 'Ava', text: 'LURE' },
  { type: 'comment', name: 'Ben', text: 'LURE' },
  { type: 'comment', name: 'Cleo', text: 'LURE' }]); // lure mode
await emit(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map(name => ({ type: 'gift', name, coins: 999 }))); // tide 87, bobber pending
s = await state();
check('guard setup: lure mode, tide 87, golden bobber pending, round 1',
  s.mode === 'lure' && s.tide === 87 && s.goldenPending === 1 && s.round === 1,
  `mode=${s.mode} tide=${s.tide} golden=${s.goldenPending}`);
s = await pollUntil(x => x.phase === 'ceremony', 60); // 11s round timer expires
await emit([{ type: 'comment', name: 'Cleo', text: 'REEL' },
  { type: 'comment', name: 'Dan', text: 'BAIT' },
  { type: 'comment', name: 'Eve', text: 'SCARE' },
  { type: 'comment', name: 'Finn', text: 'BOBBER' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during ceremony: catch queues only
s = await state();
check('ceremony guard: depth words + gift are no-ops (tide/votes/bobber frozen, no Quinn XP)',
  s.phase === 'ceremony' && s.tide === 87 && s.tideClaims === 0 && s.baitVotes === 0 &&
  s.mode === 'lure' && s.goldenPending === 1 && s.bobberClaims === 0 && s.giftsSeen === 6 &&
  !s.crew.Quinn,
  `phase=${s.phase} tide=${s.tide} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '070-ceremony.png') });
s = await pollUntil(x => x.round === 2 && x.phase === 'fishing', 80); // ceremony 15s
check('next round auto-starts: round 2, tide/mode/shield/bobber/comeback reset, crew XP persists (G1 20)',
  s.round === 2 && s.tide === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.comebackUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 20,
  `round=${s.round} tide=${s.tide} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['me', 'LURE', 'BAIT', 'REEL', 'HERON', 'SCARE', 'SPLASH', 'BOBBER', 'hello', 'LURE'];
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
check('flood survived, caps hold, depth state sane (tide 70, lure mode, vote 1-1, heron spotted + SCARE 2/3, 12 crew)',
  s.totalGifts === 3 && s.tide === 70 && s.tideClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'lure' && s.lureVotes === 1 && s.baitVotes === 1 &&
  s.hazards === 1 && s.scare === 2 && s.phase === 'fishing',
  `gifts=${s.totalGifts} tide=${s.tide} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.lureVotes}-${s.baitVotes} hazards=${s.hazards} scare=${s.scare}`);
await page.screenshot({ path: path.join(OUT, '070-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '070-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-070: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
