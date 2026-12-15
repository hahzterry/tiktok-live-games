// Depth proof for 018-dance-stage: node tests/depth-018.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (RUBY/KAI/LUNA/MILO request votes pick next solo, ENCORE x3
// extends live dance +6s once, hype DROP sweet spot 70-99 = +25 energy + x2
// gains 20s / 100 = speakers blown -30, Golden Mic per 500 coins + MIC claim
// = free group dance, Fan XP ranks), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/018-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/018-dance-stage/?sim=1`;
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
  await page.waitForTimeout(420); // main loop 250ms starts the dance
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no votes/encore/hype/mic/fan, energy 20, next mic 500',
  s.requestLeader === null && s.requests.Ruby === 0 && s.encores === 0 && s.hype === 0 &&
  s.beatDrops === 0 && s.speakerCrashes === 0 && s.energyMult === 1 && s.goldenMic === null &&
  s.nextMicAt === 500 && s.topFan === null && s.current === null && s.queued === 0,
  `hype=${s.hype} energy=${s.energy} nextMic=${s.nextMicAt}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#ds-top'), scene: r('#ds-stage') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.scene.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '018-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'Ruby is amazing!');
await page.waitForTimeout(250);
s = await state();
check('normal comment shout-out + 1 Fan XP, no vote cast',
  s.totalComments === 1 && s.fans.Ava.xp === 1 && s.requests.Ruby === 0 &&
  s.lastShoutout && s.lastShoutout.text === 'Ruby is amazing!',
  `comments=${s.totalComments} xp=${s.fans.Ava && s.fans.Ava.xp}`);
await comment('Ben', 'ENCORE');
await comment('Cleo', 'DROP');
await comment('Dan', 'MIC');
await comment('Eve', 'encore please'); // not exact word -> normal comment
await page.waitForTimeout(250);
s = await state();
check('ENCORE/DROP/MIC with nothing active: no-op, no XP; "encore please" is normal',
  s.encores === 0 && s.beatDrops === 0 && s.micsClaimed === 0 && s.hype === 0 &&
  !s.fans.Ben && !s.fans.Cleo && !s.fans.Dan && s.fans.Eve.xp === 1 && s.totalComments === 5,
  `encores=${s.encores} drops=${s.beatDrops} claimed=${s.micsClaimed} comments=${s.totalComments}`);

// ---- 3) request votes pick the next solo; ENCORE x3 extends it ----
await reset();
await comment('Mia', 'MILO');
await comment('Noah', 'milo'); // case-insensitive
await comment('Ivy', 'KAI');
await comment('Ivy', 'MILO'); // re-vote moves her vote, no extra XP
await page.waitForTimeout(250);
s = await state();
check('votes Milo 3 / Kai 0 after re-vote move, leader Milo, voters +2 XP once',
  s.requests.Milo === 3 && s.requests.Kai === 0 && s.requestLeader === 'Milo' &&
  s.fans.Mia.xp === 2 && s.fans.Ivy.xp === 2,
  `requests=${JSON.stringify(s.requests)} leader=${s.requestLeader}`);
s = await gift('Hank', 10); // small gift: requested Milo dances, not rotation Ruby
check('next solo is requested Milo, votes consumed/reset, gifter +5 XP, hype 18',
  s.current && s.current.dancer === 'Milo' && s.current.kind === 'solo' &&
  s.requestLeader === null && s.requests.Milo === 0 && s.fans.Hank.xp === 5 && s.hype === 18,
  `current=${JSON.stringify(s.current)} hype=${s.hype}`);
s = await gift('Zoe', 10); // queued solo falls back to untouched rotation: Ruby
check('rotation resumes untouched: queued solo is Ruby, hype 36',
  s.queuedDancers[0] === 'Ruby' && s.hype === 36,
  `queued=${JSON.stringify(s.queuedDancers)} hype=${s.hype}`);
const secsBeforeEncore = s.currentSecsLeft;
for (const n of ['Enc1', 'Enc2', 'Enc3']) { await comment(n, 'ENCORE'); await page.waitForTimeout(200); }
s = await state();
check('ENCORE x3 distinct extends live dance +6s (secsLeft jumps >= +3), +3 XP each',
  s.encores === 1 && s.currentExtended === true &&
  s.currentSecsLeft >= secsBeforeEncore + 3 && s.fans.Enc1.xp === 3,
  `encores=${s.encores} secsLeft ${secsBeforeEncore} -> ${s.currentSecsLeft}`);
for (const n of ['Enc4', 'Enc5', 'Enc6']) { await comment(n, 'ENCORE'); await page.waitForTimeout(150); }
s = await state();
check('second ENCORE trio on same dance: no second extension',
  s.encores === 1 && !s.fans.Enc4, `encores=${s.encores} secsLeft=${s.currentSecsLeft}`);

// ---- 4) hype sweet spot: DROP at 72 = beat drop, x2 energy gains ----
await reset();
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 10); // +18 hype each
check('4 gifts build hype to 72 (DROP sweet spot 70-99)',
  s.hype === 72 && s.beatDrops === 0 && s.speakerCrashes === 0, `hype=${s.hype}`);
await comment('Ava', 'DROP');
await page.waitForTimeout(300);
s = await state();
check('DROP at 72: beat drop, hype spent, x2 energy, +10 XP promotion to Backstage',
  s.beatDrops === 1 && s.hype === 0 && s.energyMult === 2 && s.beatDropSecsLeft >= 18 &&
  s.fans.Ava.xp === 10 && s.fans.Ava.rank === 1 && s.rankUps >= 1,
  `drops=${s.beatDrops} mult=${s.energyMult} ava=${JSON.stringify(s.fans.Ava)}`);
const energyBeforeLikes = s.energyExact;
await emit([{ type: 'like', name: 'Ava', count: 25 }]); // base +5 energy, doubled +10
for (let i = 0; i < 20; i++) { // like meter batches at 1s; poll until it lands
  await page.waitForTimeout(300);
  s = await state();
  if (s.totalLikes >= 25) break;
}
check('x2 energy gains: 25 likes add ~+10 energy (delta > 6.5 after decay)',
  s.totalLikes >= 25 && s.energyExact - energyBeforeLikes > 6.5 && s.energyExact - energyBeforeLikes <= 10.5,
  `delta=${(s.energyExact - energyBeforeLikes).toFixed(1)} energy=${s.energyExact}`);

// ---- 5) hype hitting 100 unspent blows the speakers ----
await reset();
for (let i = 1; i <= 6; i++) s = await gift('Tangler' + i, 10); // 6x18=108
check('6th gift pushes hype to 100+: speakers blown, hype 0, energy -30 applied',
  s.speakerCrashes === 1 && s.hype === 0 && s.beatDrops === 0 &&
  s.energyExact >= 38 && s.energyExact <= 52,
  `crashes=${s.speakerCrashes} hype=${s.hype} energy=${s.energyExact}`);

// ---- 6) Golden Mic per 500 coins; MIC claims free group dance; fan ranks ----
await reset();
s = await gift('Maya', 500); // twerk show + first mic milestone
check('500 coins: twerk show, Golden Mic buried, next mic 1000, Maya +20 XP Backstage',
  s.current && s.current.kind === 'twerk' && !!s.goldenMic && s.goldenMic.secsLeft > 30 &&
  s.nextMicAt === 1000 && s.totalCoins === 500 && s.fans.Maya.xp === 20 && s.fans.Maya.rank === 1,
  `current=${JSON.stringify(s.current)} mic=${JSON.stringify(s.goldenMic)} maya=${JSON.stringify(s.fans.Maya)}`);
const stripDom = await page.evaluate(() => ({
  request: document.getElementById('d-request').textContent,
  encore: document.getElementById('d-encore').textContent,
  drop: document.getElementById('d-drop').textContent,
  mic: document.getElementById('d-mic').textContent,
  fan: document.getElementById('d-fan').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('ds-cta').textContent,
}));
check('depth strip DOM shows vote/encore/hype/mic/fan/commands, CTA pushes MIC',
  /Vote/.test(stripDom.request) && /ENCORE/.test(stripDom.encore) &&
  /Hype 18\/100/.test(stripDom.drop) && /GOLDEN MIC/.test(stripDom.mic) &&
  /Maya/.test(stripDom.fan) && /ENCORE/.test(stripDom.cmds) && /MIC/.test(stripDom.cta),
  JSON.stringify(stripDom));
await comment('Uma', 'MIC');
await page.waitForTimeout(300);
s = await state();
check('first MIC claims Golden Mic: free group dance queued for Uma, +20 XP',
  s.micsClaimed === 1 && s.goldenMic === null && s.queuedKinds.includes('group') &&
  s.queuedDancers.includes('all') && s.fans.Uma.xp === 20,
  `claimed=${s.micsClaimed} queued=${JSON.stringify(s.queuedKinds)} uma=${JSON.stringify(s.fans.Uma)}`);
s = await gift('Maya', 500); // total 1000: second mic; Maya 40 XP = Front Row
check('second 500 buries another mic, Maya 40 XP promoted Front Row, top fan',
  !!s.goldenMic && s.nextMicAt === 1500 && s.fans.Maya.xp === 40 && s.fans.Maya.rank === 2 &&
  s.topFan && s.topFan.name === 'Maya' && s.topFan.rank === 'Front Row',
  `mic=${JSON.stringify(s.goldenMic)} maya=${JSON.stringify(s.fans.Maya)} top=${JSON.stringify(s.topFan)}`);
await page.waitForTimeout(6000); // let engine prize cards clear
await page.screenshot({ path: path.join(OUT, '018-feature.png') });

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['love this!', 'RUBY', 'KAI', 'ENCORE', 'ruby please', 'DROP', 'MIC', '💃', 'go Luna', 'MILO'];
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
const voteSum = s.requests.Ruby + s.requests.Kai + s.requests.Luna + s.requests.Milo;
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.hype <= 100 && s.energyExact <= 100 && voteSum <= 20 &&
  Object.keys(s.fans).length >= 10 && s.totalCoins === 1208 && !!s.goldenMic,
  `gifts=${s.totalGifts} hype=${s.hype} energy=${s.energyExact} votes=${voteSum} fans=${Object.keys(s.fans).length} coins=${s.totalCoins} mic=${JSON.stringify(s.goldenMic)}`);
await page.screenshot({ path: path.join(OUT, '018-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '018-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-018: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
