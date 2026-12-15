// Depth proof for 085-melon-burst: node tests/depth-085.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (juice-pressure SQUEEZE claim 60-99 +4 queued bands /
// 100 bands slip, TIGHT/WIDE first-to-3 band-style vote with real comment
// and likes/share/follow effects, ANTS x3 distinct vs SHOO x3 + expiry
// nibble, SLICE x3 trailing-bander comeback, GOLDEN SEED every 5 gifts
// +shield, Melon Crew XP ranks persisted in localStorage), normal
// any-comment/like/gift/share/follow flow unchanged (depth words are
// intercepted before the any-comment band and snap no band themselves),
// popper = FIFO crossing band with overflow rolling to the next melon,
// melon rollover re-arming SLICE while charge/crew persist, 0 pageerrors,
// screenshots tests/screenshots/depth/085-*.png. Capacity 36 / bands
// apply ~5/s (test scale), so exact queue claims read before/after in
// one evaluate and applied counts poll until the queue drains; the AI
// kitchen helper may add 1 band during the 8s hazard-expiry waits.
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
const URL1 = `http://127.0.0.1:${port}/games/085-melon-burst/?sim=1`;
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
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const drain = () => pollUntil(x => x.bandsQueued === 0, 90, 100);
// emit + read before/after in one JS turn so band application cannot interleave
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const banderCount = (st, name) => (st.topBanders.find(b => b.name === name) || {}).count || 0;

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no ants/slice/seed/shield/crew, periodic swarm armed, melon 1 banding',
  s.charge === 0 && s.squeezeClaims === 0 && s.tightVotes === 0 && s.wideVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.slice === null && s.shield === false && s.antsVotes === 0 &&
  s.topCrew === null && s.melonNumber === 1 && s.phase === 'banding' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.bandsApplied === 0 && s.bandsQueued === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} melon=${s.melonNumber}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#mb-header'),
    scene: r('#mb-scene'), cta: document.getElementById('mb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.scene.height <= 1007,
  JSON.stringify(rects));
check('CTA teaches SQUEEZE/SHOO/SEED', /SQUEEZE/.test(rects.cta) && /SHOO/.test(rects.cta) && /SEED/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '085-idle.png') });

// ---- 2) inactive depth words snap no band; normal comment/like/gift/share/follow unchanged ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'SHOO' }, { type: 'comment', name: 'Dan', text: 'SLICE' },
  { type: 'comment', name: 'Eve', text: 'SEED' }]); // nothing active: no band, no XP
s = await state();
check('SHOO/SLICE/SEED with nothing active: no band queued, no XP, charge untouched',
  s.shooWins === 0 && s.sliceWins === 0 && s.seedClaims === 0 && s.charge === 0 &&
  s.bandsQueued === 0 && s.bandsApplied === 0 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `charge=${s.charge} queued=${s.bandsQueued}`);
const plain = await emitAround([{ type: 'comment', name: 'Hank', text: 'squeeze please' }]);
s = plain.after;
check('"squeeze please" is not a command: +1 named band queued, charge 3, Hank 1 XP, no claim',
  s.bandsQueued === 1 && s.bandsApplied === 0 && s.charge === 3 &&
  s.squeezeClaims === 0 && s.crew.Hank.xp === 1,
  `queued=${s.bandsQueued} charge=${s.charge}`);
s = await drain();
check('plain comment band applies: 1/36, Hank top bander',
  s.bandsApplied === 1 && banderCount(s, 'Hank') === 1, `applied=${s.bandsApplied}`);
