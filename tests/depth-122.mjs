// Depth proof for 122-starlight-cafe: node tests/depth-122.mjs
// Drives TikLive.emit events (no ?sim, so no sim interference; AssemblyAI
// stays $0 mock, voice/mic never toggled) at 1080x1920, asserts pass-5
// depth (FROTH charge claim 60-99 = queue jump + star/duet boost, pump
// +6 below 60; 100 BOIL-OVER halves star floored at 10, queue/tip/
// regulars safe, golden-bean shield absorbs; ACOUSTIC/SYNTH first-to-3
// show-mood vote, switchable, star/queue-gap deltas; HISS chant x3 /
// periodic STEAM LEAK vs VENT x3, queue paused, expiry bite; REFILL x3
// back-of-queue comeback once per rush, re-armed by finale/queue drain;
// GOLDEN BEAN every 5 gifts + shield; backstage Crew XP ranks persisted
// in localStorage, depth-verbs only so no duplication of regulars
// loyalty/badges), core SONG/DANCE/JOKE/FORTUNE/ORDER + gift tiers
// unchanged, depth words exact-match intercepted BEFORE feed/vote/mini/
// duet/command handling (never queue, never in feed, never read aloud,
// no collision with song titles), VIP ceremony card vs engine MVP strip
// measured non-overlapping in flood, 0 pageerrors, screenshots
// tests/screenshots/depth/122-*.png.
// Exact accounting uses sync before/after snapshots so ticks cannot interleave.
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
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.vrm': 'model/gltf-binary' };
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
const URL1 = `http://127.0.0.1:${port}/games/122-starlight-cafe/`;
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
await page.waitForTimeout(1300);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const emit = evs => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = () => page.evaluate(() => window.__tiklive.state());
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 80, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'FROTH' }));
const word = (pfx, w) => [0, 1, 2].map(i => ({ type: 'comment', name: pfx + i, text: w }));
const rectsOf = sels => page.evaluate((list) => {
  const out = {};
  for (const sel of list) {
    const e = document.querySelector(sel);
    if (!e) { out[sel] = null; continue; }
    const b = e.getBoundingClientRect();
    out[sel] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width),
      h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom),
      hidden: e.hidden, display: getComputedStyle(e).display,
      text: (e.textContent || '').trim().slice(0, 120) };
  }
  return out;
}, sels);
const overlap = (a, b) => (!a || !b) ? null :
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));

// ---- 1) idle defaults + one compact strip, header/stage not shrunk ----
let s = await state();
check('idle defaults: charge 0, no mode/hazard/comeback/bean/shield/crew, periodic leak armed, voice mock $0',
  s.charge === 0 && s.frothClaims === 0 && s.mode === null &&
  s.acousticVotes === 0 && s.synthVotes === 0 && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.topCrew === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.starMult === 1 && s.depthDelta.queueGapMult === 1 &&
  s.queue === 0 && s.voiceOn === false && s.micOn === false && s.voiceBackend === false,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
let rects = await rectsOf(['#depth-strip', '#sc-header', '#sc-subtitle', '.sc-prompt', '#sc-scene']);
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row below prompt, above TikTok chat zone (bottom<=1400), scene canvas full 1080x1920',
  rects['#depth-strip'].h === 48 && rects['#depth-strip'].y >= rects['.sc-prompt'].bottom &&
  rects['#depth-strip'].bottom <= 1400 &&
  rects['#sc-scene'].w === 1080 && rects['#sc-scene'].h === 1920 &&
  rects['#sc-header'].h <= 380,
  JSON.stringify(rects));
check('strip teaches FROTH/ACOUSTIC/SYNTH/HISS/VENT/REFILL/BEAN, prompt teaches FROTH',
  /FROTH/.test(rects['#depth-strip'].text) && /ACOUSTIC/.test(rects['#depth-strip'].text) &&
  /SYNTH/.test(rects['#depth-strip'].text) && /VENT/.test(rects['#depth-strip'].text) &&
  /REFILL/.test(rects['#depth-strip'].text) && /BEAN/.test(rects['#depth-strip'].text) &&
  /FROTH/.test(rects['.sc-prompt'].text),
  rects['#depth-strip'].text);
