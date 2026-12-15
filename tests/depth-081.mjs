// Depth proof for 081-moon-sweep: node tests/depth-081.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (POLISH charge claim 60-99 polish burst / 100 dust burst
// with 1-clean-patch floor, WIDE/DEEP first-to-3 sweep-style vote with real
// charge/burst effects, QUAKE x3 distinct vs SHELTER x3 + expiry re-dirtying
// swept ground, LIFT x3 comeback for the trailing astronaut, GOLDEN BROOM
// every 5 gifts gold+shield, Lunar Crew XP ranks persisted in localStorage),
// normal MOON/sweep/gift/like/share/follow flow unchanged, sector rollover
// re-arming LIFT while charge/crew persist, 0 pageerrors, screenshots
// tests/screenshots/depth/081-*.png. Sector is 48 patches; sections reset
// first and robot sections assert clean >= (robot ticks are phase-timed).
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
const URL1 = `http://127.0.0.1:${port}/games/081-moon-sweep/?sim=1`;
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
const astro = (s, n) => s.astronauts.find(a => a.name === n);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no devil/lift/broom/shield/crew, periodic devil armed, sector 1 sweeping',
  s.charge === 0 && s.polishClaims === 0 && s.wideVotes === 0 && s.deepVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.lift === null && s.shield === false && s.quakeVotes === 0 &&
  s.topCrew === null && s.sector === 1 && s.phase === 'sweeping' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} sector=${s.sector}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ms-header'),
    scene: r('#ms-scene'), cta: document.getElementById('ms-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk, baseline 1006)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005,
  JSON.stringify(rects));
check('CTA teaches POLISH/SHELTER/BROOM', /POLISH/.test(rects.cta) && /SHELTER/.test(rects.cta) && /BROOM/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '081-idle.png') });

// ---- 2) normal land/sweep/gift/like/share/follow unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'SHELTER' }, { type: 'comment', name: 'Dan', text: 'LIFT' },
  { type: 'comment', name: 'Eve', text: 'BROOM' }]); // nothing active; any-comment still lands them
s = await state();
check('SHELTER/LIFT/BROOM with nothing active: no-op, no XP, charge untouched, landed, nothing swept',
  s.shelterWins === 0 && s.liftWins === 0 && s.broomClaims === 0 && s.charge === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && s.astronauts.length === 3 && s.cleanCells === 0,
  `charge=${s.charge} astronauts=${s.astronauts.length} clean=${s.cleanCells}`);
await comment('Hank', 'polish please'); // exact-word only: plain chat landing + charge
s = await state();
check('"polish please" is not a command: charge 3, Hank 1 XP, no claim, Hank landed and swept 2',
  s.charge === 3 && s.polishClaims === 0 && s.crew.Hank.xp === 1 && astro(s, 'Hank').swept === 2 && s.cleanCells === 2,
  `charge=${s.charge} clean=${s.cleanCells}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'moon' }, { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'sweep sweep!' }, { type: 'comment', name: 'Noah', text: 'moon' }]);
s = await state();
check('landings by MOON/ME/plain: 4 astronauts, clean 8, charge 12 (chat charge), Ava 1 XP',
  s.astronauts.length === 4 && s.cleanCells === 8 && s.charge === 12 && s.crew.Ava.xp === 1,
  `astronauts=${s.astronauts.length} clean=${s.cleanCells} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 20 }]); // broom power batch, charge +1
await comment('Ethan', 'powered brooms!'); // powered landing sweep x2
s = await state();
check('likes power brooms: powered, charge 13->16, Ethan powered sweep cleans 4 (clean 12)',
  s.broomsPowered === true && s.charge === 16 && astro(s, 'Ethan').swept === 4 && s.cleanCells === 12,
  `charge=${s.charge} clean=${s.cleanCells}`);
