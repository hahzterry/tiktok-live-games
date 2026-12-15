// Depth proof for 024-cliff-hauler: node tests/depth-024.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HONK horn 60+ scares goats / 100 backfires, SEND/SAFE
// pace vote, FOG chaos vs LIGHTS x3, WINCH x3 fall rescue, supply crate
// per 5 rails, Road Crew XP ranks), normal comments unchanged, 0
// pageerrors, screenshots tests/screenshots/depth/024-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/024-cliff-hauler/?sim=1`;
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

// ---- 1) idle defaults + one compact strip ----
let s = await state();
check('idle defaults: horn 0, no votes/mode, no crate/winch/crew, cargo 0',
  s.horn === 0 && s.honks === 0 && s.sendVotes === 0 && s.safeVotes === 0 && s.mode === null &&
  s.cratePending === 0 && s.winch === null && s.topCrew === null && s.cargo === 0 && s.fogCommands === 0,
  `horn=${s.horn} mode=${s.mode} cargo=${s.cargo}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#ch-scene'), header: r('#ch-header') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene (header not grown)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '024-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'careful, that trailer is so long!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: +1 XP, +3 horn, no mode change',
  s.crew.Ava.xp === 1 && s.horn === 3 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} horn=${s.horn}`);
await comment('Ben', 'HONK');   // horn under 60
await comment('Cleo', 'LIGHTS'); // fog is thin
await comment('Dan', 'WINCH');  // not fallen
await comment('Eve', 'CRATE');  // no crate pending
await page.waitForTimeout(400);
s = await state();
check('HONK/LIGHTS/WINCH/CRATE with nothing active: no-op, no XP, horn untouched',
  s.honks === 0 && s.lightsWins === 0 && s.winchSaves === 0 && s.cratesClaimed === 0 &&
  s.horn === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `honks=${s.honks} horn=${s.horn}`);
await comment('Finn', 'honk please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"honk please" is not a command: normal comment, horn 6',
  s.horn === 6 && s.crew.Finn.xp === 1, `horn=${s.horn}`);

// ---- 3) SEND/SAFE pace vote (switchable, tie = normal) ----
await reset();
await comment('Ava', 'SEND');
await comment('Ben', 'SEND IT');
await comment('Cleo', 'safe'); // case-insensitive
await page.waitForTimeout(1400); // SEND pace earns cargo per metre
s = await state();
check('SEND leading 2-1: mode=send, cargo accrues, voters +2 XP',
  s.mode === 'send' && s.sendVotes === 2 && s.safeVotes === 1 && s.cargo >= 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.sendVotes}-${s.safeVotes} cargo=${s.cargo} speed=${s.speed}`);
await comment('Ben', 'SAFE'); // switch sides
await page.waitForTimeout(400);
s = await state();
check('switching flips it 1-2: mode=safe, no double XP for the switch',
  s.mode === 'safe' && s.sendVotes === 1 && s.safeVotes === 2 && s.crew.Ben.xp === 2,
  `mode=${s.mode} votes=${s.sendVotes}-${s.safeVotes}`);

// ---- 4) horn vs goat: charge to 60+, HONK scares it; 100 backfires; crate ----
await reset();
s = await gift('Zoe', 199); // medium: goat, +4 horn, chaos tally
check('medium gift: goat on road, +4 horn, Zoe is chaos leader',
  s.goatsActive === 1 && s.horn === 4 && s.topChaos && s.topChaos.name === 'Zoe',
  `goats=${s.goatsActive} horn=${s.horn} chaos=${JSON.stringify(s.topChaos)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // +8 horn each, rails 1-3
await emit([{ type: 'follow', name: 'Omar' }]); // +8 horn, rail 4
await page.waitForTimeout(400);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // batch: +25 horn
await page.waitForTimeout(1400);
s = await state();
check('horn charged to 61 (goat 4 + rails 24 + follow 8 + likes 25), goat still ahead',
  s.horn === 61 && s.goatsActive === 1 && s.totalRails === 4 && s.crew.Omar.xp === 5,
  `horn=${s.horn} goats=${s.goatsActive} rails=${s.totalRails}`);
const stripDom = await page.evaluate(() => ({
  horn: document.getElementById('d-horn').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('ch-cta').textContent,
}));
check('strip DOM shows HONK READY/vote/crate progress/rank, CTA teaches commands',
  /HONK 61!/.test(stripDom.horn) && /SEND 0/.test(stripDom.vote) &&
  /crate 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /HONK/.test(stripDom.cta) && /WINCH/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '024-feature.png') });
