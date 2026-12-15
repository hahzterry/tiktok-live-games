// Depth proof for 038-missile-war: node tests/depth-038.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ARSENAL meter 60+ SALVO mega-missile / 100 magazine
// BACKFIRE on the pusher's castle, SIEGE/BLITZ doctrine vote 3-to-switch,
// periodic EMBER STORM vs SHIELD x3, REBUILD x3 comeback heal for a castle
// trailing 250+, GOLDEN WARHEAD every 5 gifts, War Crew XP ranks persisted
// in localStorage), normal comments/joins unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/038-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/038-missile-war/?sim=1`;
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
  await page.waitForTimeout(260);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
// projectiles fly 1100ms of game time, but headless CPU load stretches that;
// poll until the sky is clear instead of guessing a wall-clock wait
const settle = async () => {
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(250);
    const st = await state();
    if (st.projectiles === 0) return st;
  }
  return state();
};

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1189px) ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no storm/rebuild/warhead/crew, periodic storm armed',
  s.charge === 0 && s.salvos === 0 && s.siegeVotes === 0 && s.blitzVotes === 0 && s.mode === null &&
  s.warheadsPending === 0 && s.rebuild === null && s.topCrew === null && s.storms === 0 &&
  s.stormInMs > 0 && s.stormInMs <= 45000 && s.hp.red === 1000 && s.hp.blue === 1000,
  `charge=${s.charge} mode=${s.mode} stormInMs=${s.stormInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#mw-header'), hero: r('.p2-hero'), scene: r('#mw-canvas-wrap'),
    cta: document.getElementById('mw-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=1189px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 1189,
  JSON.stringify(rects));
check('rotating prompt teaches SALVO/SHIELD', /SALVO/.test(rects.cta) && /SHIELD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '038-idle.png') });

// ---- 2) normal join/comment/like unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'RED');
await comment('Ben', 'hello castle');
await page.waitForTimeout(300);
s = await state();
check('RED join + normal comment: Ava red, +1 XP each, charge 6, HP untouched',
  s.redMembers === 1 && s.blueMembers === 0 && s.crew.Ava.xp === 1 && s.crew.Ben.xp === 1 &&
  s.charge === 6 && s.hp.red === 1000 && s.hp.blue === 1000,
  `charge=${s.charge} red=${s.redMembers}`);
await comment('Cleo', 'SALVO');    // charge under 60
await comment('Dan', 'SHIELD');    // no storm
await comment('Eve', 'REBUILD');   // nobody trailing
await comment('Finn', 'WARHEAD');  // no warhead pending
await page.waitForTimeout(300);
s = await state();
check('SALVO/SHIELD/REBUILD/WARHEAD with nothing active: no-op, no XP, charge untouched',
  s.salvos === 0 && s.shieldWins === 0 && s.rebuildSaves === 0 && s.warheadsClaimed === 0 &&
  s.charge === 6 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `salvos=${s.salvos} charge=${s.charge}`);
await comment('Gus', 'salvo please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"salvo please" is not a command: normal comment, charge 9',
  s.charge === 9 && s.crew.Gus.xp === 1, `charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 10 }]); // +1 charge, 5-dmg missile
await emit([{ type: 'like', name: 'Ava', count: 10 }]); // rate-limited missile, still +1 charge
s = await settle();
check('likes: one missile lands (blue 995), second rate-limited, charge 11',
  s.hp.blue === 995 && s.missilesFired === 1 && s.missilesBlocked >= 1 && s.charge === 11,
  `blue=${s.hp.blue} fired=${s.missilesFired} blocked=${s.missilesBlocked} charge=${s.charge}`);

// ---- 3) SIEGE/BLITZ vote: 3 votes switch, ballot resets; BLITZ taps +60%, SIEGE shells +25% ----
await reset();
await comment('Ava', 'SIEGE');
await comment('Ben', 'siege'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('SIEGE x2: no doctrine yet, voters +2 XP',
  s.mode === null && s.siegeVotes === 2 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.siegeVotes}-${s.blitzVotes}`);
await comment('Cleo', 'BLITZ');
await comment('Cleo', 'SIEGE'); // switch sides -> 3rd SIEGE vote
await page.waitForTimeout(300);
s = await state();
check('3rd SIEGE vote switches doctrine, ballot resets, switch earns no double XP',
  s.mode === 'siege' && s.siegeVotes === 0 && s.blitzVotes === 0 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.siegeVotes}-${s.blitzVotes}`);
await comment('Dave', 'BLITZ');
await comment('Eve', 'BLITZ');
await page.waitForTimeout(300);
s = await state();
check('BLITZ x2 against SIEGE: doctrine holds', s.mode === 'siege' && s.blitzVotes === 2,
  `mode=${s.mode} blitz=${s.blitzVotes}`);
