// Depth proof for 028-car-wash: node tests/depth-028.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BLAST tank 60+ blasts dirt / 100 hose-bursts, SOAP/RINSE
// vote, MUDSTORM chaos vs SCRUB x3, RALLY x3 comeback, WAX per 5 gifts,
// Wash Crew XP ranks), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/028-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/028-car-wash/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1051px) ----
let s = await state();
check('idle defaults: tank 0, no votes/mode, no storm/rally/wax/crew, dirt 55',
  s.tank === 0 && s.blasts === 0 && s.soapVotes === 0 && s.rinseVotes === 0 && s.mode === null &&
  s.waxPending === 0 && s.rally === null && s.topCrew === null && s.dirtTotal === 55 && s.mudstorms === 0,
  `tank=${s.tank} mode=${s.mode} dirt=${s.dirtTotal}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#cw-canvas-wrap'), header: r('#cw-header') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene >=1051px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1051,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '028-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'mud ball incoming!');
await page.waitForTimeout(500);
s = await state();
check('normal comment: mud +4 dirt, +1 XP, +3 tank, no mode change',
  s.dirtTotal >= 59 && s.crew.Ava.xp === 1 && s.tank === 3 && s.mode === null,
  `dirt=${s.dirtTotal} xp=${s.crew.Ava && s.crew.Ava.xp} tank=${s.tank}`);
await comment('Ben', 'BLAST');  // tank under 60
await comment('Cleo', 'SCRUB'); // no storm
await comment('Dan', 'RALLY');  // no rally open
await comment('Eve', 'WAX');    // no wax pending
await page.waitForTimeout(400);
s = await state();
check('BLAST/SCRUB/RALLY/WAX with nothing active: no-op, no XP, tank untouched',
  s.blasts === 0 && s.scrubWins === 0 && s.rallySaves === 0 && s.waxClaimed === 0 &&
  s.tank === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `blasts=${s.blasts} tank=${s.tank}`);
await comment('Finn', 'blast please'); // exact-word only: normal comment
await page.waitForTimeout(500);
s = await state();
check('"blast please" is not a command: normal mud comment, tank 6',
  s.tank === 6 && s.crew.Finn.xp === 1 && s.dirtTotal >= 63, `tank=${s.tank} dirt=${s.dirtTotal}`); // +2 auto-drip may land

// ---- 3) SOAP/RINSE vote (switchable, tie = neutral) ----
await reset();
await comment('Ava', 'SOAP');
await comment('Ben', 'rinse'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('SOAP/RINSE tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.soapVotes === 1 && s.rinseVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.soapVotes}-${s.rinseVotes}`);
await comment('Cleo', 'SOAP');
await page.waitForTimeout(1400); // suds melt dirt
s = await state();
check('SOAP leading 2-1: mode=soap, dirt melting below 54',
  s.mode === 'soap' && s.soapVotes === 2 && s.dirtTotal < 54,
  `mode=${s.mode} dirt=${s.dirtTotal}`);
await comment('Cleo', 'RINSE'); // switch sides
await page.waitForTimeout(400);
s = await state();
check('switching flips it 1-2: mode=rinse, pressure floor 1.6, no double XP',
  s.mode === 'rinse' && s.soapVotes === 1 && s.rinseVotes === 2 &&
  s.pressure >= 1.6 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.soapVotes}-${s.rinseVotes} pressure=${s.pressure}`);
await comment('Cleo', 'RINSE'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.rinseVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.soapVotes}-${s.rinseVotes}`);

// ---- 4) tank vs dirt: charge to 61, BLAST; 100 bursts; wax at 5th gift ----
await reset();
s = await gift('Zoe', 199); // medium: mud bucket +12 (cap), +4 tank, chaos tally
check('medium gift: bucket dirt 67, +4 tank, Zoe is chaos leader',
  s.dirtTotal === 67 && s.tank === 4 && s.topChaos && s.topChaos.name === 'Zoe',
  `dirt=${s.dirtTotal} tank=${s.tank} chaos=${JSON.stringify(s.topChaos)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // foam -12, +8 tank each
await emit([{ type: 'follow', name: 'Omar' }]); // golden mud +8, +8 tank
await page.waitForTimeout(600);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // batch: +25 tank
await page.waitForTimeout(1400);
s = await state();
check('tank charged to 61 (bucket 4 + foam 24 + follow 8 + likes 25), dirt 39',
  s.tank === 61 && s.dirtTotal === 39 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `tank=${s.tank} dirt=${s.dirtTotal} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  tank: document.getElementById('d-tank').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('cw-cta').textContent,
}));
check('strip DOM shows BLAST READY/vote/wax progress/rank, CTA teaches commands',
  /BLAST 61!/.test(stripDom.tank) && /SOAP 0/.test(stripDom.vote) &&
  /wax 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /BLAST/.test(stripDom.cta) && /RALLY/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '028-feature.png') });
