// Depth proof for 033-counter-rush: node tests/depth-033.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SIZZLE meter 60+ free sides / 100 burnt batch,
// EXPRESS/GOURMET vote, GREASE FLARE vs VENT x3, SECOND x3 comeback for
// stranded unserved customers, GOLDEN TICKET every 5 gifts, Counter Crew XP
// ranks persisted in localStorage), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/033-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/033-counter-rush/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1259px) ----
let s = await state();
check('idle defaults: sizzle 0, no votes/mode, no flare/second/ticket/crew, 0 queue',
  s.sizzle === 0 && s.sizzleServices === 0 && s.expressVotes === 0 && s.gourmetVotes === 0 && s.mode === null &&
  s.ticketsPending === 0 && s.second === null && s.topCrew === null && s.queue === 0 && s.flares === 0,
  `sizzle=${s.sizzle} mode=${s.mode} queue=${s.queue}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cr-header'), hero: r('.p2-hero'), scene: r('#cr-canvas-wrap'),
    cta: document.getElementById('cr-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=1259px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 1259,
  JSON.stringify(rects));
check('rotating prompt teaches SIZZLE/VENT', /SIZZLE/.test(rects.cta) && /VENT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '033-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello counter!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: joined queue, +1 XP, +3 sizzle, no coins/mode change',
  s.queue === 1 && s.crew.Ava.xp === 1 && s.sizzle === 3 && s.coins === 0 && s.mode === null,
  `queue=${s.queue} xp=${s.crew.Ava && s.crew.Ava.xp} sizzle=${s.sizzle}`);
await comment('Ben', 'SIZZLE');  // sizzle under 60
await comment('Cleo', 'VENT');   // no flare
await comment('Dan', 'SECOND');  // nobody stranded
await comment('Eve', 'TICKET');  // no ticket pending
await page.waitForTimeout(400);
s = await state();
check('SIZZLE/VENT/SECOND/TICKET with nothing active: no-op, no XP, no queue join, sizzle untouched',
  s.sizzleServices === 0 && s.ventWins === 0 && s.secondSaves === 0 && s.ticketsClaimed === 0 &&
  s.sizzle === 3 && s.queue === 1 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `services=${s.sizzleServices} sizzle=${s.sizzle} queue=${s.queue}`);
await comment('Gina', 'sizzle please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"sizzle please" is not a command: normal comment joins queue, sizzle 6',
  s.sizzle === 6 && s.queue === 2 && s.crew.Gina.xp === 1, `sizzle=${s.sizzle} queue=${s.queue}`);

// ---- 3) EXPRESS/GOURMET vote (switchable, tie = house style) + GOURMET pay ----
await reset();
await comment('Ava', 'EXPRESS');
await comment('Ben', 'gourmet'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('EXPRESS/GOURMET tied 1-1: mode neutral, voters +2 XP, voters do not join queue',
  s.mode === null && s.expressVotes === 1 && s.gourmetVotes === 1 && s.crew.Ava.xp === 2 && s.queue === 0,
  `mode=${s.mode} votes=${s.expressVotes}-${s.gourmetVotes}`);
await comment('Cleo', 'EXPRESS');
await page.waitForTimeout(300);
s = await state();
check('EXPRESS leading 2-1: mode=express, cooks 1.4x',
  s.mode === 'express' && s.expressVotes === 2 && s.cookSpeedMult === 1.4,
  `mode=${s.mode} speed=${s.cookSpeedMult}`);
await comment('Cleo', 'GOURMET'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=gourmet, cooks 0.75x, no double XP',
  s.mode === 'gourmet' && s.expressVotes === 1 && s.gourmetVotes === 2 &&
  s.cookSpeedMult === 0.75 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.expressVotes}-${s.gourmetVotes} speed=${s.cookSpeedMult}`);
