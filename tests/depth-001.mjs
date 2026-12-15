// Depth proof for 001-team-clash: node tests/depth-001.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (stances, gift chain, underdog surge, levels/captain,
// final-30, audience-only tie overtime), 0 pageerrors, screenshots to
// tests/screenshots/depth/001-*.png (idle/feature/flood/final30/phone).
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
const URL1 = `http://127.0.0.1:${port}/games/001-team-clash/?sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const errors = [];
async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1100);
  return page;
}
const emit = (page, evs) => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = page => page.evaluate(() => window.__tiklive.state());
async function until(page, fn, label, ms = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}

// ---- 1) idle + stances + chain + surge + level/captain ----
let page = await newPage();
let s = await state(page);
check('idle AI 3v3 fight', s.phase === 'fight' && s.teamA.members === 3 && s.teamB.members === 3, JSON.stringify([s.teamA.members, s.teamB.members]));
await page.screenshot({ path: path.join(OUT, '001-idle.png') });

await emit(page, [
  { type: 'comment', name: 'Ava', text: 'A ATK' },
  { type: 'comment', name: 'Maya', text: 'A HEAL' },
  { type: 'comment', name: 'Liam', text: 'B DEF' },
  { type: 'comment', name: 'Zoe', text: 'B ATK' },
  { type: 'comment', name: 'Ghost', text: 'ATK' }, // not joined: hint, no crash/no stance
]);
await page.waitForTimeout(400);
s = await state(page);
check('stances A ATK+HEAL', s.teamA.stances.ATK === 1 && s.teamA.stances.HEAL === 1, JSON.stringify(s.teamA.stances));
check('stances B DEF+ATK', s.teamB.stances.DEF === 1 && s.teamB.stances.ATK === 1, JSON.stringify(s.teamB.stances));

// gift train for A: large -> medium -> small inside the 6s chain window
await emit(page, [{ type: 'gift', name: 'Ava', coins: 999 }]);
await page.waitForTimeout(450);
await emit(page, [{ type: 'gift', name: 'Maya', coins: 199 }]);
await page.waitForTimeout(450);
await emit(page, [{ type: 'gift', name: 'Ava', coins: 10 }]);
s = await until(page, x => x.teamA.chain >= 3, 'chain x3');
check('gift chain x3 for A', s.teamA.chain >= 3, 'chain=' + s.teamA.chain);
check('underdog surge B on', s.teamB.surge === true && s.teamA.surge === false,
  `rdA=${s.teamA.roundDamage} rdB=${s.teamB.roundDamage}`);
check('captain A = Ava', s.teamA.captain === 'Ava', String(s.teamA.captain));
const surgeDom = await page.evaluate(() => ({
  glow: document.querySelector('.tc-team-b').classList.contains('tc-surging'),
  tag: document.getElementById('teamBCount').textContent.includes('SURGE'),
  queue: document.getElementById('queueInfo').textContent,
  join: document.getElementById('joinText').textContent,
}));
check('surge DOM glow+tag', surgeDom.glow && surgeDom.tag, JSON.stringify(surgeDom));

// likes push Ava past 250 round damage -> Lv3 (DEF block already applied)
await emit(page, [{ type: 'like', name: 'Ava', count: 60 }]);
s = await until(page, x => (x.levels.find(l => l.name === 'Ava') || {}).level >= 3, 'Ava Lv3');
const ava = s.levels.find(l => l.name === 'Ava');
check('Ava Lv3 by round damage', ava.level >= 3, JSON.stringify(ava));
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, '001-feature.png') });

// ---- 2) flood ----
const flood = [];
for (let i = 0; i < 10; i++) {
  flood.push({ type: 'comment', name: 'FanA' + i, text: i % 3 === 0 ? 'A DEF' : 'A' });
  flood.push({ type: 'comment', name: 'FanB' + i, text: i % 3 === 0 ? 'B HEAL' : 'B' });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 999 },
  { type: 'gift', name: 'Flood1', coins: 999 },
  { type: 'gift', name: 'Flood2', coins: 999 },
  { type: 'like', name: 'FloodLike', count: 200 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(1300);
s = await state(page);
check('flood roster grew', s.teamA.viewers >= 10 && s.teamB.viewers >= 10,
  `viewers ${s.teamA.viewers}v${s.teamB.viewers} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '001-flood.png') });