await page.screenshot({ path: path.join(OUT, '122-idle.png') });

// ---- 2) inactive depth words queue nobody; core commands/gifts unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'VENT' },
  { type: 'comment', name: 'Dan', text: 'REFILL' },
  { type: 'comment', name: 'Eve', text: 'BEAN' },
]);
s = r.after;
check('VENT/REFILL/BEAN with nothing active: no queue, no charge/crew/shield, not read aloud',
  s.queue === 0 && s.charge === 0 && s.steadyWins === 0 && s.comebackWins === 0 &&
  s.beanClaims === 0 && !s.crewXP.Cleo && !s.crewXP.Dan && !s.crewXP.Eve &&
  !/VENT|REFILL|BEAN/.test(s.lastLine),
  `queue=${s.queue} charge=${s.charge} lastLine=${s.lastLine}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'froth please' }]); // not exact-match
s = r.after;
check('"froth please" is not a command: free chat, charge +3, no claim/queue',
  s.charge === 3 && s.frothClaims === 0 && s.queue === 0,
  `charge=${s.charge}`);
await reset();
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'SONG electric' }]);
s = r.after;
check('"SONG electric" still title-requests (no SYNTH collision): song performed, duet up, charge +3',
  s.songs === 1 && s.duetActive === true && s.charge === 3 && s.synthVotes === 0,
  `songs=${s.songs} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ann', text: 'SONG please' },
  { type: 'comment', name: 'Bob', text: 'DANCE' },
  { type: 'comment', name: 'Cat', text: 'JOKE' },
  { type: 'comment', name: 'Dee', text: 'FORTUNE' },
  { type: 'comment', name: 'Eli', text: 'ORDER' },
]);
s = r.after;
check('core requests unchanged: first performs, 4 queue, charge 15, REFILL comeback opens on back-of-queue Eli',
  s.songs === 1 && s.queue === 4 && s.charge === 15 &&
  JSON.stringify(s.queueNames) === '["Bob","Cat","Dee","Eli"]' &&
  s.comeback === 0 && s.comebackTarget === 'Eli',
  `queue=${s.queueNames} charge=${s.charge} comeback=${s.comeback}/${s.comebackTarget}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' }, { type: 'share', name: 'Fay' },
  { type: 'join', name: 'Gil' },
]);
check('follow/share/join unchanged + charge 5+5+1=11, no queue',
  r.after.charge === 11 && r.after.queue === 0 && r.after.joins === 3,
  `charge=${r.after.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]);
s = await pollUntil(st => st.charge === 21, 24, 250);
check('100 likes: likes counted, charge +10, star meter fed',
  s.likes === 100 && s.charge === 21 && s.star > 0,
  `likes=${s.likes} charge=${s.charge} star=${s.star}`);

// ---- 3) ACOUSTIC/SYNTH mood vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ACOUSTIC' },
  { type: 'comment', name: 'Ben', text: 'synth' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'ACOUSTIC' }]);
s = await state();
check('ACOUSTIC leading 2-1 under 3: no mode, voters +2 crew XP, no queue/charge',
  s.mode === null && s.acousticVotes === 2 && s.synthVotes === 1 &&
  s.crewXP.Ava.xp === 2 && s.charge === 0 && s.queue === 0 &&
  s.depthDelta.starMult === 1,
  `mode=${s.mode} votes=${s.acousticVotes}-${s.synthVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SYNTH' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SYNTH' }]); // duplicate
s = await state();
check('switching flips it 1-2, duplicate no-op: still no mode, no double XP',
  s.mode === null && s.acousticVotes === 1 && s.synthVotes === 2 &&
  s.crewXP.Cleo.xp === 2 && s.queue === 0,
  `votes=${s.acousticVotes}-${s.synthVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SYNTH' }, // SYNTH reaches 3
  { type: 'comment', name: 'Eve', text: 'SYNTH' }]); // opens next ballot