await reset();
const normal = await emitAround([
  { type: 'comment', name: 'Ava', text: 'band it!' },      // +1, charge 3
  { type: 'comment', name: 'Liam', text: 'pop pop pop' },  // +1, charge 6
  { type: 'like', name: 'Noah', count: 10 },               // +1 band, charge +0
  { type: 'gift', name: 'Ava', coins: 10 },                // small +3, charge 12
  { type: 'gift', name: 'Maya', coins: 199 },              // medium +10, charge 22
  { type: 'gift', name: 'Ethan', coins: 999 },             // large +25, charge 36
]);
s = normal.after;
check('comment/like/gift tiers unchanged: 41 bands queued FIFO, charge 36, crew XP Ava 6 Ethan 20',
  s.bandsQueued === 41 && s.bandsApplied === 0 && s.charge === 36 &&
  s.crew.Ava.xp === 6 && s.crew.Ethan.xp === 20 && s.giftsSeen === 3 && s.goldenPending === 0,
  `queued=${s.bandsQueued} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'pop', 80, 100); // 36 bands at ~5/s
check('FIFO popper: 36th band is Ethan\'s, celebration, 5 overflow bands stay queued, milestones hit',
  s.phase === 'pop' && s.popper && s.popper.name === 'Ethan' && s.bandsApplied === 36 &&
  s.bandsQueued === 5 && s.strainPct === 100 && s.milestonesHit.length === 3 && s.pops === 1,
  `popper=${s.popper && s.popper.name} queued=${s.bandsQueued}`);
const social = await emitAround([
  { type: 'share', name: 'Liam' },   // +2 queued during celebration, charge 41
  { type: 'follow', name: 'Zoe' },   // +5 queued, one GOLD, charge 46
]);
s = social.after;
check('share/follow during celebration queue onto next melon: +7 bands, 1 gold queued, totals 3/1/1',
  s.bandsQueued === 12 && s.goldQueued === 1 && s.charge === 46 &&
  s.totalGifts === 3 && s.totalShares === 1 && s.totalFollows === 1 && s.totalLikes === 10,
  `queued=${s.bandsQueued} goldQueued=${s.goldQueued} charge=${s.charge}`);

// ---- 3) TIGHT/WIDE band-style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'TIGHT' },
  { type: 'comment', name: 'Ben', text: 'wide' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'TIGHT' }]);
s = await state();
check('TIGHT leading 2-1 but under 3: no style yet, voters +2 XP, no bands, charge untouched',
  s.mode === null && s.tightVotes === 2 && s.wideVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && s.bandsQueued === 0,
  `mode=${s.mode} votes=${s.tightVotes}-${s.wideVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'WIDE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'WIDE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP, no band',
  s.mode === null && s.tightVotes === 1 && s.wideVotes === 2 && s.crew.Cleo.xp === 2 &&
  s.bandsQueued === 0,
  `votes=${s.tightVotes}-${s.wideVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'TIGHT' },
  { type: 'comment', name: 'Eve', text: 'TIGHT' }]); // third tight vote
s = await state();
check('first to 3: TIGHT style for ~45s, votes reset',
  s.mode === 'tight' && s.tightVotes === 0 && s.wideVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
const tightFx = await emitAround([{ type: 'comment', name: 'Frank', text: 'go melon!' }]);
s = tightFx.after;
check('TIGHT effect: one comment queues 2 bands (charge 3)',
  s.bandsQueued - tightFx.before.bandsQueued === 2 && s.charge === 3,
  `queued=${s.bandsQueued} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'WIDE' },
  { type: 'comment', name: 'Jack', text: 'WIDE' }, { type: 'comment', name: 'Kim', text: 'WIDE' }]);
s = await state();
check('fresh vote first to 3: WIDE style replaces TIGHT',
  s.mode === 'wide' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
const wideFx = await emitAround([
  { type: 'like', name: 'Grace', count: 10 },  // 1 batch: +3 bands wide
  { type: 'share', name: 'Heidi' },            // +4 bands wide, charge +5
  { type: 'follow', name: 'Zoe' },             // +7 bands wide, one GOLD, charge +5
]);
s = wideFx.after;
check('WIDE effect: likes/share/follow queue 3+4+7=14 bands, 1 gold, charge 13',
  s.bandsQueued - wideFx.before.bandsQueued === 14 && s.goldQueued === 1 && s.charge === 13,
  `queuedDelta=${s.bandsQueued - wideFx.before.bandsQueued} charge=${s.charge}`);

// ---- 4) SQUEEZE pump, GOLDEN SEED at 5th gift, charge to 61, claim ----
await reset();
await comment('Mia', 'SQUEEZE'); // under 60: pumps press +6, no XP, no band
s = await state();
check('SQUEEZE under 60 pumps juice: charge 6, no claim, no XP, no band',
  s.charge === 6 && s.squeezeClaims === 0 && !s.crew.Mia && s.bandsQueued === 0,
  `charge=${s.charge}`);
await emit(['Ava', 'Liam', 'Noah', 'Ethan'].map(name => ({ type: 'gift', name, coins: 10 })));
s = await state();
check('charge 30 (pump+4 small gifts), 12 bands in flight, no golden seed yet',
  s.charge === 30 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.bandsQueued + s.bandsApplied === 12,
  `charge=${s.charge} queued=${s.bandsQueued} applied=${s.bandsApplied}`);
await emit([{ type: 'gift', name: 'Ruby', coins: 10 }]); // 5th gift
s = await state();
check('5th gift: GOLDEN SEED pending, charge 36, 15 bands in flight',
  s.goldenPending === 1 && s.charge === 36 && s.bandsQueued + s.bandsApplied === 15,
  `golden=${s.goldenPending} charge=${s.charge} queued=${s.bandsQueued} applied=${s.bandsApplied}`);
const seed = await emitAround([{ type: 'comment', name: 'Vic', text: 'SEED' }]);
s = seed.after;
check('SEED claims golden seed: shield up, +3 bands queued (1 gold), Vic 15 XP Band Snapper on top',
  s.seedClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.bandsQueued - seed.before.bandsQueued === 3 && s.goldQueued === 1 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `claims=${s.seedClaims} topCrew=${JSON.stringify(s.topCrew)}`);
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }, // charge 46
  { type: 'comment', name: 'Heidi', text: 'hello melon' }, // plain chat +3 = 49
  { type: 'comment', name: 'Nina', text: 'SQUEEZE' },      // pump +6 = 55
  { type: 'comment', name: 'Omar', text: 'SQUEEZE' }]);    // pump +6 = 61 (SQUEEZE window)
