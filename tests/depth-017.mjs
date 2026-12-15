// Depth proof for 017-deep-sea-monster-fishing: node tests/depth-017.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (treasure chest per 40 m pulled + GRAB, winch charge
// HEAVE sweet spot 70+ / overwind at 100, kraken RAGE at half depth + CHOP
// x3, BAIT/CHUM vote buffs, Sailor ranks from XP), normal comments
// unchanged, 0 pageerrors, screenshots tests/screenshots/depth/017-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/017-deep-sea-monster-fishing/?sim=1`;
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
check('idle defaults: no chest/rage/vote/sailor, winch 0, pull 2 m, share cool 15, depth ~100',
  s.chest === null && s.nextChestAt === 40 && s.rage === null && s.winchCharge === 0 &&
  s.votes.bait === 0 && s.votes.chum === 0 && s.voteBuff === null && s.topSailor === null &&
  s.commentPull === 2 && s.shareCool === 15 && s.depth > 95 && s.depth < 105 && s.phase === 'fishing',
  `depth=${s.depth} heat=${s.heat} charge=${s.winchCharge}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#ds-top'), scene: r('#ds-scene') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.scene.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '017-idle.png') });

// ---- 2) normal comment unchanged; exact-word commands; no-ops ----
await comment('Ava', 'lets go crew!');
await page.waitForTimeout(250);
s = await state();
check('normal comment pulls exactly 2 m, +1 Sailor XP, +4 winch',
  s.totalComments === 1 && s.topPullerTotal === 2 && s.crew.Ava.xp === 1 && s.winchCharge === 4,
  `top=${s.topPullerTotal} xp=${s.crew.Ava && s.crew.Ava.xp} charge=${s.winchCharge}`);
await comment('Ben', 'GRAB!'); // not exact word -> normal pull
await page.waitForTimeout(250);
s = await state();
check('"GRAB!" is not a command: normal 2 m pull, no chest claimed',
  s.totalPulls === 4 && s.chestsClaimed === 0,
  `pulls=${s.totalPulls} claimed=${s.chestsClaimed}`);
await comment('Cleo', 'grab');
await comment('Dan', 'heave');
await comment('Eve', 'Chop');
await page.waitForTimeout(250);
s = await state();
check('GRAB/HEAVE/CHOP with nothing active: consumed no-ops, no pull, no XP',
  s.chestsClaimed === 0 && s.heaves === 0 && s.rageWins === 0 && s.totalPulls === 4 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `pulls=${s.totalPulls} heaves=${s.heaves} charge=${s.winchCharge}`);

// ---- 3) BAIT/CHUM vote buffs ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ben', 'BAIT');
await comment('Cleo', 'bait');
await comment('Dan', 'CHUM');
await page.waitForTimeout(250);
s = await state();
check('BAIT leading 2-1: comment pull 3 m, voters +2 XP, votes pull nothing',
  s.voteBuff === 'bait' && s.votes.bait === 2 && s.votes.chum === 1 &&
  s.commentPull === 3 && s.shareCool === 15 && s.crew.Ben.xp === 2 && s.totalPulls === 0,
  `buff=${s.voteBuff} votes=${JSON.stringify(s.votes)} pull=${s.commentPull}`);
await comment('Puller', 'pull!'); // fresh name: comment cooldown survives reset
await page.waitForTimeout(250);
s = await state();
check('BAIT buff: normal comment pulls exactly 3 m',
  s.topPuller === 'Puller' && s.topPullerTotal === 3,
  `top=${s.topPuller} total=${s.topPullerTotal}`);
await comment('Eve', 'CHUM');
await comment('Finn', 'CHUM');
await comment('Gia', 'CHUM');
await page.waitForTimeout(250);
s = await state();
check('CHUM flips it 4-2: share cool 25, comment pull back to 2 m',
  s.voteBuff === 'chum' && s.votes.chum === 4 && s.shareCool === 25 && s.commentPull === 2,
  `buff=${s.voteBuff} votes=${JSON.stringify(s.votes)} cool=${s.shareCool}`);
const heatBeforeShare = s.heat;
await emit([{ type: 'share', name: 'Hank' }]);
await page.waitForTimeout(250);
s = await state();
check('CHUM buff: share cools the line hard, +3 XP, +8 winch',
  s.heat < heatBeforeShare && s.heat <= 2 && s.crew.Hank.xp === 3 && s.winchCharge >= 8,
  `heat ${heatBeforeShare} -> ${s.heat} hankXp=${s.crew.Hank && s.crew.Hank.xp} charge=${s.winchCharge}`);

// ---- 4) winch HEAVE sweet spot, then overwind at 100 ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
for (let i = 1; i <= 6; i++) s = await gift('Bomber' + i, 10); // small: +12 winch, stun
check('6 small gifts charge winch to 72 (HEAVE sweet spot), gifters +5 XP',
  s.winchCharge === 72 && s.heaves === 0 && s.overwinds === 0 && s.crew.Bomber1.xp === 5,
  `charge=${s.winchCharge} depth=${s.depth} heat=${s.heat}`);
const depthBeforeHeave = s.depth;
await comment('Ava', 'HEAVE');
await page.waitForTimeout(300);
s = await state();
check('HEAVE at 72: -15 m haul, charge spent, +10 XP = Rigger promotion',
  s.heaves === 1 && s.winchCharge === 0 && depthBeforeHeave - s.depth >= 14 &&
  s.crew.Ava.xp === 10 && s.crew.Ava.rank === 1 && s.rankUps >= 1,
  `depth ${depthBeforeHeave} -> ${s.depth} ava=${JSON.stringify(s.crew.Ava)}`);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
for (let i = 1; i <= 9; i++) s = await gift('Winder' + i, 10); // 9 x +12 = 108
check('9th small gift pushes winch past 100: OVERWIND +15 heat, charge reset, still fishing',
  s.overwinds === 1 && s.winchCharge === 0 && s.heat >= 12 && s.phase === 'fishing',
  `overwinds=${s.overwinds} charge=${s.winchCharge} heat=${s.heat}`);

// ---- 5) big gifts surface chest + trigger rage; strip DOM ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
s = await gift('SubOne', 999);   // -30 m, +25 winch, +20 XP
s = await gift('SubTwo', 999);   // -30 m: 60 pulled -> chest; depth ~40 -> rage
s = await gift('BomberA', 10);   // +12 winch, stun
s = await gift('BomberB', 10);   // +12 winch = 74 total
await page.waitForTimeout(400);
s = await state();
check('2 subs + 2 bombs: chest surfaced, kraken raging, winch 74, sub gifters Rigger (20 XP)',
  !!s.chest && s.chest.secsLeft > 0 && s.nextChestAt === 80 && !!s.rage && s.rage.chops === 0 &&
  s.winchCharge === 74 && s.crew.SubOne.xp === 20 && s.crew.SubOne.rank === 1 &&
  s.topSailor && s.topSailor.rank === 'Rigger' && s.depth < 55,
  `chest=${JSON.stringify(s.chest)} rage=${JSON.stringify(s.rage)} charge=${s.winchCharge} depth=${s.depth} pulled=${s.pulledLifetime}`);
const stripDom = await page.evaluate(() => ({
  chest: document.getElementById('d-chest').textContent,
  winch: document.getElementById('d-winch').textContent,
  rage: document.getElementById('d-rage').textContent,
  vote: document.getElementById('d-bait').textContent,
  sailor: document.getElementById('d-sailor').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('ds-cta').textContent,
}));
check('depth strip DOM shows chest/winch/rage/vote/sailor/commands, CTA pushes CHOP',
  /GRAB!/.test(stripDom.chest) && /HEAVE!/.test(stripDom.winch) &&
  /CHOP 0\/3/.test(stripDom.rage) && /vote!/.test(stripDom.vote) &&
  /XP/.test(stripDom.sailor) && /GRAB/.test(stripDom.cmds) && /HEAVE/.test(stripDom.cmds) &&
  /CHOP/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(16000); // let engine prize cards clear (rage 45s, chest 45s)
s = await state();
await page.screenshot({ path: path.join(OUT, '017-feature.png') });

// ---- 6) CHOP x3 cuts the tentacle ----
const depthBeforeChop = s.depth;
for (const n of ['Chop1', 'Chop2', 'Chop3']) { await comment(n, 'CHOP'); await page.waitForTimeout(250); }
s = await state();
check('CHOP x3 distinct viewers: tentacle cut, -5 m, choppers +5 XP',
  s.rage === null && s.rageWins === 1 && depthBeforeChop - s.depth >= 3 && s.crew.Chop1.xp === 5,
  `wins=${s.rageWins} depth ${depthBeforeChop} -> ${s.depth}`);

// ---- 7) HEAVE then GRAB (crossing 80 m pulled queues the next chest) ----
const depthBeforeHeave2 = s.depth;
await comment('Heaver', 'HEAVE');
await page.waitForTimeout(300);
s = await state();
check('HEAVE hauls -15 m and queues next chest at 80 m pulled',
  s.heaves === 1 && s.winchCharge === 0 && depthBeforeHeave2 - s.depth >= 14 && s.chestPending === 1,
  `depth ${depthBeforeHeave2} -> ${s.depth} pending=${s.chestPending} pulled=${s.pulledLifetime}`);
const depthBeforeGrab = s.depth;
await comment('Uma', 'GRAB');
await page.waitForTimeout(300);
s = await state();
check('first GRAB claims chest: -10 m, +15 XP, queued chest surfaces next',
  s.chestsClaimed === 1 && depthBeforeGrab - s.depth >= 9 && s.crew.Uma.xp === 15 &&
  !!s.chest && s.chestPending === 0 && s.nextChestAt === 120,
  `claimed=${s.chestsClaimed} depth ${depthBeforeGrab} -> ${s.depth} next=${s.nextChestAt}`);

// ---- 8) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['pull crew!', 'BAIT', 'CHUM', 'GRAB', 'HEAVE', 'CHOP', 'bait', 'go go go', 'HEAVE', 'BAIT'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2500);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.winchCharge <= 100 && s.depth >= 0 && s.heat <= 100 &&
  Object.keys(s.crew).length >= 10 && Object.keys(s.crew).length <= 200 && s.voteBuff === 'bait',
  `gifts=${s.totalGifts} charge=${s.winchCharge} depth=${s.depth} heat=${s.heat} crew=${Object.keys(s.crew).length} buff=${s.voteBuff} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '017-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '017-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-017: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