s = await state();
check('first to 3: SYNTH mode ~45s, ballot resets, star x0.85 / queue gap x0.7',
  s.mode === 'synth' && s.modeRemainingMs > 40000 && s.acousticVotes === 0 &&
  s.synthVotes === 1 && s.depthDelta.starMult === 0.85 &&
  s.depthDelta.queueGapMult === 0.7 && s.queue === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit(word('AC', 'ACOUSTIC')); // fresh vote replaces SYNTH
s = await state();
check('fresh vote first to 3: ACOUSTIC replaces SYNTH, star x1.25 / gap x1.15',
  s.mode === 'acoustic' && s.modeRemainingMs > 40000 &&
  s.depthDelta.starMult === 1.25 && s.depthDelta.queueGapMult === 1.15,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'gift', name: 'Uma', coins: 10, giftName: 'Rose' }]);
check('ACOUSTIC star delta real: small gift star 7 x1.25 = 8.75 -> 9, charge +6',
  r.after.star === 9 && r.after.charge === 6 && r.after.gifts === 1,
  `star=${r.after.star} charge=${r.after.charge}`);

// ---- 4) froth boundaries 59 / 60-99 claim / 100 boil-over floored ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the sparkle coming' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.frothClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'FROTH' }]);
check('FROTH at 59 does not claim: pumps +6 to 65, no banked/queue',
  r.after.charge === 65 && r.after.frothClaims === 0 && r.after.banked === null &&
  r.after.queue === 0,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'New2', text: 'FROTH' }]);
check('FROTH claim at 65: spent, banked queue jump, +15 star (7 likes + 15), New2 10 crew XP',
  r.after.frothClaims === 1 && r.after.charge === 0 && r.after.banked === 'New2' &&
  r.after.star === 22 && r.after.crewXP.New2.xp === 10,
  `banked=${r.after.banked} star=${r.after.star}`);
await reset();
await emit([{ type: 'comment', name: 'First', text: 'JOKE' },
  { type: 'comment', name: 'Bob', text: 'JOKE' },
  { type: 'comment', name: 'Cat', text: 'JOKE' },
  { type: 'comment', name: 'Dee', text: 'JOKE' },
  { type: 'comment', name: 'Eli', text: 'JOKE' }]); // First performs, 4 queue, charge 15
r = await emitAround([...pumps(8, 'Q'),
  { type: 'comment', name: 'Cat', text: 'FROTH' }]); // 15+48=63, claim
s = r.after;
check('FROTH claim at 63 by queued Cat: jumps to front golden, pumpers no crew XP, Cat 10 XP',
  s.frothClaims === 1 && s.charge === 0 &&
  JSON.stringify(s.queueNames) === '["Cat","Bob","Dee","Eli"]' &&
  s.queueDetail[0].golden === true && !s.crewXP.Q0 && s.crewXP.Cat.xp === 10,
  `queue=${JSON.stringify(s.queueDetail)} charge=${s.charge}`);
await reset();
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'Big1', coins: 999, giftName: 'Lion' },
  { type: 'gift', name: 'Big2', coins: 999, giftName: 'Lion' },
  { type: 'gift', name: 'Big3', coins: 999, giftName: 'Lion' },
  { type: 'comment', name: 'Chat2', text: 'almost there' }, // 54+42+3=99
  { type: 'comment', name: 'Wyn', text: 'FROTH' }]); // claim at 99
s = r.after;
check('charge 99 claimed before boil-over: VIPs/gifts safe, banked Wyn, 10 crew XP',
  s.overflows === 0 && s.frothClaims === 1 && s.charge === 0 &&
  s.gifts === 3 && s.vips === 3 && s.banked === 'Wyn' && s.crewXP.Wyn.xp === 10,
  `charge=${s.charge} banked=${s.banked} vips=${s.vips}`);
await reset();
await emit([{ type: 'gift', name: 'Med', coins: 250, giftName: 'Galaxy' }]); // star 16, charge 10, tip 250
r = await emitAround(Array.from({ length: 30 }, (_, i) =>
  ({ type: 'comment', name: 'T' + i, text: 'steam rising ' + i }))); // 10+90=100