await comment('Cleo', 'GOURMET'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.gourmetVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.expressVotes}-${s.gourmetVotes}`);
await comment('Dave', 'hungry');
await page.waitForTimeout(300);
s = await gift('Dave', 10); // small order, gourmet kitchen
check('small gift under GOURMET: order on rail, Dave 6 XP, sizzle 11',
  s.rail === 1 && s.crew.Dave.xp === 6 && s.sizzle === 11,
  `rail=${s.rail} dave=${JSON.stringify(s.crew.Dave)} sizzle=${s.sizzle}`);
for (let i = 0; i < 40; i++) { // walk + 4s cook at 0.75x
  await page.waitForTimeout(500);
  s = await state();
  if (s.ordersCompleted > 0) break;
}
check('GOURMET serve pays 15 coins (10 +50%) and 6 stars (5 +1), Dave leaves queue',
  s.mode === 'gourmet' && s.ordersCompleted === 1 && s.coins === 15 && s.stars === 6 && s.queue === 0,
  `coins=${s.coins} stars=${s.stars} served=${s.ordersCompleted}`);

// ---- 4) sizzle meter: charge to 69, SIZZLE pays sides; 100 burns; TICKET at 5th gift ----
await reset();
s = await gift('Zoe', 199); // medium: joins queue, combo order, +8 XP, +12 sizzle
check('medium gift: +12 sizzle, Zoe +8 XP, combo on rail',
  s.sizzle === 12 && s.crew.Zoe.xp === 8 && s.rail === 1 && s.queue === 1,
  `sizzle=${s.sizzle} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // orders for Zoe, +8 sizzle each
await emit([{ type: 'follow', name: 'Omar' }]); // joins queue, +8 sizzle
await page.waitForTimeout(600);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // rush mode + 25 sizzle
await page.waitForTimeout(2400);
s = await state();
check('sizzle charged to 69 (combo 12 + smalls 24 + follow 8 + likes 25), Omar +5 XP',
  s.sizzle === 69 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `sizzle=${s.sizzle} gifts=${s.totalGifts}`);
for (let i = 0; i < 40; i++) { // let the rail clear so the sides payout is exact
  await page.waitForTimeout(500);
  s = await state();
  if (s.rail === 0) break;
}
check('rail cleared: 55 coins served (25+10+10+10), Omar still queued, sizzle held at 69',
  s.rail === 0 && s.coins === 55 && s.queueNames.includes('Omar') && s.sizzle === 69,
  `coins=${s.coins} queue=${JSON.stringify(s.queueNames)} sizzle=${s.sizzle}`);
const stripDom = await page.evaluate(() => ({
  sizzle: document.getElementById('d-sizzle').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SIZZLE READY/vote/ticket progress/rank',
  /SIZZLE 69!/.test(stripDom.sizzle) && /EXPRESS 0/.test(stripDom.vote) &&
  /ticket 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '033-feature.png') });
const beforeSizzle = await state(); // NPC may have drifted in; sides pay per queued customer
await comment('Uma', 'SIZZLE');
await page.waitForTimeout(400);
s = await state();
check('SIZZLE at 69: free sides +5 coins per queued customer, sizzle spent, Uma promoted Counter Regular (10 XP)',
  s.sizzleServices === 1 && s.sizzle === 0 &&
  s.coins === beforeSizzle.coins + beforeSizzle.queue * 5 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `services=${s.sizzleServices} coins=${s.coins} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: likes 25+25, large gift 18 (5th gift drops the ticket), likes 25, comments 3x3
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400);
s = await gift('Ethan', 999); // feast for Omar, +18 sizzle = 68, Ethan +20 XP, TICKET at 5th gift
check('large gift: sizzle 68, Ethan 20 XP, GOLDEN TICKET dropped at 5th gift',
  s.sizzle === 68 && s.crew.Ethan.xp === 20 && s.ticketsPending === 1,
  `sizzle=${s.sizzle} tickets=${s.ticketsPending} gifts=${s.totalGifts}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400); // sizzle 93
const beforeBurnt = await state();
await comment('P1', 'pump it'); await comment('P2', 'pump it'); await comment('P3', 'pump it'); // +9 -> 102
await page.waitForTimeout(500);
s = await state();
check('sizzle hitting 100 unspent: BURNT BATCH, sizzle 0, till -15, ticket still waiting',
  s.burntBatches === 1 && s.sizzle === 0 && s.coins === beforeBurnt.coins - 15 && s.ticketsPending === 1,
  `burnt=${s.burntBatches} coins=${s.coins}`);
const beforeTicket = s.coins;
await comment('Uma', 'TICKET');
await page.waitForTimeout(400);
s = await state();
check('TICKET claims golden ticket: Uma +30 coins, front of queue, Taste Tester (25 XP)',
  s.ticketsClaimed === 1 && s.ticketsPending === 0 && s.coins === beforeTicket + 30 &&
  s.queueNames[0] === 'Uma' && s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `claimed=${s.ticketsClaimed} coins=${s.coins} queue=${JSON.stringify(s.queueNames)}`);
