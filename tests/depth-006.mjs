// Depth proof for 006-live-printer: node tests/depth-006.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (paper JAM + TAP/FIX unjam, loyalty punch-card gold foil,
// paper-theme VOTE tint, word-of-the-moment bonus, RUSH + gift queue jump),
// 0 pageerrors, screenshots to tests/screenshots/depth/006-*.png
// (idle/theme/feature-jam/flood/phone).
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
const URL1 = `http://127.0.0.1:${port}/games/006-live-printer/?sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const errors = [];
async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.__tiklive.reset());
  await page.waitForTimeout(250);
  return page;
}
const emit = (page, evs) => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = page => page.evaluate(() => window.__tiklive.state());
async function until(page, fn, label, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(150);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}
const comment = (name, text) => ({ type: 'comment', name, text });

// ---- 1) idle defaults, word bonus + cooldown, loyalty gold, theme vote ----
let page = await newPage();
let s = await state(page);
check('idle defaults no jam/theme, word INK, next jam 18',
  s.jammed === false && s.nextJamAt === 18 && s.jamNeeded === 8 && s.theme === '' &&
  s.themeVotes.PINK === 0 && s.word === 'INK' && s.wordHits === 0 &&
  s.loyaltyGold === 0 && s.rushes === 0 && s.sessionTotal === 0,
  `nextJamAt=${s.nextJamAt} word=${s.word}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), printers: r('#printer-row'), active: r('#active-print'), bottom: r('#bottom-row') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip in header, clear of printers + bottom chat zone',
  rects.strip.top > 120 && rects.strip.bottom <= rects.printers.top + 6 &&
  rects.active.top > rects.printers.top && rects.bottom.top > 1000,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '006-idle.png') });

// WORD: Ava hits INK, word rotates to PAPER; Bo's instant PAPER blocked by cooldown
await emit(page, [comment('Ava', 'I love INK!'), comment('Bo', 'PAPER please')]);
s = await until(page, x => x.sessionTotal >= 2, 'word + cooldown prints');
check('word bonus stamps slip, word rotates',
  s.wordHits === 1 && s.word === 'PAPER' && s.lastWordFinder === 'Ava',
  `hits=${s.wordHits} word=${s.word}`);
check('word cooldown blocks instant second hit, slip still prints',
  s.wordHits === 1 && s.word === 'PAPER' && s.lastPrintedName === 'Bo', `hits=${s.wordHits}`);
await page.waitForTimeout(3200); // word cooldown over
await emit(page, [comment('Bo', 'paper trail gang')]);
s = await until(page, x => x.sessionTotal >= 3, 'second word hit');
check('word hit after cooldown rotates to POPPY',
  s.wordHits === 2 && s.word === 'POPPY' && s.lastWordFinder === 'Bo', `hits=${s.wordHits} word=${s.word}`);

// LOYALTY: Ava has 1 stamp; 4 more distinct comments -> 5th slip is gold foil PRINT PAL
await emit(page, [
  comment('Ava', 'print me again'), comment('Ava', 'third slip please'),
  comment('Ava', 'fourth one here'), comment('Ava', 'fifth slip lets go'),
]);
s = await until(page, x => x.sessionTotal >= 7, 'loyalty prints');
check('loyalty 5th slip = gold foil + PRINT PAL title',
  s.loyaltyGold === 1 && s.loyaltyStamps.Ava === 5 && s.topLoyal.name === 'Ava' &&
  s.topLoyal.stamps === 5 && s.lastLoyaltyTitle === 'PRINT PAL' &&
  /loyalty-foil/.test(s.lastPrintedCls) && /PRINT PAL GOLD/.test(s.lastPrintedStamp),
  `gold=${s.loyaltyGold} cls=${s.lastPrintedCls} stamp=${s.lastPrintedStamp}`);

// THEME VOTE: changeable votes, leader PINK 4/5, vote comments print nothing
await emit(page, [
  comment('Ava', 'PINK'), comment('Bo', 'PINK'), comment('Cy', 'MINT'),
  comment('Cy', 'VOTE PINK'), comment('Di', 'pink'),
]);
await page.waitForTimeout(350);
s = await state(page);
check('theme votes tallied + changeable, no slips printed',
  s.theme === '' && s.themeVotes.PINK === 4 && s.themeVotes.MINT === 0 &&
  s.themeLeader === 'PINK' && s.sessionTotal === 7,
  JSON.stringify(s.themeVotes) + ' total=' + s.sessionTotal);
await emit(page, [comment('Eve', 'PINK')]);
await page.waitForTimeout(300);
s = await state(page);
check('5th vote wins PINK paper, tally resets',
  s.theme === 'PINK' && s.themesWon === 1 && s.themeVotes.PINK === 0 && s.themeInSec > 40,
  `theme=${s.theme} inSec=${s.themeInSec}`);
