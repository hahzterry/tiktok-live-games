// Depth proof for 011-robot-cleaner: node tests/depth-011.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BATTERY drain + DOCK x3 vote + charge + TURBO, AIM zone
// steer + cooldown, GOLDEN spot + STAIN tool-match multipliers, TUG titles/
// share, chain x5 -> SHINE RUSH), normal crumbs/gift alternation unchanged,
// 0 pageerrors, screenshots tests/screenshots/depth/011-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/011-robot-cleaner/?sim=1`;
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
async function until(fn, label, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state();
    if (fn(s)) return s;
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state()));
}
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
const gift = (name, coins) => emit([{ type: 'gift', name, coins }]);

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: battery~100, dock idle, no aim/rush, 1 golden carved in',
  s.battery > 85 && s.battery <= 100 && s.dockState === 'idle' && s.dockVotes === 0 &&
  s.aimZone === null && s.shineRush === false && s.chain === 0 && s.goldenSpots === 1 &&
  s.stains === 0 && s.phase === 'cleaning' && s.dirt > 900,
  `battery=${s.battery} golden=${s.goldenSpots} dirt=${s.dirt}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#rc-top'), wrap: r('#rc-wrap') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene below it in first screen',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.wrap.top >= rects.top.bottom - 2 && rects.wrap.top < 760,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '011-idle.png') });

// ---- 2) AIM steer + cooldown, normal crumbs unchanged ----
await comment('Ana', 'AIM LEFT');
await page.waitForTimeout(300);
s = await state();
check('AIM LEFT steers Robo, no crumbs dropped for the command',
  s.aimZone === 'left' && s.aimBy === 'Ana' && s.aims === 1 && s.crumbs === 0 &&
  s.aimTargetX !== null && s.aimTargetX < 397,
  `aim=${s.aimZone} targetX=${s.aimTargetX} crumbs=${s.crumbs}`);
await comment('Ana', 'AIM RIGHT');
await page.waitForTimeout(250);
s = await state();
check('AIM per-viewer cooldown blocks instant re-steer',
  s.aimZone === 'left' && s.aims === 1, `aim=${s.aimZone} aims=${s.aims}`);
await comment('Ben', 'hello floor!');
await page.waitForTimeout(300);
s = await state();
check('normal comment still drops named crumbs',
  s.crumbs === 1 && s.viewersJoined >= 2, `crumbs=${s.crumbs}`);
await comment('Cid', 'AIM');
await page.waitForTimeout(250);
s = await state();
check('bare AIM gives hint, drops no crumbs, keeps zone',
  s.crumbs === 1 && s.aimZone === 'left', `crumbs=${s.crumbs} aim=${s.aimZone}`);

// ---- 3) STAIN tool-match + TUG titles + gift alternation unchanged ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
await gift('Mia', 10);            // small #1 = mini robot
s = await until(x => x.miniRobots === 1, 'mini robot');
await gift('Sue', 10);            // small #2 = mud -> grape STAIN
s = await until(x => x.stains === 1, 'stain spawn');
check('small alternation intact: mini then STAIN, Dirt Baron = Sue, tug dirt side up',
  s.smallGiftCount === 2 && s.stains === 1 && s.dirtBaron === 'Sue' &&
  s.tugAdded >= 40 && s.tugCleanShare < 0.5,
  `stains=${s.stains} baron=${s.dirtBaron} tugAdded=${s.tugAdded} cleanShare=${s.tugCleanShare}`);
check('tool-match multipliers: stain vacuum 0.25 / mop 3, golden vacuum 2.5',
  s.stainVacuumMult === 0.25 && s.stainMopMult === 3 && s.goldenVacuumMult === 2.5,
  `vac=${s.stainVacuumMult} mop=${s.stainMopMult} gold=${s.goldenVacuumMult}`);
await gift('Mo', 199);            // medium #1 = mop crew (stain killer)
s = await until(x => x.mopCrew === true, 'mop crew');
check('medium cycle intact: mop crew in, golden still on floor',
  s.medGiftCount === 1 && s.mopCrew === true && s.goldenSpots === 1,
  `med=${s.medGiftCount} golden=${s.goldenSpots}`);
const stripDom = await page.evaluate(() => ({
  battery: document.getElementById('d-battery').textContent,
  aim: document.getElementById('d-aim').textContent,
  gold: document.getElementById('d-gold').textContent,
  tug: document.getElementById('d-tug').textContent,
  combo: document.getElementById('d-combo').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows battery/aim/gold+stain/tug/chain/commands',
  /⚡ \d+%|TURBO|CHARGING|DOCKING/.test(stripDom.battery) && /AIM/.test(stripDom.aim) &&
  /GOLD/.test(stripDom.gold) && /stain/.test(stripDom.gold) && /vs/.test(stripDom.tug) &&
  /chain|SHINE/.test(stripDom.combo) && /AIM LEFT/.test(stripDom.cmds) && /DOCK/.test(stripDom.cmds),
  JSON.stringify(stripDom));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '011-feature.png') });

// ---- 4) BATTERY drain + DOCK vote timing + charge + TURBO ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
await comment('Dee', 'DOCK');
await page.waitForTimeout(250);
s = await state();
check('early DOCK (battery high) opens no vote', s.dockVotes === 0 && s.dockState === 'idle',
  `battery=${s.battery} votes=${s.dockVotes}`);
s = await until(x => x.lowBattery === true, 'battery drains to low', 45000);
check('battery drains while cleaning to low threshold', s.battery <= 35 && s.dockState === 'idle',
  `battery=${s.battery}`);
await comment('Dee', 'DOCK');
await comment('Eli', 'DOCK');
await page.waitForTimeout(300);
s = await state();
check('2 distinct DOCK votes tally, Robo still cleaning',
  s.dockVotes === 2 && s.dockState === 'idle', `votes=${s.dockVotes} state=${s.dockState}`);
await comment('Dee', 'DOCK');
await page.waitForTimeout(250);
s = await state();
check('repeat DOCK from same viewer does not double-count', s.dockVotes === 2,
  `votes=${s.dockVotes}`);
await comment('Fay', 'DOCK');
s = await until(x => x.dockState !== 'idle', 'dock run starts', 5000);
check('3rd DOCK vote sends Robo to dock', s.dockState === 'toDock' || s.dockState === 'charging',
  `state=${s.dockState} battery=${s.battery}`);
await page.waitForTimeout(1600);
await page.screenshot({ path: path.join(OUT, '011-dock.png') });
s = await until(x => x.turbo === true, 'charge completes -> turbo', 30000);
check('chat dock charges to full + TURBO, votes reset, no forced dock',
  s.turbo === true && s.battery > 85 && s.docks === 1 && s.forcedDocks === 0 && s.dockVotes === 0,
  `battery=${s.battery} docks=${s.docks} forced=${s.forcedDocks}`);

// ---- 5) chain x5 -> SHINE RUSH (small floor, scrubber+mop finish spots fast) ----
await page.goto(`http://127.0.0.1:${port}/games/011-robot-cleaner/?sim=1&dirt=140`,
  { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(900);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
s = await state();
check('small floor: no golden carved under 200 dirt', s.goldenSpots === 0 && s.dirt <= 140,
  `golden=${s.goldenSpots} dirt=${s.dirt}`);
await gift('Gia', 999);           // scrubber
await gift('Hal', 199);           // mop crew
await emit([{ type: 'like', name: 'Gia', count: 80 }]);
s = await until(x => x.rushCount >= 1, 'shine rush triggers', 35000);
check('spot-finish chain x5 triggers SHINE RUSH',
  s.rushCount >= 1 && s.bestChain >= 5, `rush=${s.rushCount} bestChain=${s.bestChain} phase=${s.phase}`);

// ---- 6) flood ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(900);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['AIM LEFT', 'hello!', 'AIM RIGHT', 'DOCK', 'AIM CENTER', 'clean it!', 'AIM', 'dock', 'aim left!', '🍪'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'gift', name: 'Fan8', coins: 10 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2800);
s = await state();
check('flood survived, caps hold, phase/battery sane',
  (s.phase === 'cleaning' || s.phase === 'won') && s.spots <= 45 && s.miniRobots <= 6 &&
  s.battery >= 0 && s.battery <= 100 && s.totalGifts === 4 && s.aims >= 1,
  `phase=${s.phase} spots=${s.spots} minis=${s.miniRobots} battery=${s.battery} gifts=${s.totalGifts} aims=${s.aims} dirt=${s.dirt}`);
await page.screenshot({ path: path.join(OUT, '011-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '011-phone.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-011: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
