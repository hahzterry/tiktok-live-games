// Depth proof for 026-santas-house: node tests/depth-026.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HOHO jingle 60+ grants the lap wish / 100 backfires and
// shuffles the line, COZY/QUICK pace vote, NAUGHTY coal vs WARM x3,
// PATIENT x3 long-wait comeback, golden stocking per 5 wishes, elf XP
// ranks), normal comments unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/026-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/026-santas-house/?sim=1`;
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
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
const nextChild = async () => {
  await page.evaluate(() => document.getElementById('sh-next-btn').click());
  await page.waitForTimeout(200);
};

// ---- 1) idle defaults + one compact strip, scene not shrunk (baseline h=1118) ----
let s = await state();
check('idle defaults: jingle 0, no votes/mode, not naughty, no stocking/elf, granted 0',
  s.jingle === 0 && s.hohos === 0 && s.cozyVotes === 0 && s.quickVotes === 0 && s.paceMode === null &&
  s.naughty === false && s.stockingPending === 0 && s.topElf === null && s.wishesGranted === 0 &&
  s.patientCandidate === null && s.naughtyCommands === 0,
  `jingle=${s.jingle} mode=${s.paceMode} granted=${s.wishesGranted}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#sh-scene'), room: r('#sh-room') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene height >= 1118 baseline',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1118,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '026-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'I wish for a puppy!');
await page.waitForTimeout(500);
s = await state();
check('normal comment: Ava seated with wish, +1 XP, +3 jingle, no mode change',
  s.currentChild && s.currentChild.name === 'Ava' && /puppy/.test(s.currentChild.wish) &&
  s.elves.Ava.xp === 1 && s.jingle === 3 && s.paceMode === null,
  `current=${JSON.stringify(s.currentChild)} xp=${s.elves.Ava && s.elves.Ava.xp} jingle=${s.jingle}`);
await comment('Ben', 'HOHO');     // jingle under 60
await comment('Cleo', 'WARM');    // no coal to melt
await comment('Dan', 'PATIENT');  // nobody bumped
await comment('Eve', 'STOCKING'); // no stocking pending
await page.waitForTimeout(400);
s = await state();
check('HOHO/WARM/PATIENT/STOCKING with nothing active: no-op, no XP, no queue join, jingle untouched',
  s.hohos === 0 && s.warmWins === 0 && s.patientPicks === 0 && s.stockingsClaimed === 0 &&
  s.jingle === 3 && s.queueLength === 0 &&
  !s.elves.Ben && !s.elves.Cleo && !s.elves.Dan && !s.elves.Eve,
  `hohos=${s.hohos} jingle=${s.jingle} queue=${s.queueLength}`);
await comment('Finn', 'hoho please'); // exact-word only: normal wish comment
await page.waitForTimeout(500);
s = await state();
check('"hoho please" is not a command: Finn joins the line, jingle 6',
  s.jingle === 6 && s.elves.Finn.xp === 1 && s.queueLength === 1 && s.queue[0].name === 'Finn',
  `jingle=${s.jingle} queue=${JSON.stringify(s.queue.map(q => q.name))}`);

// ---- 3) COZY/QUICK pace vote (switchable, tie = auto, resets per child) ----
await reset();
await comment('Ava', 'I wish for a bike!');
await page.waitForTimeout(500);
await comment('Ben', 'COZY');
await comment('Cleo', 'quick'); // case-insensitive
await page.waitForTimeout(400);
s = await state();
check('COZY 1 - QUICK 1 tie: paceMode null (auto), voters +2 XP',
  s.paceMode === null && s.cozyVotes === 1 && s.quickVotes === 1 && s.elves.Ben.xp === 2,
  `mode=${s.paceMode} votes=${s.cozyVotes}-${s.quickVotes}`);
await comment('Dan', 'QUICK');
await page.waitForTimeout(400);
s = await state();
check('QUICK leading 1-2: paceMode=quick, quickWishes forced on',
  s.paceMode === 'quick' && s.quickWishes === true,
  `mode=${s.paceMode} quick=${s.quickWishes}`);
await comment('Cleo', 'COZY'); // switch sides
await page.waitForTimeout(400);
s = await state();
check('switching flips it 2-1: paceMode=cozy, quickWishes off, no double XP for the switch',
  s.paceMode === 'cozy' && s.cozyVotes === 2 && s.quickVotes === 1 &&
  s.quickWishes === false && s.elves.Cleo.xp === 2,
  `mode=${s.paceMode} votes=${s.cozyVotes}-${s.quickVotes}`);
await nextChild(); // Ava's wish granted by streamer button
s = await state();
check('visit finished: granted 1, pace vote reset for the next child',
  s.wishesGranted === 1 && s.paceMode === null && s.cozyVotes === 0 && s.quickVotes === 0,
  `granted=${s.wishesGranted} mode=${s.paceMode}`);

// ---- 4) jingle vs lap wish: charge to 60+, HOHO grants it; 100 backfires ----
await reset();
s = await gift('Zoe', 199); // medium: line skip (seated, empty room), +4 jingle, chaos tally
check('medium gift: Zoe seated via line skip, +4 jingle, Zoe is chaos leader',
  s.currentChild && s.currentChild.name === 'Zoe' && s.jingle === 4 &&
  s.topChaos && s.topChaos.name === 'Zoe',
  `current=${s.currentChild && s.currentChild.name} jingle=${s.jingle} chaos=${JSON.stringify(s.topChaos)}`);
for (let i = 1; i <= 3; i++) s = await gift('Gifter' + i, 10); // +8 jingle each
await emit([{ type: 'follow', name: 'Omar' }]); // +8 jingle, joins line
await page.waitForTimeout(500);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // batch: +25 jingle, Nice List
await page.waitForTimeout(1400);
s = await state();
check('jingle charged to 61 (skip 4 + gifts 24 + follow 8 + likes 25), Maya on Nice List',
  s.jingle === 61 && s.niceList.includes('Maya') && s.elves.Omar.xp === 5 && s.queueLength === 1,
  `jingle=${s.jingle} nice=${JSON.stringify(s.niceList)} queue=${s.queueLength}`);
const stripDom = await page.evaluate(() => ({
  jingle: document.getElementById('d-jingle').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('sh-cta').textContent,
}));
check('strip DOM shows HOHO READY/vote/stocking progress/rank, CTA teaches commands',
  /HOHO 61!/.test(stripDom.jingle) && /COZY0/.test(stripDom.vote) &&
  /stocking 0\/5/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /HOHO/.test(stripDom.cta) && /PATIENT/.test(stripDom.cta) && /STOCKING/.test(stripDom.cta),
  JSON.stringify(stripDom));
await page.waitForTimeout(900); // let engine MVP bar settle clear of the strip
await page.screenshot({ path: path.join(OUT, '026-feature.png') });
await comment('Uma', 'HOHO');
await page.waitForTimeout(500);
s = await state();
check('HOHO at 61: Zoe wish granted, Omar seated next, jingle spent, Uma Elf Helper (10 XP)',
  s.hohos === 1 && s.wishesGranted === 1 && s.currentChild && s.currentChild.name === 'Omar' &&
  s.jingle === 0 && s.elves.Uma.xp === 10 && s.elves.Uma.rank === 1,
  `hohos=${s.hohos} granted=${s.wishesGranted} current=${s.currentChild && s.currentChild.name} uma=${JSON.stringify(s.elves.Uma)}`);
// overcharge: likes 25+25, large gift 18 (sleigh), likes 25, wish comments 3x3
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
s = await gift('Ethan', 999); // +18 jingle = 68, sleigh ride
check('large gift: jingle 68, Ethan XP 20, sleigh ride counted',
  s.jingle === 68 && s.elves.Ethan.xp === 20 && s.sleighRides === 1,
  `jingle=${s.jingle} rides=${s.sleighRides}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // jingle 93
await comment('P1', 'I wish for snow'); await comment('P2', 'I wish for snow');
await page.waitForTimeout(800); // P1,P2 queued behind Omar, jingle 99
await comment('P3', 'I wish for snow'); // +3 = 102: backfire shuffles [P1,P2] -> [P2,P1]
await page.waitForTimeout(800); // P3 then joins the end of the shuffled line
s = await state();
check('jingle hitting 100 unspent: BACKFIRE, jingle 0, line shuffled (P2,P1, then P3 joins)',
  s.backfires === 1 && s.jingle === 0 &&
  JSON.stringify(s.queue.map(q => q.name)) === JSON.stringify(['P2', 'P1', 'P3']),
  `backfires=${s.backfires} jingle=${s.jingle} queue=${JSON.stringify(s.queue.map(q => q.name))}`);

// ---- 5) golden stocking milestone per 5 wishes ----
await reset();
for (let i = 1; i <= 6; i++) await comment('Kid' + i, 'I wish for toy ' + i);
await page.waitForTimeout(1600); // queueFx: Kid1 seated, Kid2..6 in line
s = await state();
check('six wish comments: Kid1 seated, five in line, jingle 18',
  s.currentChild && s.currentChild.name === 'Kid1' && s.queueLength === 5 && s.jingle === 18,
  `current=${s.currentChild && s.currentChild.name} queue=${s.queueLength} jingle=${s.jingle}`);
for (let i = 0; i < 5; i++) await nextChild();
s = await state();
check('5th wish granted: golden stocking dropped, Kid6 seated',
  s.wishesGranted === 5 && s.stockingPending === 1 && s.stockingsDropped === 1 &&
  s.currentChild && s.currentChild.name === 'Kid6',
  `granted=${s.wishesGranted} pending=${s.stockingPending} current=${s.currentChild && s.currentChild.name}`);
await comment('Uma', 'STOCKING');
await page.waitForTimeout(400);
s = await state();
check('STOCKING claims it: golden present for Kid6, +30 jingle (48), Uma Elf Helper (15 XP)',
  s.stockingsClaimed === 1 && s.stockingPending === 0 && s.jingle === 48 &&
  /GOLDEN/.test(s.currentChild.present) && s.elves.Uma.xp === 15 && s.elves.Uma.rank === 1,
  `claimed=${s.stockingsClaimed} jingle=${s.jingle} present=${s.currentChild && s.currentChild.present}`);
await comment('Vic', 'STOCKING'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second STOCKING is a no-op', s.stockingsClaimed === 1 && !s.elves.Vic,
  `claimed=${s.stockingsClaimed}`);

// ---- 6) PATIENT x3 comeback + NAUGHTY chaos vs WARM x3 ----
await reset();
await comment('Ava', 'I wish for a puppy!');
await comment('Ben', 'I wish for a train!');
await comment('Cleo', 'I wish for a kite!');
await page.waitForTimeout(1100); // Ava seated, Ben+Cleo in line
s = await gift('Zoe', 199); // line skip: Zoe jumps ahead of Ben
check('line skip bumps Ben: queue Zoe,Ben,Cleo, patient candidate is Ben',
  JSON.stringify(s.queue.map(q => q.name)) === JSON.stringify(['Zoe', 'Ben', 'Cleo']) &&
  s.patientCandidate === 'Ben',
  `queue=${JSON.stringify(s.queue.map(q => q.name))} candidate=${s.patientCandidate}`);
await comment('W1', 'PATIENT');
await comment('W2', 'PATIENT');
await comment('W2', 'PATIENT'); // duplicate viewer
await page.waitForTimeout(400);
s = await state();
check('PATIENT x2 distinct (duplicate ignored): Ben still bumped at 2/3',
  s.patient === 2 && s.patientPicks === 0 && s.queue[0].name === 'Zoe',
  `patient=${s.patient} queue=${JSON.stringify(s.queue.map(q => q.name))}`);
await comment('W3', 'PATIENT');
await page.waitForTimeout(400);
s = await state();
check('3rd PATIENT restores Ben to the front with PATIENT PICK badge, supporters +5 XP',
  s.patientPicks === 1 && s.patient === 0 && s.queue[0].name === 'Ben' &&
  /PATIENT PICK/.test(s.queue[0].badge) && s.elves.W1.xp === 5,
  `picks=${s.patientPicks} queue=${JSON.stringify(s.queue.map(q => q.name))} badge=${s.queue[0].badge}`);
await comment('Chaos1', 'NAUGHTY');
await page.waitForTimeout(300);
s = await state();
check('NAUGHTY dumps coal: naughty active, chaos tally up',
  s.naughty === true && s.naughtyCommands === 1 && s.warm === 0,
  `naughty=${s.naughty} cmds=${s.naughtyCommands}`);
await comment('Chaos2', 'NAUGHTY'); // already naughty / cooldown
await page.waitForTimeout(300);
s = await state();
check('second NAUGHTY is a no-op', s.naughtyCommands === 1, `cmds=${s.naughtyCommands}`);
await emit([{ type: 'like', name: 'Noah', count: 10 }]);
await page.waitForTimeout(400);
s = await state();
check('like while naughty: Nice List frozen (Noah not added)',
  !s.niceList.includes('Noah'), `nice=${JSON.stringify(s.niceList)}`);
await comment('L1', 'WARM');
await comment('L2', 'WARM');
await comment('L2', 'WARM'); // duplicate viewer
await page.waitForTimeout(400);
s = await state();
check('WARM x2 distinct (duplicate ignored): still naughty at 2/3',
  s.warm === 2 && s.naughty === true && s.warmWins === 0,
  `warm=${s.warm} naughty=${s.naughty}`);
await comment('L3', 'WARM');
await page.waitForTimeout(400);
s = await state();
check('3rd WARM melts the coal, warmers +5 XP',
  s.naughty === false && s.warmWins === 1 && s.warm === 0 && s.elves.L1.xp === 5,
  `naughty=${s.naughty} wins=${s.warmWins}`);
await emit([{ type: 'like', name: 'Noah', count: 10 }]);
await page.waitForTimeout(400);
s = await state();
check('like after WARM win: Noah joins the Nice List again',
  s.niceList.includes('Noah'), `nice=${JSON.stringify(s.niceList)}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['I wish for snow!', 'COZY', 'QUICK', 'HOHO', 'hoho please', 'NAUGHTY', 'WARM', 'PATIENT', 'STOCKING', 'Merry Christmas!'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2400);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.jingle <= 99 && s.queueLength <= 30 &&
  Object.keys(s.elves).length >= 10 && s.sleighRides === 1,
  `gifts=${s.totalGifts} jingle=${s.jingle} queue=${s.queueLength} elves=${Object.keys(s.elves).length} mode=${s.paceMode} backfires=${s.backfires} naughty=${s.naughty}`);
await page.evaluate(() => document.getElementById('sh-sleigh').click()); // streamer dismisses cutscene
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '026-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '026-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-026: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
