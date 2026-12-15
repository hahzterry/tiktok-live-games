// Depth proof for 095-wall-breaker: node tests/depth-095.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (TNT-fuse BOOM claim 60-99 breaks 2 + shield / 100 dust
// collapse re-covers floored at 6 broken, DRILL/WRECK first-to-3 tool vote
// with treasure-first punches +25 chip and x1.5 splash, DUST STORM chant
// x3 vs MASK x3 + expiry vacuum jam, HEAVE x3 near-clear comeback surge
// re-armed per wall, GOLDEN PICK every 5 gifts +shield, Demolition Crew
// XP ranks persisted in localStorage), normal BREAK/VACUUM/gift-tier/
// like-impact/follow/share/join flow unchanged (depth words intercepted
// before BREAK/VACUUM and never join/sweep themselves; only a successful
// BOOM/PICK benefit joins the crew), 0 pageerrors, screenshots
// tests/screenshots/depth/095-*.png. Exact accounting uses sync before/after
// snapshots so auto-vacuum/auto-punch cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/095-wall-breaker/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'BOOM' }));
// charge to exactly 99 without BOOM claiming (>=60): 9 pumps 54 + 4 medium 40 + share 5
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'M1', coins: 199 }, { type: 'gift', name: pfx + 'M2', coins: 199 },
  { type: 'gift', name: pfx + 'M3', coins: 199 }, { type: 'gift', name: pfx + 'M4', coins: 199 },
  { type: 'share', name: pfx + 'Share' }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: wall 1, 24 standing, fuse 0, no votes/mode/storm/heave/pick/shield/XP, periodic storm armed',
  s.level === 1 && s.blocksStanding === 24 && s.charge === 0 && s.boomClaims === 0 &&
  s.drillVotes === 0 && s.wreckVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.heave === null && s.shield === false && s.chantVotes === 0 && s.topCrew === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.treasureHp === 40,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#wb-header'),
    scene: r('#wb-scene'), cta: document.getElementById('wb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 965 && rects.scene.height <= 967,
  JSON.stringify(rects));
check('CTA teaches BOOM/MASK/PICK', /BOOM/.test(rects.cta) && /MASK/.test(rects.cta) && /PICK/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '095-idle.png') });

