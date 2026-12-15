// Depth proof for 010-animal-run: node tests/depth-010.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts depth systems:
// stamina cost + REST, drafting, mud terrain, PICK bets + 50% lock + payout,
// SECOND WIND comeback, jockey ranks, weather cycle, flood, 0 pageerrors.
// Screenshots tests/screenshots/depth/010-*.png (phone 390x844).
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
await page.goto(`http://127.0.0.1:${port}/games/010-animal-run/?sim=1`, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
const emit = evs => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = () => page.evaluate(() => window.__tiklive.state());
async function until(fn, label, ms = 20000) {
  const t0 = Date.now(); let sawMud = false;
  while (Date.now() - t0 < ms) {
    const s = await state();
    if (s.positions.BRA && s.positions.BRA.terrain === 'mud') sawMud = true;
    if (fn(s, sawMud)) return s;
    await page.waitForTimeout(70);
  }
  throw new Error('timeout: ' + label + ' last=' + JSON.stringify(await state()));
}
const comment = (name, text) => emit([{ type: 'comment', name, text }]);

// 1) idle
let s = await state();
check('idle defaults sunny/no picks/no jockeys', s.weather === 'sunny' && s.picksTotal === 0 &&
  s.jockeys.length === 0 && s.phase === 'racing' && s.pickLocked === false, JSON.stringify(s.stats));
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
  return { strip: r('#ar-depth'), top: r('#ar-top'), track: r('#ar-track'), cta: r('#ar-cta'),
    stripText: document.getElementById('ar-depth').textContent, ctaText: document.getElementById('ar-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip in header above track, commands discoverable',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.track.top >= rects.top.bottom - 2 &&
  /SUNNY/.test(rects.stripText) && /PICK/.test(rects.stripText) && /REST/.test(rects.stripText) &&
  /PICK/.test(rects.ctaText), JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '010-idle.png') });

// 2) joins + PICK (changeable pre-lock, does not join a country)
await comment('Ava', 'Brazil'); await comment('Liam', '🇨🇦'); await comment('Maya', 'Japan');
await comment('Ivy', 'PICK Japan');
await page.waitForTimeout(200); s = await state();
check('PICK Japan recorded, picker not joined', s.picks.JPN === 1 && s.picksTotal === 1 &&
  s.viewersJoined === 3, `picks=${JSON.stringify(s.picks)} viewers=${s.viewersJoined}`);
await comment('Ivy', 'BET Brazil');
await page.waitForTimeout(200); s = await state();
check('pick change pre-lock moves the bet, counted once', s.picks.BRA === 1 && !s.picks.JPN &&
  s.stats.picksMade === 1, `picks=${JSON.stringify(s.picks)}`);
await comment('Zed', 'PICK Atlantis');
await page.waitForTimeout(150); s = await state();
check('PICK unknown country = hint only', s.picksTotal === 1 && s.lanes === 3, `lanes=${s.lanes}`);

// 3) stamina cost on large gift + jockey points
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]);
s = await until(x => x.positions.BRA.pos > 60, 'BRA large sprint');
check('large gift drains stamina, jockey pts credited',
  s.positions.BRA.stamina < 80 && s.jockeys.some(j => j.name === 'Ava' && j.points >= 25),
  `BRA pos=${s.positions.BRA.pos} stamina=${s.positions.BRA.stamina} jockeys=${JSON.stringify(s.jockeys)}`);

// 4) drafting: Japan medium tucks in behind Brazil
await emit([{ type: 'gift', name: 'Maya', coins: 199 }]);
s = await until(x => x.stats.draftTicks > 0, 'drafting ticks', 10000);
check('drafting behind rival registered', s.stats.draftTicks > 0,
  `BRA=${s.positions.BRA.pos} JPN=${s.positions.JPN.pos} draftTicks=${s.stats.draftTicks}`);

// 5) REST + cooldown
const stamBefore = (await state()).positions.BRA.stamina;
await comment('Ava', 'REST');
await page.waitForTimeout(250); s = await state();
check('REST restores stamina', s.stats.rests === 1 && s.positions.BRA.stamina > stamBefore + 15,
  `stamina ${stamBefore}->${s.positions.BRA.stamina}`);