s = await state();
check('share/follow/chat/pumps charge juice to 61 (SQUEEZE window)',
  s.charge === 61, `charge=${s.charge} phase=${s.phase}`);
const stripDom = await page.evaluate(() => ({
  squeeze: document.getElementById('d-squeeze').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SQUEEZE ready/vote/context/rank',
  /SQUEEZE 61/.test(stripDom.squeeze) && /TIGHT 0/.test(stripDom.vote) &&
  /(shield|SLICE)/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '085-feature.png') });
const claim = await emitAround([{ type: 'comment', name: 'Vic', text: 'SQUEEZE' }]);
s = claim.after;
check('SQUEEZE at 61: +4 bands queued for Vic (1 more gold), charge spent, Vic 25 XP, melon not popped by claim',
  s.squeezeClaims === 1 && s.charge === 0 && s.crew.Vic.xp === 25 &&
  s.bandsQueued - claim.before.bandsQueued === 4 &&
  s.goldQueued === claim.before.goldQueued + 1 && s.phase === 'banding',
  `claims=${s.squeezeClaims} queuedDelta=${s.bandsQueued - claim.before.bandsQueued}`);
// exact claim at 60: ten distinct pumps, no bands in the way
await reset();
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'SQUEEZE' })));
s = await state();
check('ten pumps charge juice to exactly 60, no bands, no XP',
  s.charge === 60 && s.bandsQueued === 0 && Object.keys(s.crew).length === 0,
  `charge=${s.charge}`);
const claim60 = await emitAround([{ type: 'comment', name: 'Vince', text: 'SQUEEZE' }]);
s = claim60.after;
check('SQUEEZE claim at exactly 60: +4 bands queued (1 gold), charge spent, claimer 10 XP',
  s.squeezeClaims === 1 && s.charge === 0 && s.bandsQueued === 4 && s.goldQueued === 1 &&
  s.crew.Vince.xp === 10,
  `claims=${s.squeezeClaims} queued=${s.bandsQueued}`);

// ---- 5) ANTS x3 distinct vs SHOO x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hi melon' },
  { type: 'comment', name: 'Liam', text: 'yo' }]); // charge 6, 2 bands
await emit([{ type: 'comment', name: 'Chaos1', text: 'ANTS' },
  { type: 'comment', name: 'Chaos2', text: 'ANTS' },
  { type: 'comment', name: 'Chaos1', text: 'ANTS' }]); // duplicate chanter
s = await state();
check('ANTS x2 distinct (duplicate ignored): chant at 2/3, no swarm yet, chanters no XP',
  s.antsVotes === 2 && s.hazards === 0 && s.hazardActive === false && !s.crew.Chaos1,
  `ants=${s.antsVotes}`);
await comment('Chaos3', 'ANTS'); // 3rd distinct chanter summons it
s = await state();
check('3rd ANTS sends the swarm: hazard on, SHOO open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.shoo === 0 && s.antsVotes === 0,
  `hazards=${s.hazards} shoo=${s.shoo}`);