await emit(page, [comment('Fay', 'pink paper please')]);
s = await until(page, x => x.sessionTotal >= 8, 'themed print');
check('normal comment prints on PINK paper',
  s.lastPrintedName === 'Fay' && /theme-pink/.test(s.lastPrintedCls), 'cls=' + s.lastPrintedCls);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '006-theme.png') });
await emit(page, [comment('Gus', 'MINT')]);
await page.waitForTimeout(300);
s = await state(page);
check('votes closed while theme running',
  s.theme === 'PINK' && s.themeVotes.MINT === 0 && s.themeVotesRejected >= 1 && s.sessionTotal === 8,
  `rejected=${s.themeVotesRejected}`);
const stripDom = await page.evaluate(() => ({
  jam: document.getElementById('d-jam').textContent,
  theme: document.getElementById('d-theme').textContent,
  word: document.getElementById('d-word').textContent,
  loyal: document.getElementById('d-loyal').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows jam/theme/word/loyal/commands',
  /next jam/.test(stripDom.jam) && /PINK paper/.test(stripDom.theme) &&
  /WORD: POPPY/.test(stripDom.word) && /Ava/.test(stripDom.loyal) && /RUSH/.test(stripDom.cmds),
  JSON.stringify(stripDom));

// TAP with no jam prints like a normal comment
await emit(page, [comment('Hal', 'TAP')]);
s = await until(page, x => x.sessionTotal >= 9, 'tap prints when no jam');
check('TAP prints normally when not jammed', s.jammed === false && s.lastPrintedName === 'Hal');

// ---- 2) PAPER JAM at print 18: queue holds, gift jumps, RUSH, TAP/FIX unjam ----
const filler = [];
for (let i = 0; i < 9; i++) filler.push(comment('Filler' + i, 'filler slip ' + i));
await emit(page, filler);
s = await until(page, x => x.jammed === true, 'jam at 18', 15000);
check('PAPER JAM fires at print 18, next jam scheduled +24',
  s.sessionTotal === 18 && s.jams === 1 && s.jamPrinter >= 1 && s.jamPrinter <= 3 &&
  s.jamProgress === 0 && s.nextJamAt === 42,
  `total=${s.sessionTotal} printer=${s.jamPrinter} nextJamAt=${s.nextJamAt}`);
await emit(page, [
  comment('Aya', 'queued one'), comment('Ben', 'queued two'), comment('Cid', 'queued three'),
]);
await page.waitForTimeout(500);
s = await state(page);
check('jam holds the queue (nothing prints)',
  s.sessionTotal === 18 && s.queued === 3 &&
  JSON.stringify(s.queueNames) === JSON.stringify(['Aya', 'Ben', 'Cid']),
  `queued=${s.queued} names=${JSON.stringify(s.queueNames)}`);
await page.screenshot({ path: path.join(OUT, '006-feature.png') });
// gift jumps the held queue; RUSH bumps own slip to absolute front
await emit(page, [{ type: 'gift', name: 'Gia', coins: 10 }]);
await page.waitForTimeout(300);
s = await state(page);
check('gift jumps ahead of queued slips',
  JSON.stringify(s.queueNames) === JSON.stringify(['Gia', 'Aya', 'Ben', 'Cid']) && s.giftJumps >= 1,
  `names=${JSON.stringify(s.queueNames)} jumps=${s.giftJumps}`);
await emit(page, [comment('Cid', 'RUSH')]);
await page.waitForTimeout(250);
s = await state(page);
check('RUSH bumps own queued slip to front',
  JSON.stringify(s.queueNames) === JSON.stringify(['Cid', 'Gia', 'Aya', 'Ben']) &&
  s.rushes === 1 && s.lastRusher === 'Cid', `names=${JSON.stringify(s.queueNames)}`);
await emit(page, [comment('Cid', 'RUSH'), comment('Dan', 'RUSH'), comment('Eve2', 'RUSH')]);
await page.waitForTimeout(250);
s = await state(page);
check('RUSH no queued slip rejected (identical repeat engine-deduped)',
  s.rushes === 1 && s.rushRejected >= 2, `rushes=${s.rushes} rejected=${s.rushRejected}`);
// TAP/FIX: per-viewer cooldown, then 7 more distinct tappers unjam
await emit(page, [comment('Tapper1', 'TAP'), comment('Tapper1', 'FIX')]);
await page.waitForTimeout(300);
s = await state(page);
check('TAP progress 1/8, tap prints no slip, per-viewer cooldown blocks spam',
  s.jamProgress === 1 && s.sessionTotal === 18, `progress=${s.jamProgress}`);
await emit(page, [
  comment('Tapper2', 'FIX'), comment('Tapper3', 'TAP'), comment('Tapper4', 'UNJAM'),
  comment('Tapper5', 'TAP'), comment('Tapper6', 'FIX'), comment('Tapper7', 'TAP'),
  comment('Tapper8', 'FIX!'),
]);
s = await until(page, x => x.jammed === false && x.sessionTotal >= 22, 'unjam + queue drain', 15000);
const order = s.recentPrintNames.slice(-4);
check('8 taps unjam, credited, queue drains in RUSH/gift order',
  s.jamFixes === 1 && s.lastFixer === 'Tapper8' && s.queued === 0 &&
  JSON.stringify(order) === JSON.stringify(['Cid', 'Gia', 'Aya', 'Ben']),
  `fixer=${s.lastFixer} order=${JSON.stringify(order)}`);

// poster strains printer: 12+ prints since jam -> big gift jams early (before 42)
const filler2 = [];
for (let i = 0; i < 8; i++) filler2.push(comment('Strain' + i, 'strain slip ' + i));
await emit(page, filler2);
s = await until(page, x => x.sessionTotal >= 30, 'strain prints');
check('no jam before poster (30 < nextJamAt 42)', s.jammed === false && s.sessionTotal === 30);
await emit(page, [{ type: 'gift', name: 'PosterPam', coins: 999 }]);
s = await until(page, x => x.jammed === true, 'poster jam', 15000);
check('big POSTER jams a well-used printer early',
  s.jams === 2 && s.sessionTotal === 31 && /poster/.test(s.lastPrintedCls),
  `total=${s.sessionTotal} cls=${s.lastPrintedCls} nextJamAt=${s.nextJamAt}`);
const taps2 = [];
for (let i = 0; i < 8; i++) taps2.push(comment('Fixer' + i, i % 2 ? 'FIX' : 'TAP'));
await emit(page, taps2);
s = await until(page, x => x.jammed === false, 'second unjam', 15000);
check('second jam fixed by chat', s.jamFixes === 2 && s.lastFixer === 'Fixer7',
  `fixes=${s.jamFixes} fixer=${s.lastFixer}`);

// ---- 3) flood: commands + gifts + likes/follow/share/join ----
const flood = [];
for (let i = 0; i < 24; i++) {
  flood.push(comment('Fan' + i, ['PINK', 'TAP', 'RUSH', 'POPPY power', 'hello printer', 'MINT'][i % 6]));
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 10 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'gift', name: 'Flood2', coins: 999 },
  { type: 'like', name: 'FloodLike', count: 250 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
  { type: 'join', name: 'FloodJoin' },
]);
await page.waitForTimeout(2200);
s = await state(page);
check('flood survived, queue cap holds, depth state sane',
  s.queued <= 20 && s.sessionTotal > 31 && typeof s.jammed === 'boolean' &&
  s.loyaltyGold >= 1 && s.themesWon >= 1,
  `total=${s.sessionTotal} queued=${s.queued} jammed=${s.jammed} word=${s.word} hits=${s.wordHits}`);
await page.screenshot({ path: path.join(OUT, '006-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '006-phone.png') });
await page.close();

// ---- 4) reset restores defaults; spam dedupe intact; LEMON theme ----
page = await newPage();
await emit(page, [comment('Ivy', 'same text'), comment('Ivy', 'same text')]);
s = await until(page, x => x.sessionTotal >= 1, 'dedupe print');
await page.waitForTimeout(400);
s = await state(page);
check('duplicate spam still collapses to one print', s.sessionTotal === 1, 'total=' + s.sessionTotal);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
s = await state(page);
check('reset restores depth defaults',
  s.sessionTotal === 0 && s.jammed === false && s.nextJamAt === 18 && s.theme === '' &&
  s.word === 'INK' && s.wordHits === 0 && s.loyaltyGold === 0 && s.rushes === 0 && s.jams === 0,
  `word=${s.word} nextJamAt=${s.nextJamAt}`);
await emit(page, [
  comment('L1', 'LEMON'), comment('L2', 'LEMON'), comment('L3', 'LEMON'),
  comment('L4', 'LEMON'), comment('L5', 'VOTE LEMON'),
]);
await page.waitForTimeout(300);
s = await state(page);
check('LEMON theme wins on fresh page', s.theme === 'LEMON' && s.themesWon === 1, 'theme=' + s.theme);
await emit(page, [comment('Lem', 'lemon paper yay')]);
s = await until(page, x => x.sessionTotal >= 1, 'lemon print');
check('slip prints on LEMON paper', /theme-lemon/.test(s.lastPrintedCls), 'cls=' + s.lastPrintedCls);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-006: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