// ---- 2) inactive depth words join/sweep nobody; BOOM pumps only ----
await reset();
await emit([{ type: 'gift', name: 'Mia', coins: 199 }]); // medium: 1 block, fuse +10
s = await pollUntil(st => st.pendingGifts === 0 && st.blocksStanding === 23, 24, 150);
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'MASK' },
  { type: 'comment', name: 'Dan', text: 'HEAVE' },
  { type: 'comment', name: 'Eve', text: 'PICK' },
]);
s = r.after;
check('MASK/HEAVE/PICK with nothing active: no crew join, no sweep, no charge/XP/shield change',
  s.crew.join() === 'Mia' && s.rubble === r.before.rubble && s.credits === r.before.credits &&
  s.charge === 10 && s.maskWins === 0 && s.heaveWins === 0 && s.pickClaims === 0 &&
  s.shield === false && !s.crewXP.Cleo && !s.crewXP.Dan && !s.crewXP.Eve,
  `crew=${s.crew} rubble=${r.before.rubble}->${s.rubble} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Fay', text: 'BOOM' }]); // below 60: pump
check('BOOM below 60 pumps fuse +6, joins no crew, breaks nothing',
  r.after.charge === 16 && r.after.boomClaims === 0 && !r.after.crew.includes('Fay') &&
  r.after.blocksStanding === r.before.blocksStanding,
  `charge=${r.after.charge} crew=${r.after.crew}`);
r = await emitAround([{ type: 'comment', name: 'Gil', text: 'boom please' }]); // not exact-match
check('"boom please" is not a command: plain chat fuse +3, 1 XP, no crew/claim',
  r.after.charge === 19 && r.after.boomClaims === 0 && !r.after.crew.includes('Gil') &&
  r.after.crewXP.Gil.xp === 1, `charge=${r.after.charge}`);

// ---- 3) normal BREAK/VACUUM/gift/like/follow/share/join flow exact ----
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'BREAK' },        // joins crew, +2 XP
  { type: 'comment', name: 'Ben', text: 'BREAK' },        // joins crew
  { type: 'comment', name: 'Ava', text: 'BREAK' },        // already in
  { type: 'comment', name: 'Cleo', text: 'VACUUM' },      // no rubble yet
  { type: 'gift', name: 'Dan', coins: 10 },               // small punch queued, fuse +6
  { type: 'gift', name: 'Eve', coins: 199 },              // medium sledge queued, fuse +10
  { type: 'gift', name: 'Fay', coins: 999 },              // large wrecking queued, fuse +14
  { type: 'follow', name: 'Gil' },                        // crew + bonus punch, fuse +5
  { type: 'share', name: 'Hal' },                         // dust cloud, fuse +5
  { type: 'join', name: 'Ivy' },                          // prompt only
]);
s = r.after;
check('BREAK/VACUUM-note/gifts-queued/follow/share/join unchanged: fuse 40 exact, XP exact',
  s.crew.join() === 'Ava,Ben,Dan,Gil' && s.charge === 40 && s.giftsSeen === 3 &&
  s.pendingGifts === 2 && s.crewXP.Ava.xp === 2 && s.crewXP.Dan.xp === 5 &&
  s.crewXP.Eve.xp === 8 && s.crewXP.Fay.xp === 20 && s.crewXP.Gil.xp === 5 && s.crewXP.Hal.xp === 3,
  `charge=${s.charge} crew=${s.crew} pending=${s.pendingGifts}`);
s = await pollUntil(st => st.pendingGifts === 0, 40, 200);
check('gift queue lands: punch+sledge+wrecking break 11 blocks (13 standing), gifters on crew',
  s.blocksStanding === 13 && s.crew.includes('Dan') && s.crew.includes('Fay') && s.rubble > 0,
  `standing=${s.blocksStanding} rubble=${s.rubble}`);
r = await emitAround([{ type: 'comment', name: 'Zoe', text: 'VACUUM' }]);
check('VACUUM sweeps rubble pile at 10 credits/unit exact, +3 XP',
  r.before.rubble > 0 && r.after.rubble === 0 &&
  r.after.credits === r.before.credits + r.before.rubble * 10 && r.after.crewXP.Zoe.xp === 3,
  `rubble=${r.before.rubble} credits=${r.before.credits}->${r.after.credits}`);
await reset();
await emit([{ type: 'like', name: 'Ava', count: 25 }]); // 25 likes = fist impact
s = await pollUntil(st => st.impacts === 1, 24, 250);
check('25 likes: fist impact breaks 1 block, fuse +2, totalLikes 25',
  s.blocksStanding === 23 && s.charge === 2 && s.totalLikes === 25,
  `standing=${s.blocksStanding} charge=${s.charge}`);

// ---- 4) DRILL/WRECK tool vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Zed', text: 'BREAK' }, // crew seed stops auto-punch
  { type: 'comment', name: 'Ava', text: 'DRILL' },
  { type: 'comment', name: 'Ben', text: 'wreck' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DRILL' }]);
s = await state();
check('DRILL leading 2-1 but under 3: no tool mode, voters +2 XP, no crew/charge',
  s.mode === null && s.drillVotes === 2 && s.wreckVotes === 1 && s.crewXP.Ava.xp === 2 &&
  s.charge === 0 && s.crew.join() === 'Zed', `mode=${s.mode} votes=${s.drillVotes}-${s.wreckVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'WRECK' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'WRECK' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.drillVotes === 1 && s.wreckVotes === 2 && s.crewXP.Cleo.xp === 2,
  `votes=${s.drillVotes}-${s.wreckVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'WRECK' }]); // WRECK reaches 3 (Ben+Cleo+Dave)
s = await state();
check('first to 3: WRECK tool ~45s, votes reset, voters claimed no crew',
  s.mode === 'wreck' && s.modeRemainingMs > 40000 && s.drillVotes === 0 && s.wreckVotes === 0 &&
  s.crew.join() === 'Zed', `mode=${s.mode} rem=${s.modeRemainingMs} crew=${s.crew} votes=${s.drillVotes}-${s.wreckVotes}`);
await emit([{ type: 'gift', name: 'Fay', coins: 10 }]); // small punch 10 -> splash 15
s = await pollUntil(st => st.pendingGifts === 0, 24, 200);
check('WRECK effect: small punch splashes 15 pts (integrity 97%, no break), fuse +6',
  s.wallIntegrityPct === 97 && s.blocksStanding === 24 && s.charge === 6,
  `integrity=${s.wallIntegrityPct} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Gil', text: 'DRILL' },
  { type: 'comment', name: 'Hal', text: 'DRILL' },
  { type: 'comment', name: 'Ivy', text: 'DRILL' }]); // fresh vote replaces WRECK