await comment('Chaos4', 'ANTS'); // active / 20s cooldown
s = await state();
check('ANTS inside cooldown is a no-op', s.hazards === 1 && s.antsVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' }]); // duplicate
s = await state();
check('SHOO x2 distinct (duplicate ignored): swarm still coming at 2/3',
  s.shoo === 2 && s.shooWins === 0 && s.hazardActive === true, `shoo=${s.shoo}`);
await comment('L3', 'SHOO');
s = await state();
check('3rd SHOO scatters the ants: +10 juice (6->16), swarm spent, shooers +5 XP each',
  s.shooWins === 1 && s.shoo === null && s.hazardActive === false &&
  s.charge === 16 && s.crew.L1.xp === 5,
  `wins=${s.shooWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ants on the counter?' },
  { type: 'comment', name: 'Liam', text: 'watch the melon!' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'ANTS' })));
s = await pollUntil(x => x.hazardActive && x.shoo === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHOO 0/3 for the screenshot', /SHOO 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '085-hazard.png') });

// ---- 6) ant expiry penalty: juice -15, up to 3 bands slip ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hi melon' },
  { type: 'comment', name: 'Liam', text: 'yo' }]); // charge 6
await emit([{ type: 'gift', name: 'Ava', coins: 199 },
  { type: 'gift', name: 'Liam', coins: 10 }]); // charge 22, 15 bands total
s = await drain();
check('expiry setup: 15 bands applied, charge 22', s.bandsApplied === 15 && s.charge === 22,
  `applied=${s.bandsApplied} charge=${s.charge}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'ANTS' })));
s = await state();
check('swarm incoming for expiry test', s.hazardActive === true && s.shoo === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('ant expiry: nibble hits, juice 22->7, 3 bands slipped (helper may add 1 during wait)',
  s.hazardWins === 1 && s.shoo === null && s.charge === 7 &&
  s.bandsApplied >= 12 && s.bandsApplied <= 13,
  `wins=${s.hazardWins} charge=${s.charge} applied=${s.bandsApplied}`);

// ---- 7) SLICE x3 trailing-bander comeback ----
await reset();
await emit([{ type: 'comment', name: 'Liam', text: 'me next' }, // Liam 1, charge 3
  { type: 'gift', name: 'Ava', coins: 199 },                    // Ava 10, charge 13
  { type: 'gift', name: 'Maya', coins: 199 }]);                 // Maya 10, charge 23
s = await drain();
s = await pollUntil(x => x.slice !== null, 40, 100);
check('strain 58% + top leads lowest by 9: SLICE opens for Liam',
  s.slice === 0 && s.sliceTarget === 'Liam' && s.bandsApplied === 21 && s.charge === 23,
  `slice=${s.slice} target=${s.sliceTarget} applied=${s.bandsApplied}`);
const sliceFx = await emitAround([{ type: 'comment', name: 'W1', text: 'SLICE' },
  { type: 'comment', name: 'W2', text: 'SLICE' }, { type: 'comment', name: 'W2', text: 'SLICE' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'SLICE' }]);
s = sliceFx.after;
check('3rd SLICE queues Liam +4 comeback bands (1 gold): comeback spent, slicers +10 XP',
  s.sliceWins === 1 && s.slice === null && s.sliceUsed === true &&
  s.bandsQueued - sliceFx.before.bandsQueued === 4 && s.goldQueued === 1 && s.crew.W1.xp === 10,
  `wins=${s.sliceWins} queuedDelta=${s.bandsQueued - sliceFx.before.bandsQueued}`);
await page.screenshot({ path: path.join(OUT, '085-comeback.png') });
s = await drain();
check('comeback bands apply to Liam: Liam 1->5 bands, 25 applied, no pop',
  banderCount(s, 'Liam') === 5 && s.bandsApplied === 25 && s.phase === 'banding',
  `liam=${banderCount(s, 'Liam')} applied=${s.bandsApplied}`);

// ---- 8) juice hitting 100 unspent: BANDS SLIP ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 199 },
  { type: 'gift', name: 'Maya', coins: 10 }]); // charge 16, 13 bands
s = await drain();
// pumps stop under the claim window (SQUEEZE at 60+ would claim, not pump)
await emit(Array.from({ length: 7 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'SQUEEZE' }))); // charge 58
await emit(Array.from({ length: 13 }, (_, i) => ({ type: 'comment', name: 'Chat' + i, text: 'band!' }))); // charge 97, +13 bands
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // charge +2 = 99, +4 bands queued
s = await state();
check('charge at 99 (SQUEEZE-window edge), no slip yet, 30 bands in flight',
  s.charge === 99 && s.overflows === 0 && s.bandsApplied + s.bandsQueued === 30,
  `charge=${s.charge} applied=${s.bandsApplied} queued=${s.bandsQueued}`);
