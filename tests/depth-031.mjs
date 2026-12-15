// Depth proof for 031-stadium-chant: node tests/depth-031.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (WAVE charge 60+ Mexican wave / 100 crowd sits, DRUMS/SWAY
// tempo vote, BOO chaos vs SING x3, STAND UP x3 comeback, Golden SCARF per
// 5 gifts, Terrace XP ranks), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/031-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/031-stadium-chant/?sim=1`;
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
const seatBoth = async () => { await comment('Ava', 'RED'); await comment('Liam', 'BLUE'); await page.waitForTimeout(300); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1334px) ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no boo/standup/scarf/crew, lobby',
  s.charge === 0 && s.waves === 0 && s.drumsVotes === 0 && s.swayVotes === 0 && s.mode === null &&
  s.scarfPending === 0 && s.standUp === null && s.topCrew === null && s.phase === 'lobby' && s.boos === 0,
  `charge=${s.charge} mode=${s.mode} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#sc-canvas-wrap'), header: r('#sc-header') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene >=1334px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 &&
  rects.scene.height >= 1334,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '031-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'ole ole');
await page.waitForTimeout(400);
s = await state();
check('normal comment: auto-seated RED, +1 XP, +3 charge, no mode change',
  s.fansA === 1 && s.crew.Ava.xp === 1 && s.charge === 3 && s.mode === null,
  `fansA=${s.fansA} xp=${s.crew.Ava && s.crew.Ava.xp} charge=${s.charge}`);
await comment('Ben', 'WAVE');     // charge under 60
await comment('Cleo', 'BOO');     // lobby
await comment('Dan', 'SING');     // no booing
await comment('Eve', 'STAND UP'); // no comeback open
await comment('Finn', 'SCARF');   // no scarf pending
await page.waitForTimeout(400);
s = await state();
check('WAVE/BOO/SING/STAND UP/SCARF with nothing active: no-op, no XP, charge untouched',
  s.waves === 0 && s.singWins === 0 && s.standUpSaves === 0 && s.scarfClaimed === 0 &&
  s.charge === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `waves=${s.waves} charge=${s.charge}`);
await comment('Gus', 'wave please'); // exact-word only: normal comment, seats BLUE, duel starts
await page.waitForTimeout(400);
s = await state();
check('"wave please" is not a command: normal comment, charge 6, duel live 1v1',
  s.charge === 6 && s.crew.Gus.xp === 1 && s.phase === 'duel' && s.fansB === 1,
  `charge=${s.charge} phase=${s.phase} fans=${s.fansA}-${s.fansB}`);

// ---- 3) DRUMS/SWAY tempo vote (switchable, tie = neutral) ----
await reset();
await comment('Ava', 'RED');
await comment('Ben', 'BLUE');
await comment('Ava', 'DRUMS');
await comment('Ben', 'sway'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('DRUMS/SWAY tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.drumsVotes === 1 && s.swayVotes === 1 && s.crew.Ava.xp === 3,
  `mode=${s.mode} votes=${s.drumsVotes}-${s.swayVotes}`);
await comment('Cleo', 'DRUMS');
await emit([{ type: 'like', name: 'Ava', count: 100 }]);
await page.waitForTimeout(1000); // like batch lands
s = await state();
check('DRUMS leading 2-1: like cap 30/s (RED energy 30), charge 16',
  s.mode === 'drums' && s.drumsVotes === 2 && s.energy.A === 30 && s.charge === 16,
  `mode=${s.mode} energyA=${s.energy.A} charge=${s.charge}`);
await comment('Cleo', 'SWAY'); // switch sides
await emit([{ type: 'gift', name: 'Ben', coins: 10 }]); // small gift, sway-boosted
await page.waitForTimeout(700);
s = await state();
check('switching flips it 1-2: SWAY gift +50% (BLUE 8), charge 24, no double XP',
  s.mode === 'sway' && s.drumsVotes === 1 && s.swayVotes === 2 &&
  s.energy.B === 8 && s.charge === 24 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.drumsVotes}-${s.swayVotes} energyB=${s.energy.B} charge=${s.charge}`);
await comment('Ben', 'SWAY'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.swayVotes === 2 && s.crew.Ben.xp === 8,
  `votes=${s.drumsVotes}-${s.swayVotes} ben=${JSON.stringify(s.crew.Ben)}`);