await comment('Finn', 'BLITZ');
await page.waitForTimeout(300);
s = await state();
check('3rd BLITZ vote switches doctrine to blitz', s.mode === 'blitz' && s.blitzVotes === 0,
  `mode=${s.mode}`);
await comment('Gus', 'BLITZ');
await comment('Gus', 'BLITZ'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.blitzVotes === 1 && s.crew.Gus.xp === 2,
  `blitz=${s.blitzVotes}`);
await comment('Hank', 'RED'); // charge 3
await emit([{ type: 'like', name: 'Hank', count: 10 }]); // charge 4, BLITZ tap 5 -> 8
s = await settle();
check('BLITZ mode: tap missile deals 8 (blue 992)',
  s.mode === 'blitz' && s.hp.blue === 992 && s.charge === 4,
  `blue=${s.hp.blue} charge=${s.charge}`);
await comment('Ivy', 'SIEGE');
await comment('Jay', 'SIEGE');
await comment('Kim', 'SIEGE'); // back to siege
s = await gift('Hank', 10); // small bomb 50 -> 63 under SIEGE, charge 12
s = await settle();
check('SIEGE mode: gift bomb deals 63 (blue 929), charge 12',
  s.mode === 'siege' && s.hp.blue === 929 && s.charge === 12 && s.totalGifts === 1,
  `blue=${s.hp.blue} charge=${s.charge}`);

// ---- 4) arsenal: charge to 69, SALVO pays meter damage; 100 backfires; WARHEAD at 5th gift; REBUILD comeback ----
await reset();
await comment('Ava', 'RED');
await comment('Liam', 'BLUE'); // charge 6
s = await gift('Zoe', 199); // medium: +8 XP, +12 charge, auto-joins RED, super 150 -> blue
check('medium gift: +12 charge (18), Zoe +8 XP, no warhead yet',
  s.charge === 18 && s.crew.Zoe.xp === 8 && s.warheadsPending === 0,
  `charge=${s.charge} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small bombs, +8 charge each
await emit([{ type: 'follow', name: 'Omar' }]); // +8 charge, +5 XP, reinforcement 25 -> blue
await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 190 }]); // +19 charge, auto-joins BLUE, missile 5 -> red
s = await settle();
check('charge 69 (comments 6 + medium 12 + smalls 24 + follow 8 + likes 19), HP red 895 / blue 775',
  s.charge === 69 && s.totalGifts === 4 && s.crew.Omar.xp === 5 &&
  s.hp.red === 895 && s.hp.blue === 775 && s.rebuild === null,
  `charge=${s.charge} hp=${s.hp.red}/${s.hp.blue} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SALVO READY/vote/warhead progress/rank',
  /SALVO 69!/.test(stripDom.charge) && /SIEGE 0/.test(stripDom.vote) &&
  /warhead 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '038-feature.png') });