s = await state();
check('fresh vote first to 3: DRILL tool replaces WRECK', s.mode === 'drill' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'gift', name: 'Jay', coins: 10 }]); // small punch drills treasure first
s = await pollUntil(st => st.pendingGifts === 0, 24, 200);
check('DRILL effect: punch targets hidden-treasure block (treasureHp 40->30), fuse 12',
  s.treasureHp === 30 && s.blocksStanding === 24 && s.charge === 12,
  `treasureHp=${s.treasureHp} charge=${s.charge}`);
r = await emitAround([{ type: 'follow', name: 'Kim' }]); // bonus punch finishes the gem block
check('DRILL break: gem +500 and +25 drill chip exact, 23 standing, fuse 17',
  r.after.blocksStanding === 23 && r.after.credits === r.before.credits + 525 &&
  r.after.drillChips === 1 && r.after.treasureStanding === 1 && r.after.charge === 17 &&
  r.after.crewXP.Kim.xp === 5,
  `credits=${r.before.credits}->${r.after.credits} chips=${r.after.drillChips}`);

// ---- 5) fuse boundaries 59 / 60 / 99 / 100 + collapse re-cover ----
await reset();
await emit([...pumps(8, 'P'), { type: 'gift', name: 'Sml', coins: 10 },
  { type: 'share', name: 'Shr' }]); // 48+6+5=59
s = await state();
check('boundary setup: fuse exactly 59 (8 pumps + small gift + share), no claim yet',
  s.charge === 59 && s.boomClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'BOOM' }]);
check('BOOM at 59 does not claim: pumps +6 to 65, nothing breaks, no crew join',
  r.after.charge === 65 && r.after.boomClaims === 0 &&
  r.after.blocksStanding === r.before.blocksStanding && !r.after.crew.includes('New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps light fuse to exactly 60, pumpers join no crew, earn no XP',
  s.charge === 60 && s.crew.length === 0 && !s.crewXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BOOM' }]);
check('BOOM claim at exactly 60: 2 blocks blast, fuse spent, shield up, Vic joins crew, 10 XP',
  r.after.boomClaims === 1 && r.after.charge === 0 && r.after.blocksStanding === 22 &&
  r.after.shield === true && r.after.crew.includes('Vic') && r.after.crewXP.Vic.xp === 10,
  `standing=${r.after.blocksStanding} shield=${r.after.shield}`);
await reset();
await emit(to99('R')); // 54+40+5=99, mediums break 4
s = await pollUntil(st => st.pendingGifts === 0, 40, 200);
check('fuse at 99 (claim-window edge), 20 standing, no collapse yet',
  s.charge === 99 && s.overflows === 0 && s.blocksStanding === 20,
  `charge=${s.charge} standing=${s.blocksStanding}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'BOOM' }]);
check('BOOM claim at 99: 2 more blocks blast (18 standing), fuse spent, no collapse',
  r.after.boomClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.blocksStanding === 18, `standing=${r.after.blocksStanding}`);
await reset();
await emit(to99('S')); // 99, 4 broken (below the 6-broken floor)
s = await pollUntil(st => st.pendingGifts === 0, 40, 200);
r = await emitAround([{ type: 'comment', name: 'Zed', text: 'one more push!' }]); // chat +3 hits 102
check('fuse hitting 100 unspent: COLLAPSE floored (4 broken safe, credits -100 floored at 0)',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.blocksStanding === 20 &&
  r.after.credits === r.before.credits - Math.min(100, r.before.credits) &&
  r.after.wallsBroken === 0 && r.after.phase === 'smash',
  `standing=${r.after.blocksStanding} credits=${r.before.credits}->${r.after.credits}`);
await reset();
await emit([{ type: 'gift', name: 'Big1', coins: 999 }, { type: 'gift', name: 'Big2', coins: 999 }]);
s = await pollUntil(st => st.pendingGifts === 0 && st.blocksStanding === 6, 40, 200); // fuse 28
await emit(pumps(5, 'T')); // 28+30=58
for (const n of ['M1', 'M2', 'M3', 'M4']) {
  await emit([{ type: 'gift', name: n, coins: 199 }]); // +10 fuse, -1 standing each
  s = await pollUntil(st => st.pendingGifts === 0, 24, 200);
}
check('collapse setup: fuse 98, 2 standing (22 broken, above the floor)',
  s.charge === 98 && s.blocksStanding === 2, `charge=${s.charge} standing=${s.blocksStanding}`);
r = await emitAround([{ type: 'comment', name: 'Yan', text: 'collapse it!' }]); // chat +3 hits 101
check('collapse re-covers exactly 2 blocks (2->4 standing), wall clear never undone',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.blocksStanding === 4 &&
  r.after.wallsBroken === 0 && r.after.phase === 'smash',
  `standing=${r.before.blocksStanding}->${r.after.blocksStanding}`);

// ---- 6) DUST STORM hazard: chant, mask, cooldown, expiry jam ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'STORM' },
  { type: 'comment', name: 'Ben', text: 'STORM' },
  { type: 'comment', name: 'Ben', text: 'STORM' }]); // duplicate ignored
s = await state();
check('STORM x2 distinct (duplicate ignored): chant 2/3, no storm, chanters no crew/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.crew.length === 0 && !s.crewXP.Ava, `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STORM' }]); // 3rd starts it
s = await state();
check('3rd STORM starts the dust storm: hazard on, MASK open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.mask === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} mask=${s.mask}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STORM' }]);
s = await state();
check('STORM during the storm is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'MASK' },
  { type: 'comment', name: 'Ben', text: 'MASK' },
  { type: 'comment', name: 'Ben', text: 'MASK' }]); // duplicate ignored