// ---- 4) wave charge: gifts + likes to 66, WAVE; 100 fizzles; scarf at 5th gift ----
await reset();
await seatBoth(); // charge 6, duel live
await emit([
  { type: 'gift', name: 'Ava', coins: 10 },
  { type: 'gift', name: 'Liam', coins: 10 },
  { type: 'gift', name: 'Ava', coins: 10 },
  { type: 'gift', name: 'Liam', coins: 10 },
  { type: 'gift', name: 'Liam', coins: 10 },
]);
await page.waitForTimeout(1900); // gift queue drains
await emit([{ type: 'like', name: 'Ava', count: 200 }]);
await page.waitForTimeout(1000);
s = await state();
check('5 small gifts + likes: charge 66, RED 30 BLUE 15, GOLDEN SCARF dropped',
  s.charge === 66 && s.energy.A === 30 && s.energy.B === 15 &&
  s.scarfPending === 1 && s.totalGifts === 5,
  `charge=${s.charge} energy=${s.energy.A}-${s.energy.B} scarf=${s.scarfPending}`);
const stripDom = await page.evaluate(() => ({
  wave: document.getElementById('d-wave').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('sc-cta').textContent,
}));
check('strip DOM shows WAVE 66!/vote/scarf/rank, CTA teaches commands',
  /WAVE 66!/.test(stripDom.wave) && /DRUMS 0/.test(stripDom.vote) &&
  /SCARF/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /(WAVE|SCARF|DRUMS)/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '031-feature.png') });
await comment('Uma', 'WAVE');
await page.waitForTimeout(400);
s = await state();
check('WAVE at 66: Mexican wave +12 RED (42), charge spent, Uma Season Ticket (10 XP)',
  s.waves === 1 && s.charge === 0 && s.energy.A === 42 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `waves=${s.waves} energy=${s.energy.A}-${s.energy.B} uma=${JSON.stringify(s.crew.Uma)}`);
const flood34 = [];
for (let i = 0; i < 34; i++) flood34.push({ type: 'comment', name: 'P' + i, text: 'ole' });
await emit(flood34); // 33 comments = 99 charge, 34th hits 100 unspent
await page.waitForTimeout(600);
s = await state();
check('charge hitting 100 unspent: WAVE FIZZLES, crowd sits (-5 both), scarf still waiting',
  s.bursts === 1 && s.charge === 0 && s.energy.A === 37 && s.energy.B === 10 && s.scarfPending === 1,
  `bursts=${s.bursts} energy=${s.energy.A}-${s.energy.B}`);