await comment('Uma', 'SALVO'); // auto-joins RED (tie -> smaller), 69-dmg mega-missile -> blue
s = await settle();
check('SALVO at 69: blue 775-69=706, charge spent, Uma promoted Gunner (10 XP)',
  s.salvos === 1 && s.charge === 0 && s.hp.blue === 706 && s.hp.red === 895 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `blue=${s.hp.blue} charge=${s.charge} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge in one synchronous batch: Maya (BLUE) likes 25x4 = 100, only the
// first missile fires (tap cooldown), the 4th like blows BLUE's own magazine
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
]);
s = await state();
check('charge hitting 100 unspent: BACKFIRE, charge 0, pusher castle blue 706-40=666',
  s.backfires === 1 && s.charge === 0 && s.hp.blue === 666 && s.hp.red === 895,
  `backfires=${s.backfires} hp=${s.hp.red}/${s.hp.blue}`);
s = await settle(); // Maya's one missile lands on red
check('backfire batch fired exactly one tap missile (red 890)',
  s.hp.red === 890 && s.hp.blue === 666, `hp=${s.hp.red}/${s.hp.blue}`);
s = await gift('Vic', 10); // 5th gift: GOLDEN WARHEAD vaulted; Vic auto-joins BLUE, bomb 50 -> red
s = await settle();
check('5th gift vaults GOLDEN WARHEAD, bomb lands (red 840), charge 8',
  s.warheadsPending === 1 && s.totalGifts === 5 && s.hp.red === 840 && s.charge === 8,
  `pending=${s.warheadsPending} red=${s.hp.red} charge=${s.charge}`);
await comment('Vic', 'WARHEAD'); // BLUE launches 120 -> red
s = await settle();
check('WARHEAD claims golden missile: red 840-120=720, Vic 20 XP',
  s.warheadsClaimed === 1 && s.warheadsPending === 0 && s.hp.red === 720 && s.crew.Vic.xp === 20,
  `claimed=${s.warheadsClaimed} red=${s.hp.red}`);
await comment('Vic', 'WARHEAD'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second WARHEAD is a no-op', s.warheadsClaimed === 1 && s.crew.Vic.xp === 20,
  `claimed=${s.warheadsClaimed}`);
// REBUILD comeback: Ava (RED) nukes blue 666-400=266, trailing by 454
s = await gift('Ava', 999); // large: +20 XP, +18 charge (26), nuke -> blue, fallout on blue
s = await settle();
check('nuke drops blue to 266, REBUILD opens for blue, Ava 21 XP',
  s.hp.blue === 266 && s.hp.red === 720 && s.rebuild === 0 && s.rebuildTeam === 'blue' &&
  s.crew.Ava.xp === 21 && s.charge === 26,
  `hp=${s.hp.red}/${s.hp.blue} rebuild=${s.rebuild} team=${s.rebuildTeam}`);
await comment('W1', 'REBUILD');
await comment('W2', 'REBUILD');
await comment('W2', 'REBUILD'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('REBUILD x2 distinct (duplicate ignored): still open at 2/3',
  s.rebuild === 2 && s.rebuildSaves === 0, `rebuild=${s.rebuild}`);
await comment('W3', 'REBUILD');
await page.waitForTimeout(300);
s = await state();
check('3rd REBUILD raises blue walls +150 (416), crew +10 XP, comeback spent',
  s.rebuildSaves === 1 && s.rebuild === null && s.hp.blue === 416 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.rebuildSaves} blue=${s.hp.blue}`);
await comment('W4', 'REBUILD'); // once per match
await page.waitForTimeout(300);
s = await state();
check('REBUILD after the save is a no-op', s.rebuildSaves === 1 && !s.crew.W4,
  `saves=${s.rebuildSaves}`);

// ---- 5) EMBER STORM hazard vs SHIELD x3 ----
await comment('Chaos1', 'STORM');
await page.waitForTimeout(300);
s = await state();
check('STORM sweeps the valley: hazard on, SHIELD open, storm-caller tally up',
  s.stormActive === true && s.storms === 1 && s.shield === 0 && s.topStormCaller.name === 'Chaos1',
  `storms=${s.storms} shield=${s.shield}`);
await comment('Chaos2', 'STORM'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second STORM inside cooldown is a no-op', s.storms === 1, `storms=${s.storms}`);
await emit([{ type: 'like', name: 'Ava', count: 10 }]); // RED tap halved by storm: 5 -> 3
s = await settle();
check('storm halves tap damage (blue 416-3=413), charge 27',
  s.hp.blue === 413 && s.charge === 27 && s.stormActive === true,
  `blue=${s.hp.blue} charge=${s.charge}`);
await comment('L1', 'SHIELD');
await comment('L2', 'SHIELD');
await comment('L2', 'SHIELD'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SHIELD x2 distinct (duplicate ignored): storm still on at 2/3',
  s.shield === 2 && s.shieldWins === 0 && s.stormActive === true,
  `shield=${s.shield} active=${s.stormActive}`);
await comment('L3', 'SHIELD');
await page.waitForTimeout(300);
s = await state();
check('3rd SHIELD breaks the storm, shield crew +5 XP',
  s.shieldWins === 1 && s.shield === 0 && s.stormActive === false && s.crew.L1.xp === 5,
  `wins=${s.shieldWins}`);

// ---- 6) War Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 21 XP on top), charge/HP fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 21 && s.charge === 0 &&
  s.hp.red === 1000 && s.hp.blue === 1000,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('038-missile-war-war-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) flood ----
const flood = [];
const texts = ['hello castle', 'RED', 'BLUE', 'SIEGE', 'BLITZ', 'SALVO', 'SHIELD', 'STORM', 'WARHEAD', 'REBUILD'];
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
await page.waitForTimeout(2400);
s = await state();
check('flood survived, caps hold, depth state sane (charge 94, no backfire, storm shielded 1/3)',
  s.totalGifts === 3 && s.charge === 94 && s.backfires === 0 && s.salvos === 0 &&
  s.warheadsPending === 0 && s.mode === null && s.siegeVotes === 2 && s.blitzVotes === 2 &&
  s.storms === 1 && s.shield === 1 && Object.keys(s.crew).length >= 10 && s.phase === 'battle',
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} hp=${s.hp.red}/${s.hp.blue} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '038-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '038-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-038: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
