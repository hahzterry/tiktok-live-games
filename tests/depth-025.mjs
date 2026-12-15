// Depth proof for 025-big-top-climb: node tests/depth-025.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BOUNCE trampoline 60+ springs +2 drums / 100 pops the
// drumskin, LEAP/CREEP pace vote, HUSH chaos vs ENCORE x3, NET x3 fall
// rescue, prize drum per 5 gifts, Circus Crew XP ranks), normal comments
// unchanged, 0 pageerrors, screenshots tests/screenshots/depth/025-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/025-big-top-climb/?sim=1`;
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

// ---- 1) idle defaults + one compact strip ----
let s = await state();
check('idle defaults: bounce 0, no votes/mode, no hush/net/prize/crew, applause 0',
  s.bounce === 0 && s.bounces === 0 && s.leapVotes === 0 && s.creepVotes === 0 && s.mode === null &&
  s.hushActive === false && s.net === null && s.prizePending === 0 && s.topCrew === null &&
  s.applause === 0 && s.hushCommands === 0 && s.musicPlaying === true && s.lives === 3,
  `bounce=${s.bounce} mode=${s.mode} applause=${s.applause}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#bt-course'), header: r('#bt-tent') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene (header not grown)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '025-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'great jump, keep going!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: +1 XP, +3 bounce, no mode change',
  s.crew.Ava.xp === 1 && s.bounce === 3 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} bounce=${s.bounce}`);
await comment('Ben', 'BOUNCE'); // bounce under 60
await comment('Cleo', 'ENCORE'); // no hush active
await comment('Dan', 'NET');    // nobody fallen
await comment('Eve', 'PRIZE');  // no prize pending
await page.waitForTimeout(400);
s = await state();
check('BOUNCE/ENCORE/NET/PRIZE with nothing active: no-op, no XP, bounce untouched',
  s.bounces === 0 && s.encoreWins === 0 && s.netSaves === 0 && s.prizesClaimed === 0 &&
  s.bounce === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `bounces=${s.bounces} bounce=${s.bounce}`);
await comment('Finn', 'bounce please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"bounce please" is not a command: normal comment, bounce 6',
  s.bounce === 6 && s.crew.Finn.xp === 1, `bounce=${s.bounce}`);

// ---- 3) LEAP/CREEP pace vote (switchable, tie = normal) ----
await reset();
await comment('Ava', 'LEAP');
await comment('Ben', 'leap'); // case-insensitive
await comment('Cleo', 'CREEP');
await page.waitForTimeout(1400); // LEAP daring trickles applause
s = await state();
check('LEAP leading 2-1: mode=leap, applause trickles, voters +2 XP',
  s.mode === 'leap' && s.leapVotes === 2 && s.creepVotes === 1 && s.applause >= 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.leapVotes}-${s.creepVotes} applause=${s.applause}`);
await comment('Ben', 'CREEP'); // switch sides
await page.waitForTimeout(400);
s = await state();
check('switching flips it 1-2: mode=creep, no double XP for the switch',
  s.mode === 'creep' && s.leapVotes === 1 && s.creepVotes === 2 && s.crew.Ben.xp === 2,
  `mode=${s.mode} votes=${s.leapVotes}-${s.creepVotes}`);

// ---- 4) bounce vs clown economy: stop/restart gifts, prize at 5th, BOUNCE, pop ----
await reset();
s = await gift('Zoe', 199); // medium: stops music, +4 bounce, chaos tally
check('medium gift: music stopped, clown out, +4 bounce, Zoe is chaos leader',
  s.musicPlaying === false && s.clownActive === true && s.bounce === 4 &&
  s.topChaos && s.topChaos.name === 'Zoe',
  `playing=${s.musicPlaying} bounce=${s.bounce} chaos=${JSON.stringify(s.topChaos)}`);
s = await gift('Yara', 10); // any gift while stopped restarts, +8 bounce
check('small gift while stopped: band restarts, bounce 12',
  s.musicPlaying === true && s.clownActive === false && s.bounce === 12,
  `playing=${s.musicPlaying} bounce=${s.bounce}`);
for (let i = 1; i <= 3; i++) s = await gift('Gifter' + i, 10); // +8 each, gifts 3-5
check('5th gift drops the prize drum, bounce 36',
  s.prizePending === 1 && s.bounce === 36 && s.totalGifts === 5,
  `prize=${s.prizePending} bounce=${s.bounce} gifts=${s.totalGifts}`);
await emit([{ type: 'follow', name: 'Omar' }]); // +8 bounce
await page.waitForTimeout(400);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // batch: +25 bounce
await page.waitForTimeout(1400);
s = await state();
check('bounce charged to 69 (gifts 36 + follow 8 + likes 25), Omar +5 XP',
  s.bounce === 69 && s.crew.Omar.xp === 5,
  `bounce=${s.bounce}`);
const stripDom = await page.evaluate(() => ({
  bounce: document.getElementById('d-bounce').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('bt-cta').textContent,
}));
check('strip DOM shows BOUNCE READY/vote/prize/rank, CTA teaches commands',
  /BOUNCE 69!/.test(stripDom.bounce) && /LEAP 0/.test(stripDom.vote) &&
  /PRIZE/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /BOUNCE/.test(stripDom.cta) && /NET/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '025-feature.png') });
await comment('Uma', 'BOUNCE');
await page.waitForTimeout(400);
s = await state();
check('BOUNCE at 69: springs +2 drums, charge spent, Uma promoted Juggler (10 XP)',
  s.bounces === 1 && s.drumIndex === 2 && s.bounce === 0 && s.applause >= 10 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `bounces=${s.bounces} drum=${s.drumIndex} applause=${s.applause} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Uma', 'PRIZE');