// phone-size readability: same OBS canvas scaled to 390 wide
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '001-phone.png') });
await page.close();

// ---- 3) final-30 (proof-side clock offset; real code path) ----
page = await newPage();
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'A ATK' },
  { type: 'comment', name: 'Liam', text: 'B DEF' },
]);
await page.evaluate(() => { const real = Date.now; window.__off = 152000; Date.now = () => real() + window.__off; });
await page.waitForTimeout(900);
s = await state(page);
const finalDom = await page.evaluate(() => ({
  cls: document.getElementById('timer').classList.contains('tc-final30'),
  phase: document.getElementById('phaseLabel').textContent,
  timer: document.getElementById('timer').textContent,
}));
check('final30 active', s.final30 === true && s.phase === 'fight', JSON.stringify(s.final30));
check('final30 DOM timer+label', finalDom.cls && /FINAL 30/.test(finalDom.phase), JSON.stringify(finalDom));
await page.screenshot({ path: path.join(OUT, '001-final30.png') });
await page.close();

// ---- 4) tie overtime: symmetric HEAL teams, fighters hold, viewer hit wins ----
page = await newPage();
const healers = [];
for (const n of ['Hana', 'Hugo', 'Hana2']) healers.push({ type: 'comment', name: n, text: 'A HEAL' });
for (const n of ['Milo', 'Mina', 'Milo2']) healers.push({ type: 'comment', name: n, text: 'B HEAL' });
await emit(page, healers);
await page.waitForTimeout(1600); // a few symmetric combat ticks
s = await state(page);
check('symmetric heal teams', s.teamA.stances.HEAL === 3 && s.teamB.stances.HEAL === 3 &&
  s.teamA.roundDamage === s.teamB.roundDamage, `rd ${s.teamA.roundDamage}v${s.teamB.roundDamage}`);
await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 181000; });
await page.waitForTimeout(900);
s = await state(page);
check('tie -> audience-only overtime', s.phase === 'overtime' && s.overtimeAudienceOnly === true,
  `phase=${s.phase} audOnly=${s.overtimeAudienceOnly}`);
await page.waitForTimeout(1600); // fighters must NOT decide it
s = await state(page);
check('overtime holds without viewer hit', s.phase === 'overtime', 'phase=' + s.phase);
await emit(page, [{ type: 'like', name: 'Hana', count: 5 }]);
s = await until(page, x => x.phase === 'victory', 'overtime viewer hit wins');
check('viewer hit wins overtime for A', s.winner === 'A', 'winner=' + s.winner);
const rallies = await page.evaluate(() => {
  window.__tiklive.reset();
  const call = (name,text) => window.__tiklive.inject({type:'comment',viewer:{name},text});
  const read = () => window.__tiklive.state().rally;
  call('Luna','A GO'); call('Luna','GO');
  const first = read();
  call('Kai','A GO'); call('Ruby','B GO');
  const second = read();
  call('Ali','A GO');
  const active = read().A.until > Date.now();
  const now = Date.now();
  Date.now = () => now+21000;
  const expired = read();
  window.__tiklive.reset();
  return {first,second,active,expired,reset:read()};
});
check('distinct chants on independent teams', rallies.first.A.votes === 1 &&
  rallies.second.A.votes === 2 && rallies.second.B.votes === 1);
check('rally activates, stale votes expire and reset clears power',
  rallies.active && !rallies.expired.B.votes && !rallies.reset.A.until);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-001: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