await comment('Vic', 'SCARF');
await page.waitForTimeout(400);
s = await state();
check('SCARF claims golden scarf: +10 to Vic side (sum 57), charge +15, Vic 15 XP',
  s.scarfClaimed === 1 && s.scarfPending === 0 && s.charge === 15 &&
  s.energy.A + s.energy.B === 57 && s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.scarfClaimed} energy=${s.energy.A}-${s.energy.B} charge=${s.charge}`);
await comment('Wes', 'SCARF'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second SCARF is a no-op', s.scarfClaimed === 1 && !s.crew.Wes, `claimed=${s.scarfClaimed}`);

// ---- 5) BOO chaos vs SING x3 ----
await reset();
await seatBoth();
await emit([{ type: 'like', name: 'Ava', count: 40 }]);
await page.waitForTimeout(1000);
await emit([{ type: 'like', name: 'Liam', count: 10 }]);
await page.waitForTimeout(1000);
s = await state();
check('setup: RED leads 20-10', s.energy.A === 20 && s.energy.B === 10,
  `energy=${s.energy.A}-${s.energy.B}`);
await comment('Chaos1', 'BOO');
await page.waitForTimeout(300);
s = await state();
check('BOO targets leading RED: -4 (16) and draining, chaos tally up',
  s.booActive === true && s.booTarget === 'A' && s.boos === 1 &&
  s.energy.A === 16 && s.topChaos.name === 'Chaos1',
  `boo=${s.booActive} target=${s.booTarget} energyA=${s.energy.A}`);
await comment('Chaos2', 'BOO'); // active / 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second BOO inside cooldown is a no-op', s.boos === 1, `boos=${s.boos}`);
await comment('L1', 'SING');
await comment('L2', 'SING');
await comment('L2', 'SING'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SING x2 distinct (duplicate ignored): booing still going at 2/3',
  s.boo === 2 && s.singWins === 0 && s.booActive === true,
  `sing=${s.boo} active=${s.booActive}`);
await page.screenshot({ path: path.join(OUT, '031-boo.png') });
const energyBeforeSing = await page.evaluate(() => { // capture + SING atomically: boo drains 1/s
  const e = window.__tiklive.state().energy.A;
  window.TikLive.emit({ type: 'comment', viewer: { name: 'L3', photoUrl: '' }, text: 'SING' });
  return e;
});
await page.waitForTimeout(400);
s = await state();
check('3rd SING drowns the boos: +4 back to RED, singers +5 XP',
  s.singWins === 1 && s.booActive === false && s.energy.A >= energyBeforeSing + 2 && s.energy.A <= energyBeforeSing + 4 &&
  s.crew.L1.xp === 5,
  `wins=${s.singWins} energyA=${s.energy.A} before=${energyBeforeSing}`);

// ---- 6) STAND UP x3 comeback when trailing by 30+ ----
await reset();
await comment('Ava', 'RED');
await comment('Liam', 'BLUE');
await comment('Maya', 'RED');
await comment('Noah', 'RED');
await emit([{ type: 'like', name: 'Ava', count: 100 }]);
await page.waitForTimeout(2100); // batch + like-cap window expires
await emit([{ type: 'like', name: 'Ava', count: 100 }]);
await page.waitForTimeout(2200); // batch lands + depth tick opens the window (CPU-throttled headless)
s = await state();
check('BLUE trails 40-0: STAND UP window open for BLUE at 0/3',
  s.energy.A === 40 && s.energy.B === 0 && s.standUp === 0 && s.standUpSide === 'B' && s.standUpSaves === 0,
  `energy=${s.energy.A}-${s.energy.B} standUp=${s.standUp} side=${s.standUpSide}`);
await page.screenshot({ path: path.join(OUT, '031-standup.png') });
await comment('Ava', 'STAND UP'); // wrong stand
await comment('Yan', 'STAND UP'); // not seated (distinct viewer: engine dedupes same viewer+text 1200ms)
await comment('Liam', 'STAND UP');
await page.waitForTimeout(300);
s = await state();
check('STAND UP only counts seated BLUE fans: 1/3, no save yet',
  s.standUp === 1 && s.standUpSaves === 0, `standUp=${s.standUp} phase=${s.phase} fans=${s.fansA}-${s.fansB} zoe=${JSON.stringify(s.crew.Zoe)} ethan=${JSON.stringify(s.crew.Ethan)}`);
await comment('Zoe', 'BLUE');
await comment('Ethan', 'BLUE');
await comment('Zoe', 'STAND UP');
await comment('Liam', 'STAND UP'); // duplicate
await page.waitForTimeout(800);
s = await state();
check('STAND UP x2 distinct BLUE: still open at 2/3', s.standUp === 2 && s.standUpSaves === 0,
  `standUp=${s.standUp} phase=${s.phase} fans=${s.fansA}-${s.fansB} zoe=${JSON.stringify(s.crew.Zoe)} ethan=${JSON.stringify(s.crew.Ethan)}`);
await comment('Ethan', 'STAND UP');
await page.waitForTimeout(900);
s = await state();
check('3rd STAND UP: BLUE rises +15, window closed, crew +10 XP (Liam Season Ticket)',
  s.standUpSaves === 1 && s.standUp === null && s.energy.B === 15 &&
  s.crew.Liam.xp === 11 && s.crew.Liam.rank === 1 && s.crew.Zoe.xp === 11,
  `saves=${s.standUpSaves} energy=${s.energy.A}-${s.energy.B} liam=${JSON.stringify(s.crew.Liam)}`);

// ---- 7) flood ----
await reset();
await seatBoth();
const flood = [];
const texts = ['ole', 'DRUMS', 'SWAY', 'WAVE', 'wave please', 'BOO', 'SING', 'SCARF', 'STAND UP', 'drums'];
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
await page.waitForTimeout(2600);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.charge <= 100 && s.energy.A <= 100 && s.energy.B <= 100 &&
  s.scarfPending <= 3 && Object.keys(s.crew).length >= 10 && s.boo <= 3,
  `gifts=${s.totalGifts} charge=${s.charge} energy=${s.energy.A}-${s.energy.B} crew=${Object.keys(s.crew).length} mode=${s.mode} bursts=${s.bursts}`);
await page.screenshot({ path: path.join(OUT, '031-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '031-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-031: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