s = await gift('Ava', 10);    // small: turbo broom, charge +6, sweep 4
s = await gift('Noah', 999);  // large: black hole 10, charge +14
await emit([{ type: 'share', name: 'Liam' }]);  // crate, charge +5
await emit([{ type: 'follow', name: 'Ethan' }]); // gold visor, charge +5
s = await gift('Maya', 199);  // medium: robot strip 6, charge +10 (last: robot ticks after)
check('gifts/share/follow unchanged: charge 56, clean >=40, Ethan gold, Ava turbo, 1 robot, totals right',
  s.charge === 56 && s.cleanCells >= 40 && astro(s, 'Ethan').gold === true &&
  astro(s, 'Ava').turbo === true && s.robots.length === 1 &&
  s.totalGifts === 3 && s.totalShares === 1 && s.totalFollows === 1 && s.blackHoles === 1,
  `charge=${s.charge} clean=${s.cleanCells} robots=${s.robots.length}`);

// ---- 3) WIDE/DEEP sweep-style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WIDE' },
  { type: 'comment', name: 'Ben', text: 'deep' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'WIDE' }]);
s = await state();
check('WIDE leading 2-1 but under 3: no style yet, voters +2 XP, charge untouched, nothing swept',
  s.mode === null && s.wideVotes === 2 && s.deepVotes === 1 && s.crew.Ava.xp === 2 && s.charge === 0 && s.cleanCells === 0,
  `mode=${s.mode} votes=${s.wideVotes}-${s.deepVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DEEP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DEEP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.wideVotes === 1 && s.deepVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.wideVotes}-${s.deepVotes}`);