s = r.after;
check('charge hitting 100 unclaimed: BOIL-OVER halves star 16->10 floored, tip/gifts safe',
  s.overflows === 1 && s.charge === 0 && s.star === 10 &&
  s.tipJar === 250 && s.gifts === 1 && s.frothClaims === 0,
  `star=${s.star} tip=${s.tipJar} overflows=${s.overflows}`);
r = await emitAround(Array.from({ length: 34 }, (_, i) =>
  ({ type: 'comment', name: 'U' + i, text: 'more steam ' + i }))); // 102 -> second boil
check('boil-over floor: star stays 10, never destroyed',
  r.after.overflows === 2 && r.after.star === 10 && r.after.charge === 0,
  `star=${r.after.star} overflows=${r.after.overflows}`);

// ---- 5) steam-leak hazard: chant, vent, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'HISS' },
  { type: 'comment', name: 'Cleo', text: 'HISS' },
  { type: 'comment', name: 'Cleo', text: 'HISS' }]); // duplicate ignored
s = await state();
check('HISS x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no queue/crew',
  s.chantCount === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.queue === 0 && !s.crewXP.Ben,
  `chant=${s.chantCount}`);
await emit([{ type: 'comment', name: 'Dave', text: 'HISS' }]);
s = await state();
check('3rd HISS starts steam leak: hazard on, VENT open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.steadyCount === 0 &&
  s.chantCount === 0,
  `hazards=${s.hazards} steady=${s.steadyCount}`);