await comment('Uma', 'HONK');
await page.waitForTimeout(400);
s = await state();
check('HONK at 61: goat scattered, horn spent, +5 cargo, Uma promoted Railhand (10 XP)',
  s.honks === 1 && s.goatsActive === 0 && s.goatsScared === 1 && s.horn === 0 &&
  s.cargo >= 5 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `honks=${s.honks} scared=${s.goatsScared} cargo=${s.cargo} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: likes 25+25, large gift 18 (5th rail drops the crate), likes 25, comments 3x3
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
s = await gift('Ethan', 999); // +18 horn = 68, convoy rails -> crate at 5th rail
check('large gift: horn 68, Ethan Convoy-track XP 20, supply crate dropped at 5th rail',
  s.horn === 68 && s.crew.Ethan.xp === 20 && s.cratePending === 1,
  `horn=${s.horn} crate=${s.cratePending} rails=${s.totalRails}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // horn 93
await comment('P1', 'pump it'); await comment('P2', 'pump it'); await comment('P3', 'pump it'); // +9 -> 102
await page.waitForTimeout(500);
s = await state();
check('horn hitting 100 unspent: BACKFIRE, horn 0, crate still waiting',
  s.backfires === 1 && s.horn === 0 && s.cratePending === 1,
  `backfires=${s.backfires} horn=${s.horn}`);
await comment('Uma', 'CRATE');
await page.waitForTimeout(400);
s = await state();
check('CRATE claims supplies: +25 cargo, +30 horn, Uma Goat Whisperer (25 XP)',
  s.cratesClaimed === 1 && s.cratePending === 0 && s.horn === 30 &&
  s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2 && s.cargo >= 30,
  `claimed=${s.cratesClaimed} horn=${s.horn} cargo=${s.cargo} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'CRATE'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second CRATE is a no-op', s.cratesClaimed === 1 && !s.crew.Vic, `claimed=${s.cratesClaimed}`);

// ---- 5) FOG chaos vs LIGHTS x3 ----
await reset();
await comment('Chaos1', 'FOG');
await page.waitForTimeout(250);
s = await state();
check('FOG thickens fog past 0.5, chaos tally up',
  s.fogLevel > 0.5 && s.fogCommands === 1 && s.topChaos.name === 'Chaos1',
  `fog=${s.fogLevel} fogCmds=${s.fogCommands}`);
await comment('Chaos2', 'FOG'); // 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second FOG inside cooldown is a no-op', s.fogCommands === 1, `fogCmds=${s.fogCommands}`);
await comment('L1', 'LIGHTS');
await comment('L2', 'LIGHTS');
await comment('L2', 'LIGHTS'); // duplicate viewer
await page.waitForTimeout(250);
s = await state();
check('LIGHTS x2 distinct (duplicate ignored): fog still thick at 2/3',
  s.lights === 2 && s.lightsWins === 0 && s.fogLevel > 0.45,
  `lights=${s.lights} fog=${s.fogLevel}`);
await comment('L3', 'LIGHTS');
await page.waitForTimeout(300);
s = await state();
check('3rd LIGHTS burns fog to baseline, lighters +5 XP',
  s.lightsWins === 1 && s.lights === 0 && s.fogLevel <= 0.26 && s.crew.L1.xp === 5,
  `wins=${s.lightsWins} fog=${s.fogLevel}`);

// ---- 6) WINCH x3 comeback after a real fall ----
await reset();
await comment('Ava', 'SAFE'); // steady leg so the fall lands well past 0
await page.waitForFunction(() => window.__tiklive.state().distance >= 70, null, { timeout: 30000 });
// trailer-swing fall: 3 rapid horn backfires (34 comments each) whip the
// trailer past 1.25 — rails cannot save a swinging trailer
const pumps = [];
for (let i = 0; i < 102; i++) pumps.push({ type: 'comment', name: 'Pump' + i, text: 'pump the horn ' + i });
await emit(pumps); // one flood: 3 backfires land before the trailer can settle
await page.waitForFunction(() => window.__tiklive.state().status === 'fallen', null, { timeout: 15000 });
s = await state();
const fallDist = s.distance;
check('trailer swung off (3 backfires), WINCH window open at 0/3, votes reset',
  s.status === 'fallen' && s.falls === 1 && s.backfires === 3 && s.winch === 0 && s.mode === null && fallDist >= 70,
  `falls=${s.falls} backfires=${s.backfires} winch=${s.winch} at=${fallDist}m`);
await page.screenshot({ path: path.join(OUT, '024-fall.png') });
await comment('W1', 'WINCH');
await comment('W2', 'WINCH');
await comment('W2', 'WINCH'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('WINCH x2 distinct: still fallen at 2/3 (window extended)',
  s.status === 'fallen' && s.winch === 2, `status=${s.status} winch=${s.winch}`);
await comment('W3', 'WINCH');
await page.waitForTimeout(500);
s = await state();
check('3rd WINCH hauls it back near the fall point (not checkpoint 0), +rail, +20 cargo',
  s.status === 'driving' && s.winchSaves === 1 && s.winch === null &&
  s.distance >= fallDist - 75 && s.distance > 0 && s.distance < fallDist && s.railsAhead >= 1 && s.cargo >= 10 &&
  s.crew.W1.xp === 10,
  `status=${s.status} dist=${s.distance} fallAt=${fallDist} cargo=${s.cargo} rails=${s.railsAhead}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['careful!', 'SEND', 'SAFE', 'HONK', 'honk please', 'FOG', 'LIGHTS', 'CRATE', 'go truck', 'send'];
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
await page.waitForTimeout(2200);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.horn <= 100 && s.fogLevel <= 0.85 &&
  Object.keys(s.crew).length >= 10 && s.railsAhead <= 6,
  `gifts=${s.totalGifts} horn=${s.horn} fog=${s.fogLevel} crew=${Object.keys(s.crew).length} mode=${s.mode} backfires=${s.backfires}`);
await page.screenshot({ path: path.join(OUT, '024-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '024-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-024: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