await comment('Dave', 'DEEP'); // third deep vote
s = await state();
check('first to 3: DEEP style for ~45s, votes reset',
  s.mode === 'deep' && s.wideVotes === 0 && s.deepVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // deep: like charge double +20
s = await state();
check('DEEP effect: 200 likes charge double (+20)', s.charge === 20, `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'WIDE' },
  { type: 'comment', name: 'Jack', text: 'WIDE' }, { type: 'comment', name: 'Kim', text: 'WIDE' }]);
s = await state();
check('fresh vote first to 3: WIDE style replaces DEEP', s.mode === 'wide' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // wide: share charge double +10, powered crate sweep 4
s = await state();
check('WIDE effect: share charges double (20->30), Eve 3 XP, clean 4', s.charge === 30 && s.crew.Eve.xp === 3 && s.cleanCells === 4,
  `charge=${s.charge} clean=${s.cleanCells}`);
await emit([{ type: 'follow', name: 'Finn' }]); // wide: follow charge double +10, gold landing sweep 4
s = await state();
check('WIDE effect: follow charges double (30->40), Finn gold, clean 8', s.charge === 40 && astro(s, 'Finn').gold === true && s.cleanCells === 8,
  `charge=${s.charge} clean=${s.cleanCells}`);
await emit([{ type: 'like', name: 'Grace', count: 400 }]); // wide: likes NOT doubled, +20 = 60
await comment('Vic', 'POLISH'); // wide polish burst sweeps 9
s = await state();
check('WIDE effect: POLISH burst at 60 sweeps 9 (clean 8->17), charge spent, Vic 10 XP + turbo',
  s.polishClaims === 1 && s.charge === 0 && astro(s, 'Vic').swept === 9 && s.cleanCells === 17 &&
  s.crew.Vic.xp === 10 && astro(s, 'Vic').turbo === true,
  `claims=${s.polishClaims} clean=${s.cleanCells} vic=${JSON.stringify(astro(s, 'Vic'))}`);

// ---- 4) POLISH pumps then burst-claims at 60+ (DEEP turbo 30s); GOLDEN BROOM at 5th gift ----
await reset();
await emit(['Dee1', 'Dee2', 'Dee3'].map(name => ({ type: 'comment', name, text: 'DEEP' })));
await comment('Mia', 'POLISH'); // under 60: pumps charge +6, no XP
s = await state();
check('POLISH under 60 pumps charge: 6, no claim, no XP, Mia landed, DEEP style on',
  s.charge === 6 && s.polishClaims === 0 && !s.crew.Mia && !!astro(s, 'Mia') && s.mode === 'deep',
  `charge=${s.charge} mode=${s.mode}`);
for (const n of ['Ava', 'Liam', 'Noah', 'Ethan']) s = await gift(n, 10); // charge 12/18/24/30, gifts 1-4, clean 16
check('charge charged to 30 (pump+gifts), clean 16, no golden broom yet',
  s.charge === 30 && s.giftsSeen === 4 && s.goldenPending === 0 && s.cleanCells === 16,
  `charge=${s.charge} clean=${s.cleanCells}`);
s = await gift('Ruby', 10); // 5th gift: golden broom drops, charge 36, clean 20
check('5th gift: GOLDEN BROOM pending, charge 36, clean 20',
  s.goldenPending === 1 && s.charge === 36 && s.cleanCells === 20, `golden=${s.goldenPending} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // deep: charge +20 = 56, brooms powered
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // charge 66, powered sweeps clean 28
await comment('Heidi', 'hello moon'); // plain chat charge +3 = 69, powered landing sweep clean 32
s = await state();
check('likes(deep)/share/follow/chat charge to 69 (POLISH window), clean 32',
  s.charge === 69 && s.cleanCells === 32, `charge=${s.charge} clean=${s.cleanCells}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows POLISH ready/vote/broom/rank',
  /POLISH 69/.test(stripDom.charge) && /WIDE 0/.test(stripDom.vote) &&
  /BROOM/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '081-feature.png') });
await comment('Vic', 'POLISH'); // polish burst: charge spent, sweeps 6, DEEP turbo 30s, Vic 10 XP
s = await state();
check('POLISH at 69: burst sweeps 6 (clean 32->38), charge spent, DEEP turbo ~30s, Vic 10 XP',
  s.polishClaims === 1 && s.charge === 0 && astro(s, 'Vic').swept === 6 && s.cleanCells === 38 &&
  astro(s, 'Vic').turboMsLeft > 25000 && s.crew.Vic.xp === 10,
  `claims=${s.polishClaims} clean=${s.cleanCells} turboMs=${astro(s, 'Vic').turboMsLeft}`);
await comment('Vic', 'BROOM'); // claims golden broom: gold, shield, sweeps 4
s = await state();
check('BROOM claims golden broom: shield up, Vic gold, sweeps 4 (clean 42), Vic 25 XP Moonwalker on top',
  s.broomClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  astro(s, 'Vic').gold === true && astro(s, 'Vic').swept === 10 && s.cleanCells === 42 &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.broomClaims} clean=${s.cleanCells} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) QUAKE x3 distinct vs SHELTER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // charge 6, clean 4
await emit([{ type: 'comment', name: 'Chaos1', text: 'QUAKE' },
  { type: 'comment', name: 'Chaos2', text: 'QUAKE' },
  { type: 'comment', name: 'Chaos1', text: 'QUAKE' }]); // duplicate chanter
s = await state();
check('QUAKE x2 distinct (duplicate ignored): chant at 2/3, no dust devil yet',
  s.quakeVotes === 2 && s.hazards === 0 && s.hazardActive === false, `quake=${s.quakeVotes}`);
await comment('Chaos3', 'QUAKE'); // 3rd distinct chanter summons it
s = await state();
check('3rd QUAKE summons the dust devil: hazard on, SHELTER open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.shelter === 0 && s.quakeVotes === 0,
  `hazards=${s.hazards} shelter=${s.shelter}`);
await comment('Chaos4', 'QUAKE'); // active / 20s cooldown
s = await state();
check('QUAKE inside cooldown is a no-op', s.hazards === 1 && s.quakeVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): devil still coming at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.hazardActive === true, `shelter=${s.shelter}`);
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER rides out the devil: +10 charge, devil spent, shelterers +5 XP, clean untouched 4',
  s.shelterWins === 1 && s.shelter === null && s.hazardActive === false &&
  s.charge === 16 && s.crew.L1.xp === 5 && s.cleanCells === 4,
  `wins=${s.shelterWins} charge=${s.charge} clean=${s.cleanCells}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'QUAKE' })));
