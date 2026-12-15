// Depth proof for 008-flag-wars: node tests/depth-008.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BOUNTY on sole leader + missile capital hunt + payout,
// FORTIFY capital shield absorb + cooldown, RALLY morale surge, GUERRILLA
// underdog bonus, PEACE ceasefire vote + block + cooldown), normal country
// comments unchanged, 0 pageerrors, screenshots tests/screenshots/depth/008-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/008-flag-wars/?sim=1`;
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
async function until(fn, label, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state();
    if (fn(s)) return s;
    await page.waitForTimeout(180);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state()));
}
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins, fn, label) {
  await emit([{ type: 'gift', name, coins }]);
  return until(fn, label);
}

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no bounty/shield/morale/votes, 18x1 region',
  s.bountyLeader === null && s.bounty === 0 && s.fortified === null && s.rallies === 0 &&
  s.peaceVotes === 0 && s.ceasefireActive === false && s.countries.BRA.regions === 1 &&
  s.countries.BRA.soldiers === 0 && s.phase === 'fight',
  `bounty=${s.bountyLeader}/${s.bounty} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#fw-top'), map: r('#fw-map') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, map below it (chat zone clear)',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.map.top >= rects.top.bottom - 2 && rects.top.bottom < 760,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '008-idle.png') });

// ---- 2) RALLY morale surge + normal comments unchanged ----
await comment('Uma', 'RALLY');
await page.waitForTimeout(250);
s = await state();
check('unjoined RALLY intercepted, no morale/no unknown-country spawn',
  s.rallies === 0 && s.countries.FRA.morale === 0, `rallies=${s.rallies}`);
await comment('Fay', 'France');
await comment('Fay', 'RALLY');
await page.waitForTimeout(250);
s = await state();
check('RALLY +25 morale, credited', s.rallies === 1 && s.countries.FRA.morale === 25 &&
  s.lastRallyCode === 'FRA', `morale=${s.countries.FRA.morale}`);
await comment('Fay', 'RALLY');
await page.waitForTimeout(250);
s = await state();
check('RALLY per-viewer cooldown blocks spam', s.rallies === 1 && s.countries.FRA.morale === 25,
  `rallies=${s.rallies}`);
for (const n of ['Gil', 'Hal', 'Ida']) {
  await comment(n, 'France');
  await comment(n, 'RALLY');
  await page.waitForTimeout(150);
}
s = await state();
check('4th RALLY fills morale -> SURGE takes 2 regions, morale resets',
  s.surges === 1 && s.countries.FRA.morale === 0 && s.countries.FRA.regions === 3,
  `surges=${s.surges} FRA regions=${s.countries.FRA.regions} morale=${s.countries.FRA.morale}`);
await comment('Jay', 'Japan');
await comment('Kim', 'Atlantis');
await page.waitForTimeout(250);
s = await state();
check('normal country comment joins (+guerrilla vs leader FRA), unknown spawns nothing',
  s.countries.JPN.members === 1 && s.countries.JPN.soldiers === 4 && s.bountyLeader === 'FRA',
  `JPN members=${s.countries.JPN.members} bountyLeader=${s.bountyLeader} bounty=${s.bounty}`);

// ---- 3) BOUNTY + FORTIFY shield + GUERRILLA ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
await comment('Bea', 'Brazil');
for (let i = 1; i <= 3; i++) {
  s = await gift('Bea', 999, x => x.countries.BRA.regions === 1 + i, 'BRA missile ' + i);
}
check('sole leader 4 regions carries BOUNTY 15',
  s.bountyLeader === 'BRA' && s.bounty === 15 && s.countries.BRA.regions === 4,
  `leader=${s.bountyLeader} bounty=${s.bounty} BRA=${s.countries.BRA.regions}`);
await comment('Ari', 'Argentina');
await page.waitForTimeout(250);
s = await state();
check('GUERRILLA underdog join +3 bonus soldiers',
  s.countries.ARG.soldiers === 4 && s.countries.ARG.underdog === true && s.guerrillaBonuses >= 1,
  `ARG soldiers=${s.countries.ARG.soldiers} bonuses=${s.guerrillaBonuses}`);
s = await gift('Ari', 10, x => x.countries.ARG.soldiers === 12, 'ARG small gift');
check('GUERRILLA underdog gift +5+3', s.countries.ARG.soldiers === 12,
  `ARG soldiers=${s.countries.ARG.soldiers} guerrillaSoldiers=${s.guerrillaSoldiers}`);
await comment('Bea', 'FORTIFY');
await page.waitForTimeout(250);
s = await state();
check('FORTIFY shields leader capital (Brazil)',
  s.fortified && s.fortified.code === 'BRA' && s.fortified.region === 'Brazil' && s.fortifies === 1,
  JSON.stringify(s.fortified));
await comment('Ben', 'Brazil');
await comment('Ben', 'FORTIFY');
await page.waitForTimeout(250);
s = await state();
check('second FORTIFY blocked while shield up', s.fortifies === 1, `fortifies=${s.fortifies}`);
const stripDom = await page.evaluate(() => ({
  bounty: document.getElementById('d-bounty').textContent,
  fortify: document.getElementById('d-fortify').textContent,
  peace: document.getElementById('d-peace').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows bounty/shield/peace/commands',
  /BOUNTY/.test(stripDom.bounty) && /15/.test(stripDom.bounty) &&
  /shielded/.test(stripDom.fortify) && /PEACE 0\/5/.test(stripDom.peace) &&
  /RALLY/.test(stripDom.cmds) && /FORTIFY/.test(stripDom.cmds), JSON.stringify(stripDom));
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '008-feature.png') });
// enemy missile hunts the capital -> shield absorbs it, no bounty paid
// (ARG home may already be BRA's from the random setup missiles: use deltas)
const argRegionsBefore = (await state()).countries.ARG.regions;
s = await gift('Ari', 999, x => x.fortifyBlocks === 1, 'shield absorb');
check('missile bounty-hunt absorbed by FORTIFY shield',
  s.fortifyBlocks === 1 && s.fortified === null && s.countries.BRA.regions === 4 &&
  s.countries.ARG.regions === argRegionsBefore && s.bountyClaims === 0,
  `BRA=${s.countries.BRA.regions} ARG=${s.countries.ARG.regions} claims=${s.bountyClaims}`);
await comment('Bea', 'FORTIFY');
await page.waitForTimeout(250);
s = await state();
check('FORTIFY country cooldown after shield drops', s.fortifies === 1 && s.fortified === null,
  `fortifies=${s.fortifies}`);
const argBefore = s.countries.ARG.soldiers;
s = await gift('Ari', 999, x => x.bountyClaims === 1, 'bounty claim');
check('stealing leader capital pays BOUNTY +15 (missile 5 + guerrilla 3 + bounty 15)',
  s.bountyClaims === 1 && s.bountyPaid === 15 && s.lastBounty.by === 'ARG' &&
  s.lastBounty.from === 'BRA' && s.countries.BRA.regions === 3 && s.countries.ARG.regions === argRegionsBefore + 1 &&
  s.countries.ARG.soldiers === argBefore + 23,
  `ARG soldiers ${argBefore}->${s.countries.ARG.soldiers} last=${JSON.stringify(s.lastBounty)}`);

// ---- 4) PEACE ceasefire vote, blocks, compensation, cooldown ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
for (let i = 1; i <= 4; i++) await comment('Pax' + i, 'PEACE');
await page.waitForTimeout(250);
s = await state();
check('PEACE votes tally distinct viewers', s.peaceVotes === 4 && s.ceasefireActive === false,
  `votes=${s.peaceVotes}`);
await comment('Pax1', 'PEACE');
await page.waitForTimeout(200);
s = await state();
check('repeat PEACE from same viewer does not double-count', s.peaceVotes === 4,
  `votes=${s.peaceVotes}`);
await comment('Pax5', 'PEACE');
await page.waitForTimeout(250);
s = await state();
check('5th PEACE vote triggers CEASEFIRE', s.ceasefireActive === true && s.ceasefires === 1 &&
  s.peaceVotes === 0 && s.ceasefireLeftMs > 10000, `leftMs=${s.ceasefireLeftMs}`);
await comment('Sue', 'Spain');
s = await gift('Sue', 199, x => x.countries.ESP.soldiers >= 11, 'tank in ceasefire');
check('tank push blocked by ceasefire, soldiers still recruit',
  s.countries.ESP.regions === 1 && s.ceasefireBlocks >= 1 && s.countries.ESP.tanks === 1,
  `ESP regions=${s.countries.ESP.regions} blocks=${s.ceasefireBlocks} soldiers=${s.countries.ESP.soldiers}`);
const espBefore = s.countries.ESP.soldiers;
s = await gift('Sue', 999, x => x.countries.ESP.soldiers === espBefore + 20, 'missile compensation');
check('missile in ceasefire converts to +5+15 recruits, no capture',
  s.countries.ESP.regions === 1 && s.countries.ESP.soldiers === espBefore + 20,
  `ESP soldiers ${espBefore}->${s.countries.ESP.soldiers}`);
s = await until(x => x.ceasefireActive === false, 'ceasefire expiry', 30000);
check('ceasefire expires on its own', s.ceasefireActive === false, `ceasefires=${s.ceasefires}`);
for (let i = 1; i <= 5; i++) await comment('Pax' + i, 'PEACE');
await page.waitForTimeout(300);
s = await state();
check('PEACE cooldown blocks instant re-trigger', s.ceasefireActive === false && s.ceasefires === 1,
  `ceasefires=${s.ceasefires} votes=${s.peaceVotes}`);

// ---- 5) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['Brazil', 'RALLY', 'Japan', 'FORTIFY', 'PEACE', 'USA', 'Atlantis', '🇫🇷', 'India', 'rally!'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'gift', name: 'Fan8', coins: 350 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2500);
s = await state();
const regionSum = Object.values(s.countries).reduce((a, c) => a + c.regions, 0);
const maxSoldiers = Math.max(...Object.values(s.countries).map(c => c.soldiers));
check('flood survived, caps hold, phase sane',
  s.phase === 'fight' && regionSum <= 24 && maxSoldiers <= 200 && s.totalGifts === 4,
  `phase=${s.phase} regionSum=${regionSum} maxSoldiers=${maxSoldiers} gifts=${s.totalGifts} bounty=${s.bountyLeader}/${s.bounty} ceasefire=${s.ceasefireActive}`);
await page.screenshot({ path: path.join(OUT, '008-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '008-phone.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-008: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