await page.waitForTimeout(400);
s = await state();
check('PRIZE claims: lives full so +50 applause, +30 bounce, Uma Acrobat (25 XP)',
  s.prizesClaimed === 1 && s.prizePending === 0 && s.bounce === 30 &&
  s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2 && s.applause >= 60,
  `claimed=${s.prizesClaimed} bounce=${s.bounce} applause=${s.applause} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'PRIZE'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second PRIZE is a no-op', s.prizesClaimed === 1 && !s.crew.Vic, `claimed=${s.prizesClaimed}`);
// overcharge: likes 25+25 (bounce 80), comments 7x3 -> 101 pops the drumskin
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300);
for (let i = 1; i <= 7; i++) await comment('P' + i, 'pump it ' + i);
await page.waitForTimeout(500);
s = await state();
check('bounce hitting 100 unspent: DRUMSKIN POP, bounce 0, knocked back a drum',
  s.pops === 1 && s.bounce === 0 && s.drumIndex === 1,
  `pops=${s.pops} bounce=${s.bounce} drum=${s.drumIndex}`);

// ---- 5) HUSH chaos vs ENCORE x3 ----
await reset();
await comment('Ava', 'warm up the band'); // bounce 3
s = await gift('Gifter1', 10);            // bounce 11, meter 2
await comment('Chaos1', 'HUSH');
await page.waitForTimeout(300);
s = await state();
check('HUSH shushes band: bounce drained to 0, meter wiped, chaos tally up',
  s.hushActive === true && s.bounce === 0 && s.musicMeter === 0 &&
  s.hushCommands === 1 && s.topChaos.name === 'Chaos1',
  `hush=${s.hushActive} bounce=${s.bounce} meter=${s.musicMeter}`);
await comment('Chaos2', 'HUSH'); // 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second HUSH inside cooldown is a no-op', s.hushCommands === 1, `hushCmds=${s.hushCommands}`);
await comment('E1', 'ENCORE');
await comment('E2', 'ENCORE');
await comment('E2', 'ENCORE'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('ENCORE x2 distinct (duplicate ignored): still hushed at 2/3',
  s.encore === 2 && s.encoreWins === 0 && s.hushActive === true,
  `encore=${s.encore} hush=${s.hushActive}`);
await comment('E3', 'ENCORE');
await page.waitForTimeout(400);
s = await state();
check('3rd ENCORE roars back: hush broken, +30 bounce, +20 meter, encore crew +5 XP',
  s.encoreWins === 1 && s.hushActive === false && s.encore === 0 &&
  s.bounce === 30 && s.musicMeter === 20 && s.crew.E1.xp === 5 && s.applause >= 15,
  `wins=${s.encoreWins} bounce=${s.bounce} meter=${s.musicMeter} applause=${s.applause}`);

// ---- 6) NET x3 comeback after the clown catches the player ----
await reset();
s = await gift('Noah', 199); // stops the music, clown countdown ~8s
check('clown countdown running before the catch',
  s.clownActive === true && s.musicPlaying === false && s.lives === 3,
  `clown=${s.clownActive} lives=${s.lives}`);
await page.waitForFunction(() => window.__tiklive.state().falls >= 1, null, { timeout: 15000 });
s = await state();
check('clown caught them: life lost, NET window open at 0/3, band resumes',
  s.falls === 1 && s.lives === 2 && s.net === 0 && s.musicPlaying === true,
  `falls=${s.falls} lives=${s.lives} net=${s.net} drum=${s.drumIndex}`);
await page.screenshot({ path: path.join(OUT, '025-fall.png') });
await comment('W1', 'NET');
await comment('W2', 'NET');
await comment('W2', 'NET'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('NET x2 distinct: still down a life at 2/3 (window extended)',
  s.lives === 2 && s.net === 2, `lives=${s.lives} net=${s.net}`);
await comment('W3', 'NET');
await page.waitForTimeout(500);
s = await state();
check('3rd NET hauls them back: life + drum restored, +20 applause, net crew +10 XP',
  s.netSaves === 1 && s.net === null && s.lives === 3 && s.drumIndex === 1 &&
  s.applause >= 20 && s.crew.W1.xp === 10,
  `saves=${s.netSaves} lives=${s.lives} drum=${s.drumIndex} applause=${s.applause}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['great jump!', 'LEAP', 'CREEP', 'BOUNCE', 'bounce please', 'HUSH', 'ENCORE', 'NET', 'PRIZE', 'music!'];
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
  s.totalGifts === 3 && s.bounce < 100 && s.lives <= 3 &&
  Object.keys(s.crew).length >= 10 && s.drumIndex < s.drumsTotal,
  `gifts=${s.totalGifts} bounce=${s.bounce} lives=${s.lives} crew=${Object.keys(s.crew).length} mode=${s.mode} pops=${s.pops}`);
await page.screenshot({ path: path.join(OUT, '025-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '025-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-025: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