await comment('Ava', 'REST');
await page.waitForTimeout(200); s = await state();
check('REST lane cooldown blocks spam', s.stats.rests === 1, `rests=${s.stats.rests}`);
await comment('Nobody', 'REST');
await page.waitForTimeout(150); s = await state();
check('unjoined REST does nothing', s.stats.rests === 1, `rests=${s.stats.rests}`);

// 6) push Brazil: mud terrain, second wind for Canada, pick lock at 50%
for (const n of ['Ben', 'Cid', 'Dee']) {
  await comment(n, 'Brazil');
  await emit([{ type: 'gift', name: n, coins: 999 }]);
  await page.waitForTimeout(450);
}
s = await until((x, mud) => mud && x.positions.CAN.secondWind && x.pickLocked, 'mud+secondwind+lock', 15000);
check('mud terrain crossed, SECOND WIND for trailing Canada, picks locked',
  s.positions.CAN.secondWind === true && s.stats.secondWinds >= 1 && s.pickLocked === true,
  `BRA=${s.positions.BRA.pos} CAN=${s.positions.CAN.pos} terrain=${s.positions.BRA.terrain}`);
await comment('Late', 'PICK Canada');
await page.waitForTimeout(200); s = await state();
check('late PICK after 50% rejected', !s.picks.CAN && s.picksTotal === 1, `picks=${JSON.stringify(s.picks)}`);
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '010-feature.png') });

// 7) finish: correct pick + winner supporters paid in jockey pts, ranks shown
for (const n of ['Eli', 'Fay', 'Gil', 'Hal']) {
  await comment(n, 'Brazil');
  await emit([{ type: 'gift', name: n, coins: 999 }]);
  await page.waitForTimeout(400);
  if ((await state()).phase === 'results') break;
}
s = await until(x => x.phase === 'results', 'race finish', 15000);
const ivy = s.jockeys.find(j => j.name === 'Ivy');
const ava = s.jockeys.find(j => j.name === 'Ava');
check('Brazil wins, correct PICK pays +50, supporter bonus paid',
  s.lastWinners.includes('BRA') && s.stats.picksCorrect === 1 && ivy && ivy.points >= 50 &&
  ivy.picksWon === 1 && ava && ava.points >= 45,
  `winners=${s.lastWinners} ivy=${JSON.stringify(ivy)} ava=${JSON.stringify(ava)}`);
check('jockey ranks labelled', s.jockeys.every(j => /ROOKIE|PRO|STAR|LEGEND/.test(j.rank)),
  JSON.stringify(s.jockeys.slice(0, 3)));
const overlay = await page.evaluate(() => document.getElementById('ar-overlay-top').textContent);
check('results overlay shows picks payout', /picks correct/.test(overlay) && /Ivy/.test(overlay), overlay.slice(0, 140));

// 8) next race: weather cycles to rain, picks cleared, stamina reset
s = await until(x => x.phase === 'racing' && x.race === 2, 'race 2', 45000);
check('race 2: weather cycles sunny->rain, picks cleared, stamina full',
  s.weather === 'rain' && s.picksTotal === 0 && s.positions.BRA.stamina >= 95,
  `weather=${s.weather} stamina=${s.positions.BRA.stamina}`);

// 9) flood
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const texts = ['Brazil', 'PICK Japan', 'Japan', 'REST', '🇨🇦', 'PICK Brazil', 'Atlantis', 'France', 'bet india', 'India'];
const flood = [];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 999 }, { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan7', coins: 999 }, { type: 'gift', name: 'Fan9', coins: 10 },
  { type: 'like', name: 'Fan0', count: 250 }, { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2500);
s = await state();
const stams = Object.values(s.positions).map(p => p.stamina);
check('flood survived, caps hold',
  s.phase === 'racing' && s.lanes <= 6 && stams.every(v => v >= 0 && v <= 100) && s.totalGifts === 4,
  `lanes=${s.lanes} picks=${s.picksTotal} stamina=${stams.join(',')} gifts=${s.totalGifts}`);
await page.screenshot({ path: path.join(OUT, '010-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '010-phone.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
check('0 pageerrors (excl. headless mascot3d WebGL noise x' + (errors.length - realErrors.length) + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-010: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
