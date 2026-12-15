// Depth proof for 016-present-pile: node tests/depth-016.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (GOLDEN PRESENT buried per 1,000 added + UNWRAP claim,
// JINGLE charge sweet spot x2 + tangled ribbons at 100, GRINCH raid at pile
// 3,000 + BOO x3 defence, NICE/NAUGHTY vote buffs, Elf ranks from XP),
// normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/016-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/016-present-pile/?sim=1`;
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

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no golden/grinch/vote/elf, charge 0, base rate 5/s, seed pile',
  s.golden === null && s.nextGoldenAt === 1000 && s.grinch === null && s.jingleCharge < 1 &&
  s.votes.nice === 0 && s.votes.naughty === 0 && s.voteBuff === null && s.topElf === null &&
  s.collectRate === 5 && s.collectMult === 1 && s.pile > 300,
  `pile=${s.pile} rate=${s.collectRate} charge=${s.jingleCharge}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#pp-top'), scene: r('#pp-scene') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.scene.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '016-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'Merry Christmas!');
await page.waitForTimeout(250);
s = await state();
check('normal comment floats present + 1 Elf XP', s.totalComments === 1 && s.elves.Ava.xp === 1,
  `comments=${s.totalComments} xp=${s.elves.Ava && s.elves.Ava.xp}`);
await comment('Ava', 'UNWRAP');
await comment('Ben', 'JINGLE');
await comment('Cleo', 'BOO');
await page.waitForTimeout(250);
s = await state();
check('UNWRAP/JINGLE/BOO with nothing active: no claim, no jingle, no grinch win',
  s.goldensClaimed === 0 && s.jingles === 0 && s.grinchWins === 0 && s.jingleCharge < 2,
  `claimed=${s.goldensClaimed} jingles=${s.jingles} charge=${s.jingleCharge}`);

// ---- 3) NICE/NAUGHTY vote buffs ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ben', 'NICE');
await comment('Cleo', 'NICE');
await comment('Dan', 'NAUGHTY');
await page.waitForTimeout(250);
s = await state();
check('NICE leading 2-1: collect x1.3 (5 -> 6.5/s), voters +2 XP',
  s.voteBuff === 'nice' && s.votes.nice === 2 && s.votes.naughty === 1 &&
  s.collectRate === 6.5 && s.elves.Ben.xp === 2,
  `buff=${s.voteBuff} votes=${JSON.stringify(s.votes)} rate=${s.collectRate}`);
await comment('Eve', 'NAUGHTY');
await comment('Finn', 'NAUGHTY');
await comment('Gia', 'NAUGHTY');
await page.waitForTimeout(250);
s = await state();
check('NAUGHTY flips it 4-2: buff switches, collect back to 5/s',
  s.voteBuff === 'naughty' && s.votes.naughty === 4 && s.collectRate === 5,
  `buff=${s.voteBuff} votes=${JSON.stringify(s.votes)} rate=${s.collectRate}`);
const addedBefore = s.added;
s = await gift('Hank', 10); // small gift: 10 coins, naughty +30% = 13 presents + penguin
check('NAUGHTY buff: 10-coin gift adds 13 presents, penguin helper, +5 XP',
  s.added - addedBefore === 13 && s.helpers === 1 && s.elves.Hank.xp === 5,
  `addedDelta=${s.added - addedBefore} helpers=${s.helpers} hankXp=${s.elves.Hank && s.elves.Hank.xp}`);

// ---- 4) big gifts bury GOLDEN, attract GRINCH, charge JINGLE, promote elves ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 999);
check('4 large gifts: golden buried (+pending), grinch raiding pile 3,000+, charge in JINGLE sweet spot',
  !!s.golden && s.golden.secsLeft > 30 && s.goldenPending >= 2 && !!s.grinch && s.grinch.boos === 0 &&
  s.jingleCharge >= 70 && s.jingleCharge < 100 && s.tangles === 0,
  `golden=${JSON.stringify(s.golden)} pending=${s.goldenPending} grinch=${JSON.stringify(s.grinch)} charge=${s.jingleCharge} pile=${s.pile}`);
check('large gifters promoted to Ribbon Tier (20 XP >= 10), rank-ups counted',
  s.elves.Gifter1.xp === 20 && s.elves.Gifter1.rank === 1 && s.rankUps >= 4 &&
  s.topElf && s.topElf.rank === 'Ribbon Tier',
  `Gifter1=${JSON.stringify(s.elves.Gifter1)} rankUps=${s.rankUps} top=${JSON.stringify(s.topElf)}`);
const stripDom = await page.evaluate(() => ({
  golden: document.getElementById('d-golden').textContent,
  jingle: document.getElementById('d-jingle').textContent,
  grinch: document.getElementById('d-grinch').textContent,
  vote: document.getElementById('d-vote').textContent,
  elf: document.getElementById('d-elf').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('pp-cta').textContent,
}));
check('depth strip DOM shows golden/jingle/grinch/vote/elf/commands, CTA pushes BOO',
  /UNWRAP!/.test(stripDom.golden) && /JINGLE!/.test(stripDom.jingle) &&
  /BOO 0\/3/.test(stripDom.grinch) && /vote!/.test(stripDom.vote) &&
  /XP/.test(stripDom.elf) && /UNWRAP/.test(stripDom.cmds) && /JINGLE/.test(stripDom.cmds) &&
  /BOO/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(12000); // let engine prize cards clear (grinch 35s, charge decays 0.5/s)
s = await state();
await page.screenshot({ path: path.join(OUT, '016-feature.png') });

// ---- 5) BOO x3 drives the Grinch off (+300 dropped) ----
const collectedBeforeBoo = s.collected;
for (const n of ['Boo1', 'Boo2', 'Boo3']) { await comment(n, 'BOO'); await page.waitForTimeout(250); }
s = await state();
check('BOO x3 drives Grinch off, +300 presents dropped, booers +5 XP',
  s.grinch === null && s.grinchWins === 1 && s.collected - collectedBeforeBoo >= 300 &&
  s.elves.Boo1.xp === 5,
  `wins=${s.grinchWins} collectedDelta=${s.collected - collectedBeforeBoo}`);

// ---- 6) JINGLE in the sweet spot: x2 collecting ----
await comment('Ava', 'JINGLE');
await page.waitForTimeout(300);
s = await state();
check('JINGLE at 70+ charge: x2 collect (5 -> 10/s), charge spent, +10 XP promotion',
  s.jingles === 1 && s.jingling === true && s.collectRate === 10 && s.jingleCharge === 0 &&
  s.elves.Ava.xp === 10 && s.elves.Ava.rank === 1,
  `jingles=${s.jingles} rate=${s.collectRate} charge=${s.jingleCharge} ava=${JSON.stringify(s.elves.Ava)}`);

// ---- 7) UNWRAP claims the Golden Present (+500), next pending reveals ----
const collectedBeforeUnwrap = s.collected;
await comment('Uma', 'UNWRAP');
await page.waitForTimeout(300);
s = await state();
check('first UNWRAP claims golden: +500 collected, +15 XP, next pending golden reveals',
  s.goldensClaimed === 1 && s.goldenCollected === 500 &&
  s.collected - collectedBeforeUnwrap >= 500 && s.elves.Uma.xp === 15 && !!s.golden,
  `claimed=${s.goldensClaimed} goldenCollected=${s.goldenCollected} delta=${s.collected - collectedBeforeUnwrap} pending=${s.goldenPending}`);

// ---- 8) charge hitting 100 unspent tangles the ribbons ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
for (let i = 1; i <= 5; i++) s = await gift('Tangler' + i, 999); // +22 charge each
check('5th large gift pushes charge to 100: TANGLED, collect halved (5 -> 2.5/s)',
  s.tangles === 1 && s.tangled === true && s.jingleCharge === 0 && s.collectRate === 2.5,
  `tangles=${s.tangles} tangled=${s.tangled} charge=${s.jingleCharge} rate=${s.collectRate}`);

// ---- 9) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['ho ho ho!', 'NICE', 'NAUGHTY', 'UNWRAP', 'nice pile', 'BOO', 'JINGLE', '🎁', 'go Santa', 'NICE'];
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
await page.waitForTimeout(2500);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.visiblePresents <= 300 && s.jingleCharge <= 100 &&
  s.pile > 0 && s.collected > 0 && Object.keys(s.elves).length >= 10,
  `gifts=${s.totalGifts} visible=${s.visiblePresents} charge=${s.jingleCharge} pile=${s.pile} collected=${s.collected} elves=${Object.keys(s.elves).length} buff=${s.voteBuff}`);
await page.screenshot({ path: path.join(OUT, '016-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '016-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-016: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