await emit([{ type: 'comment', name: 'Eve', text: 'HISS' }]);
s = await state();
check('HISS during leak is a no-op', s.hazards === 1 && s.chantCount === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Opener1', text: 'JOKE' }]); // performs, sets queue gap
await emit(word('HX', 'HISS'));
await emit([{ type: 'comment', name: 'Front', text: 'JOKE' }, // queued, charge 3+3=6
  { type: 'comment', name: 'Quinn', text: 'VENT' },
  { type: 'comment', name: 'Ben', text: 'VENT' },
  { type: 'comment', name: 'Ben', text: 'VENT' }]); // duplicate ignored
s = await state();
check('VENT x2 distinct: leak still on 2/3, queue paused (Front waiting), Quinn 5 crew XP',
  s.hazardActive === true && s.steadyCount === 2 && s.queue === 1 &&
  JSON.stringify(s.queueNames) === '["Front"]' && s.crewXP.Quinn.xp === 5,
  `steady=${s.steadyCount} queue=${s.queueNames}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'VENT' }]);
s = await state();
check('3rd VENT seals leak: +10 charge (6+10=16), front request golden, hazard spent',
  s.steadyWins === 1 && s.hazardActive === false && s.steadyCount === null &&
  s.charge === 16 && s.queueDetail[0].name === 'Front' &&
  s.queueDetail[0].golden === true && s.crewXP.Cleo.xp === 5,
  `charge=${s.charge} queue=${JSON.stringify(s.queueDetail)}`);
await emit(word('CD', 'HISS')); // inside 15s cooldown
s = await state();
check('HISS chant inside cooldown is a no-op', s.hazards === 1 && s.chantCount === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Opener2', text: 'JOKE' }, // +3, performs
  ...word('HY', 'HISS'),
  { type: 'comment', name: 'Waiter', text: 'JOKE' }]); // queued +3 = 30
s = await state();
check('expiry setup: charge 30, leak on, Waiter queued with queue paused',
  s.charge === 30 && s.hazardActive === true && s.steadyCount === 0 &&
  JSON.stringify(s.queueNames) === '["Waiter"]',
  `charge=${s.charge} queue=${s.queueNames}`);
const hazardStrip = await page.evaluate(() => document.getElementById('depth-strip').textContent);
check('hazard strip shows VENT 0/3 for the screenshot', /VENT/.test(hazardStrip) && /0\/3/.test(hazardStrip), hazardStrip);
await page.screenshot({ path: path.join(OUT, '122-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('leak expiry: bite costs charge 30->15, queue safe (Waiter performs after), no vent win',
  s.hazardWins === 1 && s.steadyWins === 0 && s.hazardActive === false &&
  s.charge === 15 && s.queue === 0,
  `charge=${s.charge} queue=${s.queue} hazardWins=${s.hazardWins}`);

// ---- 6) golden bean every 5 gifts + shield vs boil-over ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i =>
  ({ type: 'gift', name: 'Uma', coins: 10, giftName: 'Rose' })));
s = r.after;
check('5 small gifts: charge 30, star 55 (combo x5 bonus), GOLDEN BEAN dropped, no comeback yet',
  s.charge === 30 && s.star === 55 && s.giftsSeen === 5 &&
  s.goldenPending === 1 && s.comeback === null,
  `charge=${s.charge} star=${s.star} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vera', text: 'BEAN' }]);
check('BEAN by unqueued Vera: shield up, banked queue jump, Vera 15 crew XP',
  r.after.beanClaims === 1 && r.after.goldenPending === 0 &&
  r.after.shield === true && r.after.banked === 'Vera' &&
  r.after.crewXP.Vera.xp === 15,
  `shield=${r.after.shield} banked=${r.after.banked}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BEAN' }]);
s = await state();
check('BEAN with none pending is a no-op', s.beanClaims === 1 &&
  s.banked === 'Vera' && !s.crewXP.Wyn,
  `claims=${s.beanClaims}`);
r = await emitAround(Array.from({ length: 24 }, (_, i) =>
  ({ type: 'comment', name: 'X' + i, text: 'chat wave ' + i }))); // 30+72=102 crosses 100
check('boil-over: golden-bean shield absorbs it (shield spent, star 55 + tip safe)',
  r.after.overflows === 1 && r.after.shield === false &&
  r.after.shieldedPenalties === 1 && r.after.charge === 0 &&
  r.after.star === 55 && r.after.tipJar === 50 && r.after.banked === 'Vera',
  `shield=${r.after.shield} star=${r.after.star}`);

// ---- 7) REFILL comeback: back of queue, once per rush, finale re-arm ----
await reset();
await emit([{ type: 'comment', name: 'Opener3', text: 'JOKE' },
  { type: 'comment', name: 'Second', text: 'JOKE' },
  { type: 'comment', name: 'Third', text: 'JOKE' },
  { type: 'comment', name: 'Fourth', text: 'JOKE' },
  { type: 'comment', name: 'Fifth', text: 'JOKE' },
  { type: 'comment', name: 'Last', text: 'JOKE' }]); // First performs, 5 queue
s = await state();
check('5 waiting: REFILL comeback opens targeting back-of-queue Last, x0',
  s.queue === 5 && s.comeback === 0 && s.comebackTarget === 'Last' &&
  s.comebackUsed === false && s.comebackWins === 0,
  `queue=${s.queueNames} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'REFILL' },
  { type: 'comment', name: 'Ben', text: 'REFILL' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'REFILL' }]);
s = r.after;
check('REFILL x2 distinct (duplicate ignored): comeback 2/3, voters +10 crew XP, queue unchanged',
  s.comeback === 2 && s.crewXP.Ben.xp === 10 && s.crewXP.Cleo.xp === 10 &&
  s.queue === 5,
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'REFILL' }]);
s = r.after;
check('3rd REFILL lifts Last to front golden, spent this rush, Dave 10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.queueNames[0] === 'Last' && s.queueDetail[0].golden === true &&
  s.crewXP.Dave.xp === 10,
  `queue=${s.queueNames}`);
await emit([{ type: 'comment', name: 'Sixth', text: 'JOKE' }]); // queue full again, same rush
s = await state();
check('queue refills same rush: REFILL stays spent (once per rush)',
  s.comeback === null && s.comebackUsed === true && s.queue === 6,
  `comeback=${s.comeback} used=${s.comebackUsed} queue=${s.queue}`);
await emit([{ type: 'comment', name: 'Host', text: 'FINALE' }]); // 10s countdown re-arms
s = await pollUntil(st => st.finaleCount >= 1 && st.comeback === 0, 64, 250);
check('finale re-arms REFILL: comeback reopens for the new back-of-queue requester',
  s.comebackUsed === false && s.comeback === 0 &&
  s.comebackTarget === s.queueNames[s.queueNames.length - 1] &&
  s.queue >= 4,
  `finale=${s.finaleCount} comeback=${s.comeback} target=${s.comebackTarget} queue=${s.queueNames}`);

