// Depth proof for 027-christmas-snow-rush: node tests/depth-027.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (kettle BREW 60+ clears snow / 100 boils over, TURBO/COZY
// pace vote, BLIZZARD chaos vs SHOVEL x3, THAW x3 comeback after a hazard,
// milestone present per 4 gifts, Snow Crew XP ranks), normal comments
// unchanged, 0 pageerrors, screenshots tests/screenshots/depth/027-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/027-christmas-snow-rush/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1044px) ----
let s = await state();
check('idle defaults: kettle 0, no votes/mode, no blizzard/thaw/present/crew',
  s.kettle === 0 && s.brews === 0 && s.turboVotes === 0 && s.cozyVotes === 0 && s.mode === null &&
  s.blizzard === false && s.thaw === null && s.behind === false &&
  s.presentPending === 0 && s.topCrew === null && s.blizzardCommands === 0,
  `kettle=${s.kettle} mode=${s.mode}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#sr-street'), village: r('#sr-village') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene >=1000px (baseline 1044)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1000,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '027-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'vacuum all the snow, town!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: +1 XP, +3 kettle, no mode change',
  s.crew.Ava.xp === 1 && s.kettle === 3 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} kettle=${s.kettle}`);
await comment('Ben', 'BREW');    // kettle under 60
await comment('Cleo', 'SHOVEL'); // no blizzard
await comment('Dan', 'THAW');    // not behind
await comment('Eve', 'PRESENT'); // no present pending
await page.waitForTimeout(400);
s = await state();
check('BREW/SHOVEL/THAW/PRESENT with nothing active: no-op, no XP, kettle untouched',
  s.brews === 0 && s.shovelWins === 0 && s.thawSaves === 0 && s.presentsClaimed === 0 &&
  s.kettle === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `brews=${s.brews} kettle=${s.kettle}`);
await comment('Finn', 'brew please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"brew please" is not a command: normal comment, kettle 6',
  s.kettle === 6 && s.crew.Finn.xp === 1, `kettle=${s.kettle}`);

// ---- 3) TURBO/COZY pace vote (switchable, tie = normal) ----
await reset();
await comment('Ava', 'TURBO');
await comment('Ben', 'turbo'); // case-insensitive
await comment('Cleo', 'COZY');
await page.waitForTimeout(400);
s = await state();
check('TURBO leading 2-1: mode=turbo, clear rate x1.4 (3.5), voters +2 XP',
  s.mode === 'turbo' && s.turboVotes === 2 && s.cozyVotes === 1 &&
  s.clearRate >= 3.4 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.turboVotes}-${s.cozyVotes} rate=${s.clearRate}`);
await comment('Ben', 'COZY'); // switch sides
await page.waitForTimeout(400);
s = await state();
check('switching flips it 1-2: mode=cozy, rate x0.85, no double XP for the switch',
  s.mode === 'cozy' && s.turboVotes === 1 && s.cozyVotes === 2 &&
  s.clearRate <= 2.2 && s.crew.Ben.xp === 2,
  `mode=${s.mode} votes=${s.turboVotes}-${s.cozyVotes} rate=${s.clearRate}`);
await comment('Dan', 'TURBO'); // 2-2 tie
await page.waitForTimeout(400);
s = await state();
check('tie 2-2: mode=null (normal pace), rate back to 2.5',
  s.mode === null && s.turboVotes === 2 && s.cozyVotes === 2 && s.clearRate === 2.5,
  `mode=${s.mode} rate=${s.clearRate}`);

// ---- 4) kettle to 60, BREW, boil-over, milestone present ----
await reset();
s = await gift('Ethan', 999); // large: sleigh, +18 kettle, +20 XP
check('large gift: sleigh sent, kettle 18, Ethan top crew (20 XP)',
  s.sleighsSent === 1 && s.kettle === 18 && s.topCrew && s.topCrew.name === 'Ethan' && s.topCrew.xp === 20,
  `sleighs=${s.sleighsSent} kettle=${s.kettle} crew=${JSON.stringify(s.topCrew)}`);
await emit([{ type: 'follow', name: 'Omar' }]); // +8 kettle, +25 cocoa
await page.waitForTimeout(400);
await emit([{ type: 'like', name: 'Maya', count: 250 }]); // batch: +25 kettle
await page.waitForTimeout(1300);
await comment('P1', 'stoke it'); await comment('P2', 'stoke it'); await comment('P3', 'stoke it'); // +9
await page.waitForTimeout(400);
s = await state();
check('kettle charged to 60 (sleigh 18 + follow 8 + likes 25 + comments 9), Omar +5 XP',
  s.kettle === 60 && s.crew.Omar.xp === 5 && s.presentPending === 0,
  `kettle=${s.kettle} snow=${s.snowCleared}/${s.snowTarget}`);
const stripDom = await page.evaluate(() => ({
  kettle: document.getElementById('d-kettle').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('sr-cta').textContent,
}));
check('strip DOM shows BREW READY/vote/present progress/rank, CTA teaches commands',
  /BREW 60!/.test(stripDom.kettle) && /TURBO 0/.test(stripDom.vote) &&
  /present 1\/4/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /BREW/.test(stripDom.cta) && /THAW/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '027-feature.png') });
const snowBeforeBrew = s.snowCleared;
const partsBeforeBrew = s.partsCleared;
await comment('Uma', 'BREW');
await page.waitForTimeout(400);
s = await state();
check('BREW at 60: patch cleared (+15), kettle spent, Uma promoted Shoveler (10 XP)',
  s.brews === 1 && s.kettle === 0 && (s.snowCleared >= snowBeforeBrew + 10 || s.partsCleared > partsBeforeBrew) &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `brews=${s.brews} snow=${snowBeforeBrew}->${s.snowCleared} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: 34 normal comments = +102 kettle -> boil-over at 100
