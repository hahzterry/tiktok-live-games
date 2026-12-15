// Depth proof for 067-spray-wall: node tests/depth-067.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MIST charge SPRAY 60-99 front-of-queue + portrait upgrade
// + speed boost / 100 NOZZLE CLOG boost wiped + 15% dots re-spray,
// WILDSTYLE/STENCIL first-to-3 vote with real effects, BUFF SQUAD vs GUARD
// x3 + expiry buffing the newest portrait off the wall, REWIND x3
// back-of-queue comeback, GOLDEN NOZZLE every 5 gifts front+gold+shield,
// Mural Crew XP ranks persisted in localStorage), normal me-join + gift flow
// unchanged, sealing celebration guard + fresh-wall restart resetting depth,
// 0 pageerrors, screenshots tests/screenshots/depth/067-*.png. Portraits
// take ~4.2s (spray+naming+sealing), so expiry assertions track
// completedCount across the hazard window instead of pinning it.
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
const URL1 = `http://127.0.0.1:${port}/games/067-spray-wall/?sim=1`;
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
// Track completedCount/onWall across a hazard expiry (portraits finish
// during the 8s window, so pin the delta, not the absolute count).
const waitNotSealing = () => pollUntil(x => x.phase !== 'sealing', 40, 100);
const trackExpiry = () => page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let before = null, s = window.__tiklive.state();
  for (let i = 0; i < 160 && s.buffWins === 0; i++) {
    before = { completedCount: s.completedCount, onWall: s.onWall.slice() };
    await sleep(100); s = window.__tiklive.state();
  }
  return { before, after: s };
});

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: mist 0, no votes/mode, no buff/rewind/nozzle/shield/crew, periodic buff armed, decorative idle',
  s.mist === 0 && s.sprayClaims === 0 && s.wildVotes === 0 && s.stencilVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rewind === null && s.shield === false &&
  s.topCrew === null && s.phase === 'idle' && s.buffs === 0 &&
  s.buffInMs > 0 && s.buffInMs <= 50000,
  `mist=${s.mist} mode=${s.mode} buffInMs=${s.buffInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sw-header'), scene: r('#sw-wall-wrap'),
    cta: document.getElementById('sw-cta').textContent, ctaBottom: r('#sw-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=808px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 808 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches SPRAY/GUARD/NOZZLE', /SPRAY/.test(rects.cta) && /GUARD/.test(rects.cta) && /NOZZLE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '067-idle.png') });

// ---- 2) normal me-join + gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // chat charge +3 each, Ava paints, Liam queues
s = await gift('Ava', 10); // small gift: mist +6, Ava 6 XP, current portrait stays standard
check('normal join+gift: Ava painting, Liam queued, mist 12, Ava 6 XP, giftsSeen 1',
  s.current === 'Ava' && s.queueCount === 1 && s.queue[0].name === 'Liam' &&
  s.mist === 12 && s.crew.Ava.xp === 6 && s.giftsSeen === 1 && s.mode === null,
  `mist=${s.mist} current=${s.current} queue=${JSON.stringify(s.queue)}`);
await emit([ // GUARD no buff, REWIND not open, NOZZLE none pending, BUFF <3 crew
  { type: 'comment', name: 'Cleo', text: 'GUARD' }, { type: 'comment', name: 'Dan', text: 'REWIND' },
  { type: 'comment', name: 'Eve', text: 'NOZZLE' }, { type: 'comment', name: 'Finn', text: 'BUFF' }]);
s = await state();
check('GUARD/REWIND/NOZZLE/BUFF with nothing active: no-op, no XP, mist untouched',
  s.guardWins === 0 && s.rewindWins === 0 && s.nozzleClaims === 0 && s.buffs === 0 &&
  s.mist === 12 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `mist=${s.mist}`);
await comment('Hank', 'spray please'); // exact-word only: normal chat charge
s = await state();
check('"spray please" is not a command: Hank not queued, mist 15, Hank 1 XP, no claim',
  !s.queue.some(q => q.name === 'Hank') && s.current !== 'Hank' && s.mist === 15 &&
  s.sprayClaims === 0 && s.crew.Hank.xp === 1,
  `mist=${s.mist} queue=${JSON.stringify(s.queue)}`);
await emit([{ type: 'follow', name: 'Maya' }]); // joins queue, mist +5
s = await state();
check('follow unchanged: Maya queues behind Liam, mist 20, Maya 5 XP',
  s.queueCount === 2 && s.queue[1].name === 'Maya' && s.mist === 20 && s.crew.Maya.xp === 5,
  `mist=${s.mist} queue=${JSON.stringify(s.queue)}`);

// ---- 3) WILDSTYLE/STENCIL vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WILDSTYLE' },
  { type: 'comment', name: 'Ben', text: 'stencil' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'WILDSTYLE' }]);
s = await state();
check('WILDSTYLE leading 2-1 but under 3: no style yet, voters +2 XP, nobody queued',
  s.mode === null && s.wildVotes === 2 && s.stencilVotes === 1 && s.crew.Ava.xp === 2 &&
  s.queueCount === 0,
  `mode=${s.mode} votes=${s.wildVotes}-${s.stencilVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STENCIL' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'STENCIL' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.wildVotes === 1 && s.stencilVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.wildVotes}-${s.stencilVotes}`);
await comment('Dave', 'STENCIL'); // third stencil vote
s = await state();
check('first to 3: STENCIL style for ~45s, votes reset',
  s.mode === 'stencil' && s.wildVotes === 0 && s.stencilVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // stencil: mist double +20
s = await state();
check('STENCIL effect: 200 likes charge mist double (+20)', s.mist === 20, `mist=${s.mist}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'WILDSTYLE' },
  { type: 'comment', name: 'Jack', text: 'WILDSTYLE' }, { type: 'comment', name: 'Kim', text: 'WILDSTYLE' }]);
s = await state();
check('fresh vote first to 3: WILDSTYLE style replaces STENCIL', s.mode === 'wildstyle' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // wildstyle: share mist double +10, Eve joins + paints
s = await state();
check('WILDSTYLE effect: share charges mist double (20->30), Eve 3 XP painting',
  s.mist === 30 && s.crew.Eve.xp === 3 && s.current === 'Eve',
  `mist=${s.mist} current=${s.current}`);

// ---- 4) SPRAY taps then blasts at 60+; GOLDEN NOZZLE at 5th gift ----
await reset();
await comment('Mia', 'SPRAY'); // under 60: taps the can +6, no join, no XP
s = await state();
check('SPRAY under 60 adds mist: 6, no claim, Mia not queued/painting, no XP',
  s.mist === 6 && s.sprayClaims === 0 && s.queueCount === 0 && s.currentDecorative === true && !s.crew.Mia,
  `mist=${s.mist}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // mist 6
s = await gift('Ava', 10);   // mist 12, gifts 1
s = await gift('Liam', 10);  // mist 18, gifts 2
s = await gift('Ava', 10);   // mist 24, gifts 3
s = await gift('Liam', 10);  // mist 30, gifts 4
check('mist charged to 30 (chat+gifts), no nozzle yet',
  s.mist === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `mist=${s.mist}`);
s = await gift('Ava', 10); // 5th gift: golden nozzle dropped, mist 36
check('5th gift: GOLDEN NOZZLE pending, mist 36',
  s.goldenPending === 1 && s.mist === 36, `golden=${s.goldenPending} mist=${s.mist}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 mist = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // mist 56
await comment('Heidi', 'go painters!'); // chat charge +3 = 59
await comment('Mia', 'SPRAY'); // can tap +6 = 65 (SPRAY window)
s = await state();
check('likes/share/follow/chat/tap charge mist to 65 (SPRAY window)',
  s.mist === 65, `mist=${s.mist}`);
const stripDom = await page.evaluate(() => ({
  mist: document.getElementById('d-mist').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SPRAY ready/vote/nozzle/rank',
  /SPRAY 65/.test(stripDom.mist) && /WILDSTYLE 0/.test(stripDom.vote) &&
  /NOZZLE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '067-feature.png') });
await comment('Vic', 'SPRAY'); // blast: front of queue, upgraded large, mist spent, boost up
s = await state();
check('SPRAY at 65: Vic front of queue upgraded large, mist spent, Vic 10 XP, boost up',
  s.sprayClaims === 1 && s.mist === 0 && s.queue[0].name === 'Vic' && s.queue[0].size === 'large' &&
  s.crew.Vic.xp === 10 && s.boost > 0.4,
  `claims=${s.sprayClaims} queue=${JSON.stringify(s.queue)} boost=${s.boost}`);
await waitNotSealing(); // boost sped Ava into sealing; claim outside the guard window
await comment('Vic', 'NOZZLE'); // claims golden nozzle: gold + shield, stays front
s = await state();
check('NOZZLE claims golden nozzle: shield up, Vic front/painting, Vic 25 XP Writer',
  s.nozzleClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  (s.current === 'Vic' || (s.queue[0] && s.queue[0].name === 'Vic')) &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2,
  `claims=${s.nozzleClaims} queue=${JSON.stringify(s.queue)}`);

// ---- 5) BUFF SQUAD vs GUARD x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // mist 9, crew 3
await comment('Chaos1', 'BUFF');
s = await state();
check('BUFF spotted: hazard on, GUARD open, spotter tally up',
  s.buffActive === true && s.buffs === 1 && s.guard === 0 &&
  s.topBuffCaller.name === 'Chaos1',
  `buffs=${s.buffs} guard=${s.guard}`);
await page.screenshot({ path: path.join(OUT, '067-hazard.png') });
await comment('Chaos2', 'BUFF'); // active / 20s cooldown
s = await state();
check('second BUFF inside cooldown is a no-op', s.buffs === 1, `buffs=${s.buffs}`);
await emit([{ type: 'comment', name: 'L1', text: 'GUARD' },
  { type: 'comment', name: 'L2', text: 'GUARD' },
  { type: 'comment', name: 'L2', text: 'GUARD' }]); // duplicate
s = await state();
check('GUARD x2 distinct (duplicate ignored): squad still rolling at 2/3',
  s.guard === 2 && s.guardWins === 0 && s.buffActive === true, `guard=${s.guard}`);
await comment('L3', 'GUARD');
s = await state();
check('3rd GUARD blocks the squad: +10 mist, guard crew +5 XP each',
  s.guardWins === 1 && s.guard === null && s.buffActive === false &&
  s.mist === 19 && s.crew.L1.xp === 5,
  `wins=${s.guardWins} mist=${s.mist}`);

// ---- 6) buff expiry penalty; REWIND x3 back-of-queue comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // mist 9, crew 3
await comment('Chaos1', 'BUFF');
s = await state();
check('expiry setup: buff squad rolling, mist 9',
  s.buffActive === true && s.guard === 0 && s.mist === 9, `mist=${s.mist}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // boost: queued portraits finish well before expiry
const expiry = await trackExpiry(); // 8s window expires uncountered
check('buff expiry: newest portrait buffed off the wall (completed -1), squad spent',
  expiry.after.buffWins === 1 && expiry.after.guard === null &&
  expiry.after.completedCount === expiry.before.completedCount - 1 &&
  expiry.after.onWall.length === expiry.before.onWall.length - 1,
  `before=${JSON.stringify(expiry.before)} after completed=${expiry.after.completedCount} onWall=${JSON.stringify(expiry.after.onWall)}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' },
  { type: 'comment', name: 'Noah', text: 'me' },
  { type: 'comment', name: 'Ivy', text: 'me' }]); // Ava paints, queue Liam/Maya/Noah/Ivy
s = await pollUntil(x => x.rewindTarget === 'Ivy', 40); // Ava done -> Liam paints, queue 3, Ivy at back
check('portrait on wall + 3 waiting: REWIND comeback opens for back-of-queue Ivy',
  s.rewind === 0 && s.rewindTarget === 'Ivy' && s.completedCount >= 1,
  `rewind=${s.rewind}/${s.rewindTarget} completed=${s.completedCount} queue=${JSON.stringify(s.queue)}`);
await emit([{ type: 'comment', name: 'W1', text: 'REWIND' },
  { type: 'comment', name: 'W2', text: 'REWIND' }, { type: 'comment', name: 'W2', text: 'REWIND' }]); // duplicate
s = await state();
check('REWIND x2 distinct (duplicate ignored): still open at 2/3',
  s.rewind === 2 && s.rewindWins === 0, `rewind=${s.rewind}`);
await comment('W3', 'REWIND');
s = await state();
check('3rd REWIND rewinds Ivy: front of queue upgraded large, comeback spent, rewind crew +10 XP',
  s.rewindWins === 1 && s.rewind === null && s.rewindUsed === true &&
  s.queue[0].name === 'Ivy' && s.queue[0].size === 'large' &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rewindWins} queue=${JSON.stringify(s.queue)}`);
await page.screenshot({ path: path.join(OUT, '067-comeback.png') });

// ---- 7) mist hitting 100 unspent: NOZZLE CLOG ----
await reset();
await comment('Ava', 'me'); // mist 3, Ava paints
s = await gift('Ava', 199); // medium: mist 13, current large+splash
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // mist 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // mist +2 = 99
s = await state();
check('mist at 99 (SPRAY-window edge), no clog yet', s.mist === 99 && s.clogs === 0,
  `mist=${s.mist}`);
s = await page.evaluate(() => { // emit + read synchronously (like-meter boost lands later)
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return window.__tiklive.state();
}); // chat charge +3 = 102 unspent -> clog
check('mist hitting 100 unspent: NOZZLE CLOG, mist spent, spray boost wiped',
  s.clogs === 1 && s.mist === 0 && s.boost === 0,
  `clogs=${s.clogs} boost=${s.boost}`);

// ---- 8) buff expiry penalty absorbed by golden-nozzle shield ----
await reset();
await waitNotSealing();
await comment('Ruby', 'me'); // mist 3, Ava paints
for (let i = 0; i < 5; i++) s = await gift('Ruby', 10); // mist 33, nozzle pending, Ruby 26 XP
await waitNotSealing();
await comment('Vic', 'NOZZLE'); // front of queue, gold + shield
await waitNotSealing();
await comment('Nina', 'me'); // 3rd crew so BUFF can be spotted, mist 36
s = await state();
check('shield setup: nozzle claimed, shield up, Vic front, mist 36, Ruby 26 XP',
  s.shield === true && s.nozzleClaims === 1 &&
  (s.current === 'Vic' || (s.queue[0] && s.queue[0].name === 'Vic')) &&
  s.mist === 36 && s.crew.Ruby.xp === 26,
  `queue=${JSON.stringify(s.queue)} mist=${s.mist}`);
await comment('Chaos1', 'BUFF');
s = await state();
check('buff squad incoming for shield test', s.buffActive === true && s.guard === 0, `buffs=${s.buffs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // boost: queued portraits finish well before expiry
const shielded = await trackExpiry(); // 8s window expires uncountered
check('buff expiry: golden shield absorbs the buff (completed holds, shield spent)',
  shielded.after.buffWins === 1 && shielded.after.guard === null &&
  shielded.after.shield === false && shielded.after.shieldedPenalties === 1 &&
  shielded.after.completedCount === shielded.before.completedCount,
  `wins=${shielded.after.buffWins} shielded=${shielded.after.shieldedPenalties} before=${shielded.before.completedCount} after=${shielded.after.completedCount}`);

// ---- 9) Mural Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Writer on top), mist fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Writer' && s.mist === 0,
  `topCrew=${JSON.stringify(s.topCrew)} mist=${s.mist}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('067-spray-wall-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) sealing celebration guard + fresh-wall restart resets depth ----
await comment('Ava', 'me'); // mist 3, Ava paints
s = await page.evaluate(async () => { // wait for sealing, then fire depth words + gift inside it
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 200 && window.__tiklive.state().phase !== 'sealing'; i++) await sleep(40);
  const emit1 = (type, name, extra) => window.TikLive.emit({ type, viewer: { name, photoUrl: '' }, ...extra });
  emit1('comment', 'Cleo', { text: 'SPRAY' });
  emit1('comment', 'Dan', { text: 'WILDSTYLE' });
  emit1('comment', 'Eve', { text: 'GUARD' });
  emit1('comment', 'Finn', { text: 'NOZZLE' });
  emit1('gift', 'Zoe', { coins: 10 }); // gift during sealing: normal queue-jump only
  return window.__tiklive.state();
});
check('sealing guard: depth words + gift are no-ops (mist/votes/nozzle frozen, no Zoe XP, Zoe queued normally)',
  s.phase === 'sealing' && s.mist === 3 && s.sprayClaims === 0 && s.wildVotes === 0 &&
  s.mode === null && s.goldenPending === 0 && s.nozzleClaims === 0 && s.giftsSeen === 0 &&
  !s.crew.Zoe && s.queue[0] && s.queue[0].name === 'Zoe',
  `phase=${s.phase} mist=${s.mist} giftsSeen=${s.giftsSeen} queue=${JSON.stringify(s.queue)}`);
await page.screenshot({ path: path.join(OUT, '067-results.png') });
await reset();
await comment('Zoe', 'me'); // mist 3, Zoe paints standard
await emit([{ type: 'comment', name: 'Ava', text: 'WILDSTYLE' },
  { type: 'comment', name: 'Ben', text: 'WILDSTYLE' },
  { type: 'comment', name: 'Cleo', text: 'WILDSTYLE' }]); // wildstyle mode
await emit(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map(name => ({ type: 'gift', name, coins: 999 }))); // mist 87, nozzle pending
s = await state();
check('fresh-wall setup: wildstyle mode, mist 87, golden nozzle pending, wall 1',
  s.mode === 'wildstyle' && s.mist === 87 && s.goldenPending === 1 && s.wallNumber === 1,
  `mode=${s.mode} mist=${s.mist} golden=${s.goldenPending}`);
s = await pollUntil(x => x.wallNumber === 2, 200); // Zoe + 5 XL fill wall 1, G6 starts wall 2
check('fresh wall auto-starts: wall 2, mist/mode/shield/nozzle/rewind reset, crew XP persists (G1 20)',
  s.wallNumber === 2 && s.mist === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.rewindUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 20,
  `wall=${s.wallNumber} mist=${s.mist} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['go!', 'WILDSTYLE', 'STENCIL', 'SPRAY', 'BUFF', 'GUARD', 'REWIND', 'NOZZLE', 'me', 'WILDSTYLE'];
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
check('flood survived, caps hold, depth state sane (mist 75, wildstyle mode, vote 1-1, buff spotted + GUARD 2/3, 12 crew, Fan8 painting)',
  s.totalGifts === 3 && s.mist === 75 && s.sprayClaims === 0 && s.clogs === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'wildstyle' && s.wildVotes === 1 && s.stencilVotes === 1 &&
  s.buffs === 1 && s.guard === 2 && s.current === 'Fan8' &&
  s.queueCount === 4 && s.phase === 'spraying',
  `gifts=${s.totalGifts} mist=${s.mist} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.wildVotes}-${s.stencilVotes} buffs=${s.buffs} guard=${s.guard} current=${s.current} queue=${s.queueCount}`);
await page.screenshot({ path: path.join(OUT, '067-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '067-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-067: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