// ---- 8) crew XP ranks persist across reload; reset clears ----
await reset();
await emit([...pumps(10, 'Y'), { type: 'comment', name: 'Yara', text: 'FROTH' }]); // 60, claim
s = await state();
check('Yara claims froth for 10 crew XP and ranks up to Barista Buddy',
  s.crewXP.Yara.xp === 10 && s.crewXP.Yara.rank === 1 &&
  s.topCrew.name === 'Yara' && s.topCrew.rank === 'Barista Buddy' &&
  s.charge === 0 && s.frothClaims === 1,
  `xp=${s.crewXP.Yara.xp} top=${JSON.stringify(s.topCrew)}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1300);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Barista Buddy), charge fresh',
  s.crewXP.Yara && s.crewXP.Yara.xp === 10 && s.topCrew.name === 'Yara' &&
  s.topCrew.rank === 'Barista Buddy' && s.charge === 0,
  `top=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('122-starlight-cafe-crew'));
check('reset clears crew XP + localStorage', s.topCrew === null && stored === null &&
  s.charge === 0 && s.queue === 0,
  `stored=${stored}`);

// ---- 9) flood + VIP/MVP measured geometry ----
await reset();
const vipsBefore = (await state()).vips;
const flood = [];
for (let i = 0; i < 14; i++) flood.push({ type: 'comment', name: 'Fan' + i,
  text: ['SONG please', 'DANCE', 'JOKE', 'hello cafe', 'ORDER'][i % 5] });
flood.push({ type: 'like', name: 'Tapper', count: 150 },
  { type: 'gift', name: 'Kenji', coins: 30, giftName: 'Rose' },
  { type: 'gift', name: 'Aisha', coins: 250, giftName: 'Galaxy' },
  { type: 'gift', name: 'Luna', coins: 999, giftName: 'Lion' },
  { type: 'gift', name: 'Milo', coins: 600, giftName: 'Galaxy' },
  { type: 'comment', name: 'Ivy', text: 'SONG encore' });
await emit(flood);
await page.waitForTimeout(1700); // engine legend/MVP render + like batch
s = await state();
rects = await rectsOf(['#sc-vip', '#tl-fu-mvp', '#tl-fu-legend', '#sc-queue',
  '#depth-strip', '#sc-header', '#sc-subtitle', '.sc-prompt']);
console.log('FLOOD RECTS', JSON.stringify(rects));
check('flood survived, depth state sane (queue full, comeback open, VIPs counted)',
  s.queue >= 4 && s.vips === vipsBefore + 2 && s.gifts === 4 && s.likes === 150 &&
  s.comeback === 0,
  `queue=${s.queue} vips=${s.vips} charge=${s.charge} overflows=${s.overflows}`);
check('VIP ceremony card visible and measured clear of engine MVP strip + legend + queue',
  rects['#sc-vip'].display !== 'none' && rects['#tl-fu-mvp'] &&
  overlap(rects['#sc-vip'], rects['#tl-fu-mvp']) === 0 &&
  overlap(rects['#sc-vip'], rects['#tl-fu-legend']) === 0 &&
  overlap(rects['#sc-vip'], rects['#sc-queue']) === 0,
  `vip=${JSON.stringify(rects['#sc-vip'])} mvp=${JSON.stringify(rects['#tl-fu-mvp'])}`);
check('flood strip still one 48px row, header compact, subtitle clear of prompt',
  rects['#depth-strip'].h === 48 && rects['#sc-header'].h <= 380 &&
  overlap(rects['#sc-subtitle'], rects['.sc-prompt']) === 0 &&
  overlap(rects['.sc-prompt'], rects['#depth-strip']) === 0,
  `header=${rects['#sc-header'].h} strip=${JSON.stringify(rects['#depth-strip'])}`);
await page.screenshot({ path: path.join(OUT, '122-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '122-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-122: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
