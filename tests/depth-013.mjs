// Depth proof for 013-quiet-run: node tests/depth-013.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HUSH vote rescue + MEGALOUD break, DECOY comeback gamble,
// SHE LISTENS win/fail windows, thread-the-needle close-call dodge, loud
// titles/rank-ups), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/013-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/013-quiet-run/?sim=1`;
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
    await page.waitForTimeout(150);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state()));
}
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(500); // queue gap 200ms + run
  return state();
}

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: hunting, no hush/decoy/needle/legend, SHE far',
  s.mood === 'hunting' && s.hushVotes === 0 && s.hushTriggers === 0 &&
  s.decoysUsed === 0 && s.decoyReady === false && s.closeCalls === 0 &&
  s.topMaker === null && s.sheDistance >= 95 && s.phase === 'running',
  `mood=${s.mood} she=${s.sheDistance} meter=${s.meterStep}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#qr-top'), corridor: r('#qr-corridor') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, corridor below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.corridor.top >= rects.top.bottom - 2 && rects.corridor.height > 500,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '013-idle.png') });

// ---- 2) normal comment unchanged; DECOY too far fails ----
await comment('Ava', 'boo!');
await page.waitForTimeout(250);
s = await state();
check('normal comment = noise-maker tag, 0 pts, Peep title, no hush vote',
  s.noiseMakers === 1 && s.makers.Ava.points === 0 && /Peep/.test(s.makers.Ava.title) && s.hushVotes === 0,
  `makers=${JSON.stringify(s.makers)}`);
await comment('Ben', 'DECOY');
await page.waitForTimeout(250);
s = await state();
check('DECOY while SHE is far does nothing (fail counted)',
  s.decoysUsed === 0 && s.decoyFails === 1, `used=${s.decoysUsed} fails=${s.decoyFails}`);

// ---- 3) HUSH vote: 4 no trigger, 5th holds breath; repeat voter cooled down ----
for (let i = 1; i <= 4; i++) await comment('Husher' + i, 'HUSH');
await page.waitForTimeout(250);
s = await state();
check('4 unique HUSH votes: no trigger yet', s.hushVotes === 4 && s.hushTriggers === 0,
  `votes=${s.hushVotes}`);
await comment('Husher5', 'SHH');
await page.waitForTimeout(250);
s = await state();
check('5th HUSH triggers breath-held suppression, votes cleared, guardians credited',
  s.hushTriggers === 1 && s.hushActive === true && s.hushVotes === 0 &&
  s.guardians.Husher1 === 1 && s.topGuardian && /Guardian/.test(s.topGuardian.title),
  `triggers=${s.hushTriggers} active=${s.hushActive} topGuardian=${JSON.stringify(s.topGuardian)}`);
await comment('Husher1', 'HUSH');
await page.waitForTimeout(250);
s = await state();
check('same viewer re-HUSH inside cooldown does not count', s.hushVotes === 0,
  `votes=${s.hushVotes}`);

// ---- 4) MEGALOUD broken early by a fresh HUSH x5 ----
s = await gift('Maya', 999);
check('large gift locks MEGALOUD', s.megaloudActive === true, `meter=${s.meterStep}`);
for (let i = 1; i <= 5; i++) await comment('Guard' + i, 'HUSH');
await page.waitForTimeout(300);
s = await state();
check('HUSH x5 breaks the MEGALOUD lock early',
  s.hushTriggers === 2 && s.megaloudActive === false && s.hushActive === true,
  `triggers=${s.hushTriggers} mega=${s.megaloudActive} meter=${s.meterStep}`);

// ---- 5) loud titles / rank-ups ----
await gift('Ava', 10);   // +5 Squeaker
await gift('Ava', 199);  // +10 = 15 Floorboard Creak
s = await gift('Ava', 999); // +25 = 40 Bang Merchant (MEGALOUD on cooldown -> sound gift, points still count)
check('Ava promoted Peep -> Bang Merchant at 40 pts, rank-ups counted, top maker',
  s.makers.Ava.points === 40 && /Bang Merchant/.test(s.makers.Ava.title) &&
  s.topMaker && s.topMaker.name === 'Ava' && s.rankUps >= 3,
  `ava=${JSON.stringify(s.makers.Ava)} top=${JSON.stringify(s.topMaker)} rankUps=${s.rankUps}`);
const stripDom = await page.evaluate(() => ({
  hush: document.getElementById('d-hush').textContent,
  decoy: document.getElementById('d-decoy').textContent,
  mood: document.getElementById('d-mood').textContent,
  needle: document.getElementById('d-needle').textContent,
  crown: document.getElementById('d-crown').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('qr-cta').textContent,
}));
check('depth strip DOM shows hush/decoy/mood/needle/crown/commands, CTA teaches HUSH',
  /HUSH|BREATH/.test(stripDom.hush) && /DECOY/.test(stripDom.decoy) &&
  /listens|LISTENING/.test(stripDom.mood) && /needle/.test(stripDom.needle) &&
  /Ava/.test(stripDom.crown) && /HUSH/.test(stripDom.cmds) && /DECOY/.test(stripDom.cmds) &&
  /HUSH/.test(stripDom.cta), JSON.stringify(stripDom));

// ---- 6) thread-the-needle close call, then DECOY comeback ----
let needle = null;
for (let attempt = 0; attempt < 3 && !needle; attempt++) {
  await page.evaluate(() => window.__tiklive.reset());
  await page.waitForTimeout(300);
  await emit([{ type: 'gift', name: 'Nova', coins: 999 }]); // MEGALOUD: meter locked 12
  // press when the obstacle is ~72% down the corridor: pass point (88%) is
  // ~420ms later, inside jump (600ms) / slide (700ms) airtime
  let pressed = false;
  for (let i = 0; i < 80 && !pressed; i++) {
    const st = await state();
    if (st.nextObstacle && st.nextObstacle.y >= 72) {
      await page.keyboard.press(st.nextObstacle.kind === 'box' ? 'ArrowUp' : 'ArrowDown');
      pressed = true;
    } else await page.waitForTimeout(60);
  }
  await page.waitForTimeout(900);
  const st = await state();
  if (pressed && st.closeCalls >= 1) needle = st;
  else console.log('needle attempt', attempt, 'pressed=' + pressed, JSON.stringify(st.nextObstacle), 'she=' + st.sheDistance);
}
check('dodging at meter 12 threads the needle (close call + streak)',
  !!needle && needle.closeStreak >= 1,
  needle ? `closeCalls=${needle.closeCalls} streak=${needle.closeStreak} she=${needle.sheDistance}` : 'no needle in 3 attempts');
s = await until(x => x.sheDistance < 45, 'SHE inside decoy range', 9000);
const sheBeforeDecoy = s.sheDistance;
await comment('Pia', 'DECOY');
await page.waitForTimeout(350);
s = await state();
check('DECOY inside 45m: SHE loses ~25m chasing it, cooldown starts',
  s.decoysUsed === 1 && s.sheDistance > sheBeforeDecoy + 12 && s.decoyReady === false,
  `she ${sheBeforeDecoy} -> ${s.sheDistance} used=${s.decoysUsed}`);
await page.waitForTimeout(1800);
s = await state();
check('decoy phone rings after the delay (+4 noise steps)',
  s.decoyNoiseActive === true && s.meterStep >= 4,
  `ringing=${s.decoyNoiseActive} meter=${s.meterStep} she=${s.sheDistance}`);

// ---- 7) SHE LISTENS: quiet window wins, loud window fails ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
s = await until(x => x.mood === 'listening', 'first listening window', 22000);
const listenDom = await page.evaluate(() => ({
  mood: document.getElementById('d-mood').textContent,
  cta: document.getElementById('qr-cta').textContent,
}));
check('SHE LISTENS window opens, strip + CTA warn the room',
  s.listenSecsLeft > 0 && /LISTENING/.test(listenDom.mood) && /LISTENING/.test(listenDom.cta),
  `secsLeft=${s.listenSecsLeft} ${JSON.stringify(listenDom)}`);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '013-feature.png') });
s = await until(x => x.mood === 'hunting' && x.listenWins === 1, 'quiet window won', 12000);
check('staying quiet through LISTENS loses her trail (win counted, no fails)',
  s.listenWins === 1 && s.listenFails === 0, `wins=${s.listenWins} she=${s.sheDistance}`);
s = await until(x => x.mood === 'listening', 'second listening window', 35000);
await emit([{ type: 'gift', name: 'Loudmouth', coins: 999 }]); // MEGALOUD during listening
s = await until(x => x.listenFails === 1, 'loud window failed', 8000);
check('MEGALOUD while she listens pinpoints you (fail counted, back to hunting)',
  s.listenFails === 1 && s.mood === 'hunting',
  `fails=${s.listenFails} mood=${s.mood} she=${s.sheDistance}`);

// ---- 8) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['HUSH', 'DECOY', 'boo!', 'HUSH', 'she is close', 'SHH', 'run!!', 'HUSH', 'nice', 'HUSH'];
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
check('flood survived: HUSH triggered, far DECOYs failed, phase sane',
  (s.phase === 'running' || s.phase === 'jumpscare') && s.hushTriggers >= 1 &&
  s.decoyFails >= 1 && s.totalGifts === 3 && s.noiseMakers >= 5,
  `phase=${s.phase} hush=${s.hushTriggers} decoyFails=${s.decoyFails} gifts=${s.totalGifts} makers=${s.noiseMakers} she=${s.sheDistance}`);
await page.screenshot({ path: path.join(OUT, '013-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '013-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-013: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