await page.waitForTimeout(700); // let HUD/strip/canvas settle inside the 8s window
await page.screenshot({ path: path.join(OUT, '081-hazard.png') });

// ---- 6) dust devil expiry penalty: re-dirties swept ground, 1-clean floor ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // charge 6, clean 4
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'QUAKE' })));
s = await state();
check('expiry setup: devil incoming, clean 4',
  s.hazardActive === true && s.shelter === 0 && s.cleanCells === 4, `clean=${s.cleanCells}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('devil expiry: rakes sector, clean 4->1 (5-cell penalty floored at 1 clean patch), devil spent',
  s.hazardWins === 1 && s.shelter === null && s.cleanCells === 1,
  `wins=${s.hazardWins} clean=${s.cleanCells}`);

// ---- 7) LIFT x3 trailing-astronaut comeback ----
await reset();
s = await gift('Ava', 999); // black hole: Ava swept 10, clean 10, charge 14
await comment('Liam', 'moon'); // Liam swept 2, clean 12, charge 17, gap 8
await emit([{ type: 'share', name: 'Ava' }]); // crate: Ava swept 12, clean 14, charge 22, gap 10
s = await pollUntil(x => x.lift !== null, 12);
check('trailing astronaut: LIFT opens for Liam (gap 10)',
  s.lift === 0 && s.liftTarget === 'Liam' && s.charge === 22 && astro(s, 'Ava').swept === 12,
  `lift=${s.lift} target=${s.liftTarget} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, { type: 'comment', name: 'W2', text: 'LIFT' }]); // duplicate
s = await state();
check('LIFT x2 distinct (duplicate ignored): still open at 2/3',
  s.lift === 2 && s.liftWins === 0, `lift=${s.lift}`);
await comment('W3', 'LIFT');
s = await state();
check('3rd LIFT boosts Liam: swept 2->8, clean 14->20, turbo on, comeback spent, lifters +10 XP',
  s.liftWins === 1 && s.lift === null && s.liftUsed === true &&
  astro(s, 'Liam').swept === 8 && s.cleanCells === 20 && astro(s, 'Liam').turbo === true &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.liftWins} liam=${JSON.stringify(astro(s, 'Liam'))} clean=${s.cleanCells}`);
await page.screenshot({ path: path.join(OUT, '081-comeback.png') });

// ---- 8) charge hitting 100 unspent: DUST BURST ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // charge 6, clean 4
await emit(Array.from({ length: 9 }, () => ({ type: 'like', name: 'Grace', count: 200 }))); // charge +90 = 96
await emit([{ type: 'like', name: 'Heidi', count: 40 }]); // charge +2 = 98
s = await state();
check('charge at 98 (POLISH-window edge), no burst yet, clean untouched 4',
  s.charge === 98 && s.overflows === 0 && s.cleanCells === 4, `charge=${s.charge} clean=${s.cleanCells}`);
await emit([{ type: 'like', name: 'Ivan', count: 40 }]); // charge +2 = 100 unspent -> dust burst
s = await state();
check('charge hitting 100 unspent: DUST BURST, charge spent, clean 4->1 (floor)',
  s.overflows === 1 && s.charge === 0 && s.cleanCells === 1,
  `overflows=${s.overflows} clean=${s.cleanCells}`);

// ---- 9) dust devil expiry absorbed by golden-broom shield ----
await reset();
await comment('Ruby', 'hello'); // charge 3, clean 2, Ruby 1 XP
for (let i = 0; i < 5; i++) s = await gift('Ruby', 10); // charge 33, broom pending, Ruby 26 XP, clean 22
await comment('Vic', 'BROOM'); // gold + shield, sweeps 4, clean 26
await comment('Nina', 'hello'); // charge 36, clean 28
s = await state();
check('shield setup: broom claimed, shield up, charge 36, clean 28, Ruby 26 XP',
  s.shield === true && s.broomClaims === 1 && s.charge === 36 && s.cleanCells === 28 && s.crew.Ruby.xp === 26,
  `charge=${s.charge} clean=${s.cleanCells} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'QUAKE' })));