await comment('Uma', 'BLAST');
await page.waitForTimeout(400);
s = await state();
check('BLAST at 61: 20 dirt blasted off, tank spent, Uma promoted Scrubber (10 XP)',
  s.blasts === 1 && s.tank === 0 && s.dirtTotal <= 21 && // +2 auto-drip may land during screenshot
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `blasts=${s.blasts} dirt=${s.dirtTotal} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: likes 25+25, large gift 18 (5th gift drops the wax), likes 25, comments 3x3
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
s = await gift('Ethan', 999); // +18 tank = 68, second washer, wax at 5th gift
check('large gift: tank 68, Ethan XP 20, WAX dropped at 5th gift',
  s.tank === 68 && s.crew.Ethan.xp === 20 && s.waxPending === 1,
  `tank=${s.tank} wax=${s.waxPending} gifts=${s.totalGifts}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // tank 93
await comment('P1', 'pump it'); await comment('P2', 'pump it'); await comment('P3', 'pump it'); // +9 -> 102
await page.waitForTimeout(600);
s = await state();
check('tank hitting 100 unspent: HOSE BURST, tank 0, wax still waiting',
  s.bursts === 1 && s.tank === 0 && s.waxPending === 1,
  `bursts=${s.bursts} tank=${s.tank}`);
await comment('Uma', 'WAX');
await page.waitForTimeout(400);
s = await state();
check('WAX claims polish: tank +30, Uma Foam Ace (25 XP)',
  s.waxClaimed === 1 && s.waxPending === 0 && s.tank === 30 &&
  s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `claimed=${s.waxClaimed} tank=${s.tank} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'WAX'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second WAX is a no-op', s.waxClaimed === 1 && !s.crew.Vic, `claimed=${s.waxClaimed}`);

// ---- 5) MUDSTORM chaos vs SCRUB x3 ----
await reset();
await comment('Chaos1', 'MUDSTORM');
await page.waitForTimeout(300);
s = await state();
check('MUDSTORM dumps +6 dirt and rains, chaos tally up',
  s.stormActive === true && s.mudstorms === 1 && s.dirtTotal >= 61 && s.topChaos.name === 'Chaos1',
  `storm=${s.stormActive} dirt=${s.dirtTotal} storms=${s.mudstorms}`);
await comment('Chaos2', 'MUDSTORM'); // active / 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second MUDSTORM inside cooldown is a no-op', s.mudstorms === 1, `storms=${s.mudstorms}`);
await comment('L1', 'SCRUB');
await comment('L2', 'SCRUB');
await comment('L2', 'SCRUB'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SCRUB x2 distinct (duplicate ignored): storm still raging at 2/3',
  s.scrub === 2 && s.scrubWins === 0 && s.stormActive === true,
  `scrub=${s.scrub} storm=${s.stormActive}`);
const dirtBeforeScrub = s.dirtTotal;
await comment('L3', 'SCRUB');
await page.waitForTimeout(400);
s = await state();
check('3rd SCRUB clears the storm and scrubs 6 dirt, scrubbers +5 XP',
  s.scrubWins === 1 && s.scrub === 0 && s.stormActive === false &&
  s.dirtTotal <= dirtBeforeScrub - 4 && s.crew.L1.xp === 5,
  `wins=${s.scrubWins} dirt=${s.dirtTotal} before=${dirtBeforeScrub}`);

// ---- 6) RALLY x3 comeback when the car gets filthy ----
await reset();
s = await gift('Zoe', 199); // bucket: dirt 67, clean 33 — not filthy enough yet
await page.waitForTimeout(1100); // dirt-per-second cap window expires
await emit([{ type: 'follow', name: 'Omar' }]); // golden mud +8: dirt 75, clean 25
await page.waitForTimeout(700);
s = await state();
check('clean dropped to <=30: RALLY window open at 0/3',
  s.cleanPct <= 30 && s.rally === 0 && s.rallySaves === 0,
  `clean=${s.cleanPct} rally=${s.rally} dirt=${s.dirtTotal}`);
await page.screenshot({ path: path.join(OUT, '028-rally.png') });
await comment('W1', 'RALLY');
await comment('W2', 'RALLY');
await comment('W2', 'RALLY'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('RALLY x2 distinct: still open at 2/3, no save yet',
  s.rally === 2 && s.rallySaves === 0, `rally=${s.rally}`);
const dirtBeforeRally = s.dirtTotal;
await comment('W3', 'RALLY');
await page.waitForTimeout(500);
s = await state();
check('3rd RALLY saves it: 15 dirt off, pressure x2, rally crew +10 XP, no reopen',
  s.rallySaves === 1 && s.rally === null && s.dirtTotal <= dirtBeforeRally - 13 &&
  s.pressure >= 2 && s.crew.W1.xp === 10,
  `saves=${s.rallySaves} dirt=${s.dirtTotal} before=${dirtBeforeRally} pressure=${s.pressure}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['mud!', 'SOAP', 'RINSE', 'BLAST', 'blast please', 'MUDSTORM', 'SCRUB', 'WAX', 'RALLY', 'soap'];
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
  s.totalGifts === 3 && s.tank <= 100 && s.dirtTotal <= 100 && s.waxPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.scrub <= 3,
  `gifts=${s.totalGifts} tank=${s.tank} dirt=${s.dirtTotal} crew=${Object.keys(s.crew).length} mode=${s.mode} bursts=${s.bursts}`);
await page.screenshot({ path: path.join(OUT, '028-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '028-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-028: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