await comment('Vic', 'TICKET'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second TICKET is a no-op', s.ticketsClaimed === 1 && !s.crew.Vic, `claimed=${s.ticketsClaimed}`);

// ---- 5) GREASE FLARE slows cooks; VENT x3 clears it ----
await reset();
await comment('Ava', 'hi counter');
await page.waitForTimeout(300);
await comment('Chaos1', 'FLARE');
await page.waitForTimeout(400);
s = await state();
check('FLARE: grease flare active, cooks at half speed, chaos tally up, caller not queued',
  s.flareActive === true && s.flares === 1 && s.cookSpeedMult === 0.5 &&
  s.topChaos.name === 'Chaos1' && s.queue === 1,
  `flares=${s.flares} speed=${s.cookSpeedMult} queue=${s.queue}`);
await page.screenshot({ path: path.join(OUT, '033-flare.png') });
await comment('Chaos2', 'FLARE'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second FLARE inside cooldown is a no-op', s.flares === 1, `flares=${s.flares}`);
await comment('L1', 'VENT');
await comment('L2', 'VENT');
await comment('L2', 'VENT'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('VENT x2 distinct (duplicate ignored): flare still on at 2/3',
  s.vent === 2 && s.ventWins === 0 && s.flareActive === true,
  `vent=${s.vent} active=${s.flareActive}`);
await comment('L3', 'VENT');
await page.waitForTimeout(400);
s = await state();
check('3rd VENT clears the smoke: full speed, +10 saved-batch coins, vent crew +5 XP',
  s.ventWins === 1 && s.vent === 0 && s.flareActive === false &&
  s.cookSpeedMult === 1 && s.coins === 10 && s.crew.L1.xp === 5,
  `wins=${s.ventWins} coins=${s.coins} speed=${s.cookSpeedMult}`);

// ---- 6) SECOND x3 comeback for stranded unserved customers ----
await reset();
await comment('S1', 'seat one'); await comment('S2', 'seat two');
await comment('S3', 'seat three'); await comment('S4', 'seat four');
await page.waitForTimeout(600); // loop opens the rescue at 4 stranded
s = await state();
check('4 stranded unserved opens SECOND HELPING at 0/3',
  s.second === 0 && s.queue === 4 && s.rail === 0,
  `second=${s.second} queue=${s.queue}`);
await comment('W1', 'SECOND');
await comment('W2', 'SECOND');
await comment('W2', 'SECOND'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('SECOND x2 distinct: still open at 2/3, no orders yet',
  s.second === 2 && s.secondSaves === 0 && s.rail === 0, `second=${s.second}`);
await comment('W3', 'SECOND');
await page.waitForTimeout(600);
s = await state();
check('3rd SECOND rescues S1-S3: front of queue, 3 free orders on rail, rescuers +10 XP',
  s.secondSaves === 1 && s.second === null && s.rail === 3 &&
  s.queueNames.slice(0, 3).join(',') === 'S1,S2,S3' &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.secondSaves} rail=${s.rail} queue=${JSON.stringify(s.queueNames)}`);
await page.screenshot({ path: path.join(OUT, '033-second.png') });

// ---- 7) Counter Crew XP persists in localStorage across reload ----
await reset();
await comment('Persist', 'hello again');
await page.waitForTimeout(300);
s = await gift('Persist', 10); // +1 comment XP, +5 gift XP
check('Persist earns 6 XP before reload', s.crew.Persist.xp === 6,
  `persist=${JSON.stringify(s.crew.Persist)}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('033-counter-rush:crew'));
check('after reload: crew XP restored from localStorage, shift state fresh',
  s.crew.Persist && s.crew.Persist.xp === 6 && s.sizzle === 0 && s.queue === 0 &&
  !!stored && stored.includes('Persist'),
  `crew=${JSON.stringify(s.crew)} stored=${stored}`);
await reset();
s = await state();
const storedAfterReset = await page.evaluate(() => localStorage.getItem('033-counter-rush:crew'));
check('reset clears crew + persisted storage', !s.crew.Persist && storedAfterReset === null,
  `crew=${JSON.stringify(s.crew)} stored=${storedAfterReset}`);

// ---- 8) flood ----
const flood = [];
const texts = ['hello counter', 'EXPRESS', 'GOURMET', 'SIZZLE', 'sizzle please', 'FLARE', 'VENT', 'TICKET', 'SECOND', 'order'];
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
  s.totalGifts === 3 && s.sizzle < 100 && s.ticketsPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.vent <= 3 && s.queue >= 5,
  `gifts=${s.totalGifts} sizzle=${s.sizzle} crew=${Object.keys(s.crew).length} queue=${s.queue} mode=${s.mode} burnt=${s.burntBatches}`);
await page.screenshot({ path: path.join(OUT, '033-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '033-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-033: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