const pumps = [];
for (let i = 0; i < 34; i++) pumps.push({ type: 'comment', name: 'Pump' + i, text: 'stoke the kettle ' + i });
await emit(pumps);
await page.waitForTimeout(500);
s = await state();
check('kettle hitting 100 unspent: BOIL-OVER, kettle 0 (excess discarded)',
  s.boilOvers === 1 && s.kettle === 0,
  `boilOvers=${s.boilOvers} kettle=${s.kettle}`);
// milestone: 3 small gifts take total gifts 1 -> 4, present drops
for (let i = 1; i <= 3; i++) s = await gift('Elfer' + i, 10);
check('4th gift drops milestone present, kettle 24, elves capped at 3',
  s.totalGifts === 4 && s.presentPending === 1 && s.kettle === 24 && s.elvesActive <= 3,
  `gifts=${s.totalGifts} pending=${s.presentPending} kettle=${s.kettle} elves=${s.elvesActive}`);
const cocoaBefore = s.cocoa;
await comment('Uma', 'PRESENT');
await page.waitForTimeout(400);
s = await state();
check('PRESENT claims: +30 cocoa, +20 kettle, Uma Elf Friend (25 XP)',
  s.presentsClaimed === 1 && s.presentPending === 0 && s.kettle === 44 &&
  s.cocoa >= cocoaBefore + 30 && s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `claimed=${s.presentsClaimed} kettle=${s.kettle} cocoa=${cocoaBefore}->${s.cocoa} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'PRESENT'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second PRESENT is a no-op', s.presentsClaimed === 1 && !s.crew.Vic, `claimed=${s.presentsClaimed}`);

// ---- 5) BLIZZARD chaos vs SHOVEL x3 ----
await reset();
await comment('Chaos1', 'BLIZZARD');
await page.waitForTimeout(250);
s = await state();
check('BLIZZARD dumps snow, clearing halved, chaos tally up',
  s.blizzard === true && s.blizzardCommands === 1 && s.clearRate <= 1.3 &&
  s.topChaos && s.topChaos.name === 'Chaos1',
  `blizzard=${s.blizzard} rate=${s.clearRate} chaos=${JSON.stringify(s.topChaos)}`);
await comment('Chaos2', 'BLIZZARD'); // 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second BLIZZARD inside cooldown is a no-op', s.blizzardCommands === 1, `cmds=${s.blizzardCommands}`);
await comment('L1', 'SHOVEL');
await comment('L2', 'SHOVEL');
await comment('L2', 'SHOVEL'); // duplicate viewer
await page.waitForTimeout(250);
s = await state();
check('SHOVEL x2 distinct (duplicate ignored): blizzard still on at 2/3',
  s.shovel === 2 && s.shovelWins === 0 && s.blizzard === true,
  `shovel=${s.shovel} blizzard=${s.blizzard}`);
await comment('L3', 'SHOVEL');
await page.waitForTimeout(300);
s = await state();
check('3rd SHOVEL digs out: blizzard off, shovelers +5 XP',
  s.shovelWins === 1 && s.shovel === 0 && s.blizzard === false && s.crew.L1.xp === 5,
  `wins=${s.shovelWins} blizzard=${s.blizzard} rate=${s.clearRate}`);

// ---- 6) THAW x3 comeback after a real hazard setback ----
await reset();
s = await gift('Zoe', 199); // medium: snowfall hazard while behind -> THAW window
check('medium hazard while behind: THAW window open at 0/3, Zoe chaos leader',
  s.hazardsApplied === 1 && s.thaw === 0 && s.behind === true &&
  s.topChaos && s.topChaos.name === 'Zoe',
  `hazards=${s.hazardsApplied} thaw=${s.thaw} behind=${s.behind} snow=${s.snowCleared}`);
await comment('W1', 'THAW');
await comment('W2', 'THAW');
await comment('W2', 'THAW'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('THAW x2 distinct: still behind at 2/3',
  s.thaw === 2 && s.thawSaves === 0 && s.behind === true,
  `thaw=${s.thaw} saves=${s.thawSaves}`);
const snowBeforeThaw = s.snowCleared;
await comment('W3', 'THAW');
await page.waitForTimeout(400);
s = await state();
check('3rd THAW rallies: +20 snow patch, window closed, thawers +10 XP',
  s.thawSaves === 1 && s.thaw === null && s.behind === false &&
  s.snowCleared >= snowBeforeThaw + 15 && s.crew.W1.xp === 10,
  `saves=${s.thawSaves} snow=${snowBeforeThaw}->${s.snowCleared}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['vacuum!', 'TURBO', 'COZY', 'BREW', 'brew please', 'BLIZZARD', 'SHOVEL', 'PRESENT', 'go elves', 'turbo'];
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
  s.totalGifts === 3 && s.kettle <= 99 && s.presentPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.elvesActive <= 3,
  `gifts=${s.totalGifts} kettle=${s.kettle} crew=${Object.keys(s.crew).length} mode=${s.mode} boilOvers=${s.boilOvers}`);
await page.screenshot({ path: path.join(OUT, '027-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '027-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-027: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