s = await state();
check('dust devil incoming for shield test', s.hazardActive === true && s.shelter === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('devil expiry: golden shield absorbs it (shield spent, charge/clean untouched)',
  s.hazardWins === 1 && s.shelter === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.charge === 36 && s.cleanCells === 28,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge} clean=${s.cleanCells}`);

// ---- 10) Lunar Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Moonwalker on top), charge fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Moonwalker' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('081-moon-sweep-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) sector rollover re-arms LIFT; charge/crew persist ----
await reset();
s = await gift('Ava', 999); // Ava swept 10, clean 10, charge 14
await comment('Liam', 'moon'); // Liam swept 2, clean 12, charge 17
await emit([{ type: 'share', name: 'Ava' }]); // Ava swept 12, clean 14, charge 22, LIFT opens
s = await pollUntil(x => x.lift !== null, 12);
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'LIFT' }))); // spent; Liam swept 8, clean 20
s = await state();
check('sector-1 setup: LIFT spent for Liam, charge 22, clean 20',
  s.liftUsed === true && s.liftWins === 1 && s.charge === 22 && s.sector === 1 && s.cleanCells === 20,
  `used=${s.liftUsed} charge=${s.charge} clean=${s.cleanCells}`);
s = await gift('Noah', 999);  // charge 36, clean 30
s = await gift('Ethan', 999); // charge 50, clean 40
s = await gift('Maya', 999);  // charge 64, clean 48 -> celebration
check('sector completed: celebration, flag planted, charge 64 banked',
  s.phase === 'celebration' && s.flagsPlanted === 1 && s.charge === 64 && s.cleanCells === 48,
  `phase=${s.phase} flags=${s.flagsPlanted} charge=${s.charge}`);
s = await pollUntil(x => x.sector === 2 && x.phase === 'sweeping', 40); // 4.5s celebration
check('sector rollover: sector 2 fresh dust, LIFT re-armed, charge/crew persist (Ava 8 XP)',
  s.sector === 2 && s.phase === 'sweeping' && s.liftUsed === false &&
  s.charge === 64 && s.crew.Ava.xp === 8 && s.cleanCells === 0 && s.sectorsCompleted === 1,
  `sector=${s.sector} phase=${s.phase} charge=${s.charge} clean=${s.cleanCells}`);
s = await pollUntil(x => x.lift !== null, 12); // Ava 12 vs W-crew 0: gap still there
check('new sector: LIFT opens again for a trailing astronaut (not Ava)',
  s.lift === 0 && s.liftTarget !== null && s.liftTarget !== 'Ava',
  `lift=${s.lift} target=${s.liftTarget}`);
await comment('Vic', 'POLISH'); // banked charge still claimable in sector 2
s = await state();
check('banked charge claims in sector 2: POLISH burst sweeps 6, charge spent',
  s.polishClaims === 1 && s.charge === 0 && s.cleanCells === 6 && astro(s, 'Vic').swept === 6,
  `claims=${s.polishClaims} clean=${s.cleanCells}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['moon', 'hello', 'WIDE', 'DEEP', 'POLISH', 'QUAKE', 'SHELTER', 'LIFT', 'BROOM', 'me'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (charge 71, votes 2-2, QUAKE chant 2/3, 20 astronauts, 11 crew)',
  s.totalGifts === 3 && s.charge === 71 && s.polishClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.astronauts.length === 20 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.wideVotes === 2 && s.deepVotes === 2 &&
  s.hazards === 0 && s.quakeVotes === 2 && s.cleanCells >= 36,
  `gifts=${s.totalGifts} charge=${s.charge} astronauts=${s.astronauts.length} crew=${Object.keys(s.crew).length} mode=${s.mode} votes=${s.wideVotes}-${s.deepVotes} quake=${s.quakeVotes} clean=${s.cleanCells}`);
await page.screenshot({ path: path.join(OUT, '081-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '081-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-081: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