s = await state();
check('MASK x2 distinct (duplicate ignored): storm still on at 2/3, no crew from MASK',
  s.hazardActive === true && s.mask === 2 && s.crew.length === 0 && s.crewXP.Ava.xp === 5,
  `mask=${s.mask}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MASK' }]); // 3rd masks up
s = await state();
check('3rd MASK masks the crew: +10 fuse, storm spent, maskers +5 XP',
  s.maskWins === 1 && s.hazardActive === false && s.mask === null &&
  s.charge === 10 && s.crewXP.Cleo.xp === 5, `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STORM' },
  { type: 'comment', name: 'Eve', text: 'STORM' },
  { type: 'comment', name: 'Fay', text: 'STORM' }]); // inside 20s cooldown
s = await state();
check('STORM chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(pumps(4, 'U')); // fuse 24
await emit([{ type: 'comment', name: 'Xena', text: 'STORM' },
  { type: 'comment', name: 'Yuri', text: 'STORM' },
  { type: 'comment', name: 'Zoe', text: 'STORM' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: fuse 24, storm incoming', s.charge === 24 && s.hazardActive === true && s.mask === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows MASK 0/3 for the screenshot', /MASK 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '095-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('storm expiry: bite jams vacuum, fuse 24->9, hazard spent, no mask win',
  s.hazardWins === 1 && s.maskWins === 0 && s.hazardActive === false && s.charge === 9 &&
  s.jamRemainingMs > 0, `charge=${s.charge} jam=${s.jamRemainingMs}`);

// ---- 7) GOLDEN PICK every 5 gifts + shield vs collapse ----
await reset();
await emit([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = await pollUntil(st => st.pendingGifts === 0, 40, 200);
check('5 small gifts: fuse 30, GOLDEN PICK pending, 22 standing',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.blocksStanding === 22,
  `charge=${s.charge} pending=${s.goldenPending} standing=${s.blocksStanding}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'PICK' }]);
s = r.after;
check('PICK claims golden pick: 1 block strike, shield up, Vic joins crew, 15 XP',
  s.pickClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.blocksStanding === 21 && s.crew.includes('Vic') && s.crewXP.Vic.xp === 15,
  `shield=${s.shield} standing=${s.blocksStanding}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'PICK' }]); // nothing pending
s = await state();
check('PICK with none pending is a no-op', s.pickClaims === 1 && !s.crewXP.Wyn,
  `claims=${s.pickClaims}`);
await emit(pumps(4, 'V')); // 30+24=54
await emit([{ type: 'gift', name: 'VM1', coins: 199 }, { type: 'gift', name: 'VM2', coins: 199 },
  { type: 'gift', name: 'VM3', coins: 199 }, { type: 'gift', name: 'VM4', coins: 199 },
  { type: 'share', name: 'VShare' }]); // 54+40+5=99
s = await pollUntil(st => st.pendingGifts === 0, 40, 200);
check('shield setup: fuse 99, shield up', s.charge === 99 && s.shield === true, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield collapse!' }]); // chat +3 collapses into shield
check('collapse: golden shield absorbs it (shield spent, wall untouched, credits safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.blocksStanding === r.before.blocksStanding && r.after.credits === r.before.credits &&
  r.after.charge === 0, `standing=${r.before.blocksStanding}->${r.after.blocksStanding}`);

// ---- 8) HEAVE comeback: near-clear surge, once per wall, re-arm ----
await reset();
await emit([{ type: 'gift', name: 'Big1', coins: 999 }, { type: 'gift', name: 'Big2', coins: 999 },
  { type: 'gift', name: 'M1', coins: 199 }, { type: 'gift', name: 'M2', coins: 199 },
  { type: 'gift', name: 'M3', coins: 199 }]); // 18+3 broken, 3 standing
s = await pollUntil(st => st.blocksStanding === 3 && st.heave !== null, 48, 200);
check('wall over 85% broken (3 standing): HEAVE comeback opens at 0/3',
  s.blocksStanding === 3 && s.heave === 0 && s.heaveUsed === false,
  `standing=${s.blocksStanding} heave=${s.heave}`);
await emit([{ type: 'comment', name: 'Ava', text: 'HEAVE' },
  { type: 'comment', name: 'Ava', text: 'HEAVE' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'HEAVE' }]);
s = await state();
check('HEAVE x2 distinct (duplicate ignored): comeback still open at 2/3, +10 XP each',
  s.heave === 2 && s.heaveWins === 0 && s.crewXP.Ava.xp === 10, `heave=${s.heave}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'HEAVE' }]); // 3rd heaves
check('3rd HEAVE surges: rubble swept at double credits, 1 bonus block (3->2), spent this wall',
  r.after.heaveWins === 1 && r.after.heave === null && r.after.heaveUsed === true &&
  r.after.blocksStanding === 2 && r.after.credits >= r.before.credits + r.before.rubble * 20 &&
  r.after.rubble === 3 && r.after.crewXP.Cleo.xp === 10,
  `credits=${r.before.credits}->${r.after.credits} rubble=${r.before.rubble}->${r.after.rubble}`);
await emit([{ type: 'comment', name: 'Dave', text: 'HEAVE' },
  { type: 'comment', name: 'Eve', text: 'HEAVE' },
  { type: 'comment', name: 'Fay', text: 'HEAVE' }]);
s = await state();
check('HEAVE again same wall is a no-op (once per wall)', s.heaveWins === 1 && s.heave === null,
  `wins=${s.heaveWins}`);
await emit([{ type: 'gift', name: 'Fin', coins: 999 }]); // wrecking ball clears last 2
s = await pollUntil(st => st.level === 2 && st.phase === 'smash', 48, 250);
check('wall 2 stands: HEAVE re-armed (heaveUsed false), 24 standing',
  s.level === 2 && s.heaveUsed === false && s.blocksStanding === 24 && s.wallsBroken === 1,
  `level=${s.level} heaveUsed=${s.heaveUsed}`);
await emit([{ type: 'gift', name: 'Big3', coins: 999 }]); // 9 blocks, rubble pile 27
s = await pollUntil(st => st.heave !== null, 24, 200);
check('re-armed HEAVE reopens on huge rubble pile (18+) on wall 2',
  s.heave === 0 && s.heaveWins === 1, `heave=${s.heave} rubble=${s.rubble}`);

// ---- 9) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Zed', text: 'BREAK' }, // crew seed stops auto-punch
  { type: 'comment', name: 'Ava', text: 'DRILL' },   // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Laborer
s = await state();
check('Ava earns 10 XP and ranks up to Laborer', s.crewXP.Ava.xp === 10 && s.crewXP.Ava.rank === 1 &&
  s.topCrew.name === 'Ava' && s.topCrew.rank === 'Laborer',
  `xp=${s.crewXP.Ava.xp} rank=${s.topCrew.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Laborer on top), fuse fresh',
  s.crewXP.Ava && s.crewXP.Ava.xp === 10 && s.topCrew.name === 'Ava' &&
  s.topCrew.rank === 'Laborer' && s.charge === 0,
  `top=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('095-wall-breaker-crew'));
check('reset clears crew XP + localStorage', s.topCrew === null && stored === null,
  `stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'smash it crew ' + i });
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Crew' + i, text: 'BREAK' });
flood.push({ type: 'comment', name: 'Fan0', text: 'DRILL' },
  { type: 'comment', name: 'Fan1', text: 'WRECK' },
  { type: 'comment', name: 'Fan2', text: 'STORM' },
  { type: 'comment', name: 'Fan3', text: 'STORM' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250); // like batch lands
check('flood survived, depth state sane (fuse <100, 20+ crew, votes 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && s.crew.length >= 20 &&
  s.drillVotes === 1 && s.wreckVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} crew=${s.crew.length} votes=${s.drillVotes}-${s.wreckVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '095-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '095-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-095: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