const slip = await emitAround([{ type: 'like', name: 'Heidi', count: 20 }]); // charge +1 = 100 unspent -> slip
s = slip.after;
check('charge hitting 100 unspent: BANDS SLIP, charge spent, 4 applied bands off, queued safe (+2)',
  s.overflows === 1 && s.charge === 0 &&
  s.bandsApplied === slip.before.bandsApplied - 4 &&
  s.bandsQueued === slip.before.bandsQueued + 2,
  `overflows=${s.overflows} applied=${slip.before.bandsApplied}->${s.bandsApplied} queued=${slip.before.bandsQueued}->${s.bandsQueued}`);

// ---- 9) ant expiry penalty absorbed by golden-seed shield ----
await reset();
await comment('Ruby', 'hello melon'); // charge 3, Ruby 1 XP, 1 band
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // charge 33, seed pending
await comment('Vic', 'SEED'); // shield up, +3 bands
s = await state();
check('shield setup: seed claimed, shield up, charge 33, Ruby 26 XP',
  s.shield === true && s.seedClaims === 1 && s.charge === 33 && s.crew.Ruby.xp === 26,
  `charge=${s.charge} shield=${s.shield}`);
s = await drain();
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'ANTS' })));
s = await state();
check('swarm incoming for shield test', s.hazardActive === true && s.shoo === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('ant expiry: golden shield absorbs it (shield spent, charge/bands untouched, helper may add 1)',
  s.hazardWins === 1 && s.shoo === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.charge === 33 &&
  s.bandsApplied >= 19 && s.bandsApplied <= 20,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge} applied=${s.bandsApplied}`);

// ---- 10) Melon Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Melon Hand on top), charge fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Melon Hand' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('085-melon-burst-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) melon rollover re-arms SLICE; charge/crew persist, overflow rolls ----
await reset();
await emit([{ type: 'comment', name: 'Liam', text: 'me next' },
  { type: 'gift', name: 'Ava', coins: 199 },
  { type: 'gift', name: 'Maya', coins: 199 }]); // charge 23, 21 bands
s = await drain();
s = await pollUntil(x => x.slice !== null, 40, 100);
await emit(['X1', 'X2', 'X3'].map(name => ({ type: 'comment', name, text: 'SLICE' }))); // spent, Liam +4
s = await drain();
check('melon-1 setup: SLICE spent for Liam, 25 applied, charge 23',
  s.sliceUsed === true && s.sliceWins === 1 && s.bandsApplied === 25 && s.charge === 23 && s.melonNumber === 1,
  `used=${s.sliceUsed} applied=${s.bandsApplied} charge=${s.charge}`);
await gift('Ethan', 999); // large +25 queued, charge 37; 11th of them pops
s = await pollUntil(x => x.phase === 'pop', 60, 100);
check('Ethan pops melon #1, SLICE still spent during celebration, overflow queued',
  s.phase === 'pop' && s.popper && s.popper.name === 'Ethan' && s.sliceUsed === true &&
  s.bandsQueued === 14 && s.charge === 37,
  `popper=${s.popper && s.popper.name} queued=${s.bandsQueued} charge=${s.charge}`);
s = await pollUntil(x => x.melonNumber >= 2 && x.phase === 'banding', 64); // 6s celebration
check('rollover: melon #2 banding, SLICE re-armed, charge/crew persist, overflow bands rolling on',
  s.melonNumber === 2 && s.phase === 'banding' && s.sliceUsed === false && s.slice === null &&
  s.charge === 37 && s.crew.X1.xp === 10 && s.bandsQueued > 0,
  `melon=${s.melonNumber} phase=${s.phase} charge=${s.charge} queued=${s.bandsQueued}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['hello', 'TIGHT', 'WIDE', 'SQUEEZE', 'ANTS', 'SHOO', 'SLICE', 'SEED', 'band!', 'pop!'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
s = await gift('Fan0', 10);
s = await gift('Fan2', 199);
s = await gift('Fan5', 999);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (charge 75, votes 2-2, ANTS chant 2/3, 11 crew)',
  s.totalGifts === 3 && s.charge === 75 && s.squeezeClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.tightVotes === 2 && s.wideVotes === 2 &&
  s.hazards === 0 && s.antsVotes === 2 && s.crew.Fan2.xp === 15 && s.crew.Fan0.xp === 9,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} mode=${s.mode} votes=${s.tightVotes}-${s.wideVotes} ants=${s.antsVotes}`);
await page.screenshot({ path: path.join(OUT, '085-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '085-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-085: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
