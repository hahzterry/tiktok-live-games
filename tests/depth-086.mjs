// Depth proof for 086-block-disco: node tests/depth-086.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (bass-charge SOLO claim 60-99 spotlight solo +15 energy /
// 100 speaker feedback, LASER/MIRROR first-to-3 style vote with real
// energy-gain and dance-duration/follow-glow effects, FLICKER x3 distinct
// vs RESET x3 + expiry bite, LIFT x3 back-row comeback re-armed by THE
// DROP, GOLDEN BALL every 5 gifts +shield, Disco Crew XP ranks persisted
// in localStorage), normal any-comment join/dance/like/gift seat-ladder/
// share/follow/DROP/throne flow unchanged (depth words are intercepted
// before the any-comment join and join/move nobody themselves), depth
// state preserved across the M voxel/club switch and live in both modes,
// 0 pageerrors, screenshots tests/screenshots/depth/086-*.png. Exact
// energy/bass accounting assumes 3+ human dancers so AI bot drift stays
// off; hazard expiry waits are the 8s counter window.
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
const URL1 = `http://127.0.0.1:${port}/games/086-block-disco/?sim=1`;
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
// emit + read before/after in one JS turn so timers cannot interleave
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);

const dancer = (st, name) => st.dancers.find(d => d.name === name);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: bass 0, no votes/style, no flicker/lift/ball/shield/crew, periodic flicker armed, voxel party empty',
  s.charge === 0 && s.soloClaims === 0 && s.laserVotes === 0 && s.mirrorVotes === 0 && s.styleMode === null &&
  s.goldenPending === 0 && s.lift === null && s.shield === false && s.flickerVotes === 0 &&
  s.topCrew === null && s.mode === 'voxel' && s.phase === 'party' && s.energy === 0 &&
  s.dancers.length === 0 && s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} style=${s.styleMode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bd-header'),
    scene: r('#bd-scene'), cta: document.getElementById('bd-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.scene.height <= 1007,
  JSON.stringify(rects));
check('CTA teaches SOLO/RESET/BALL', /SOLO/.test(rects.cta) && /RESET/.test(rects.cta) && /BALL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '086-idle.png') });

// ---- 2) inactive depth words join nobody; normal join/dance/like/gift-ladder/share/follow/DROP/throne unchanged ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'RESET' }, { type: 'comment', name: 'Dan', text: 'LIFT' },
  { type: 'comment', name: 'Eve', text: 'BALL' }]); // nothing active: no join, no energy, no XP
s = await state();
check('RESET/LIFT/BALL with nothing active: nobody joins, no energy/XP/bass',
  s.dancers.length === 0 && s.energy === 0 && s.charge === 0 &&
  s.resetWins === 0 && s.liftWins === 0 && s.ballClaims === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `dancers=${s.dancers.length} charge=${s.charge}`);
await comment('Hank', 'solo please'); // not exact-match: plain any-comment join
s = await state();
check('"solo please" is not a command: Hank joins + move, energy 4, bass 3, 1 XP, no claim',
  dancer(s, 'Hank') && dancer(s, 'Hank').seat === 'floor' && dancer(s, 'Hank').points === 1 &&
  s.energy === 4 && s.charge === 3 && s.soloClaims === 0 && s.crew.Hank.xp === 1,
  `energy=${s.energy} charge=${s.charge}`);
await reset();
await emit([
  { type: 'comment', name: 'Ava', text: 'dance' },        // join, dance word +6E, bass 3
  { type: 'comment', name: 'Liam', text: 'me' },          // join +4E, bass 6
  { type: 'comment', name: 'Maya', text: 'lets groove' }, // join, dance word +6E, bass 9
  { type: 'like', name: 'Ava', count: 20 },               // +10E, bass 10
  { type: 'gift', name: 'Liam', coins: 10 },              // stool +12E, bass 16
  { type: 'gift', name: 'Maya', coins: 199 },             // VIP + waiter +20E, bass 26
  { type: 'share', name: 'Zoe' },                         // glow join +8E, bass 31
  { type: 'follow', name: 'Ethan' },                      // front row +8E, bass 36
]);
s = await state();
check('join/dance/like/stool/VIP/share/follow unchanged: energy 74, bass 36, seats+waiter right, no king/drop yet',
  s.energy === 74 && s.charge === 36 && s.drops === 0 && s.king === null &&
  dancer(s, 'Liam').seat === 'stool' && dancer(s, 'Maya').seat === 'vip' &&
  s.waiters.includes('Maya') && dancer(s, 'Zoe').glow === true &&
  dancer(s, 'Ethan').seat === 'front' && s.dancers.length === 5,
  `energy=${s.energy} charge=${s.charge} dancers=${s.dancers.length}`);
s = await gift('Ava', 999); // throne +30E = 104: THE DROP, bass 50
check('large gift crowns Ava and fires THE DROP: drops 1, energy 4 carried, bass 50, Ava throne',
  s.king && s.king.name === 'Ava' && dancer(s, 'Ava').seat === 'throne' &&
  s.drops === 1 && s.energy === 4 && s.charge === 50,
  `king=${s.king && s.king.name} drops=${s.drops} energy=${s.energy} charge=${s.charge}`);
s = await gift('Noah', 1500); // bigger, but throne cooldown: queues; +30E, bass 64
check('bigger gift queues as challenger during cooldown: king Ava, energy 34, bass 64 (SOLO window)',
  s.king.name === 'Ava' && s.challengers.length === 1 && s.challengers[0].name === 'Noah' &&
  s.energy === 34 && s.charge === 64,
  `challengers=${JSON.stringify(s.challengers)} energy=${s.energy} charge=${s.charge}`);
s = await pollUntil(x => x.king && x.king.name === 'Noah', 40, 250);
check('queued challenger dethrones after cooldown: Noah king/throne, Ava drops to VIP, throneChanges 2',
  s.king.name === 'Noah' && dancer(s, 'Noah').seat === 'throne' &&
  dancer(s, 'Ava').seat === 'vip' && s.throneChanges === 2 && s.energy === 34 && s.charge === 64,
  `king=${s.king.name} avaSeat=${dancer(s, 'Ava').seat}`);
const inert = await emitAround([{ type: 'comment', name: 'Ava', text: 'RESET' }]); // joined, nothing active
s = inert.after;
check('depth word from joined dancer does not double-trigger: energy/bass/points unchanged',
  s.energy === 34 && s.charge === 64 && dancer(s, 'Ava').points === dancer(inert.before, 'Ava').points,
  `energy=${s.energy} charge=${s.charge} points=${dancer(s, 'Ava').points}`);
await comment('Ava', 'SOLO'); // claim at 64: +15E only, VIP seat + throne untouched
s = await state();
check('SOLO claim at 64: energy 49 (+15, no comment energy), bass spent, Ava stays VIP glowing, Noah still king, Ava 31 XP',
  s.soloClaims === 1 && s.charge === 0 && s.energy === 49 &&
  dancer(s, 'Ava').seat === 'vip' && dancer(s, 'Ava').glow === true &&
  s.king.name === 'Noah' && s.crew.Ava.xp === 31,
  `energy=${s.energy} charge=${s.charge} avaSeat=${dancer(s, 'Ava').seat} king=${s.king.name}`);

// ---- 3) LASER/MIRROR style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LASER' },
  { type: 'comment', name: 'Ben', text: 'mirror' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'LASER' }]);
s = await state();
check('LASER leading 2-1 but under 3: no style yet, voters +2 XP, nobody joined, bass/energy untouched',
  s.styleMode === null && s.laserVotes === 2 && s.mirrorVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && s.energy === 0 && s.dancers.length === 0,
  `style=${s.styleMode} votes=${s.laserVotes}-${s.mirrorVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MIRROR' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MIRROR' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP, nobody joined',
  s.styleMode === null && s.laserVotes === 1 && s.mirrorVotes === 2 && s.crew.Cleo.xp === 2 &&
  s.dancers.length === 0,
  `votes=${s.laserVotes}-${s.mirrorVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'LASER' },
  { type: 'comment', name: 'Eve', text: 'LASER' }]); // third laser vote
s = await state();
check('first to 3: LASER style for ~45s, votes reset',
  s.styleMode === 'laser' && s.laserVotes === 0 && s.mirrorVotes === 0 && s.styleRemainingMs > 40000,
  `style=${s.styleMode} remaining=${s.styleRemainingMs}`);
await emit([{ type: 'comment', name: 'Frank', text: 'hello floor' }, // join +4E -> laser 6E, bass 3
  { type: 'like', name: 'Frank', count: 20 }]);                     // +10E -> laser 15E, bass 4
s = await state();
check('LASER effect: comment+like energy gains +50% (6+15=21), bass 4',
  s.energy === 21 && s.charge === 4 && dancer(s, 'Frank').points === 3,
  `energy=${s.energy} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'MIRROR' },
  { type: 'comment', name: 'Jack', text: 'MIRROR' }, { type: 'comment', name: 'Kim', text: 'MIRROR' }]);
s = await state();
check('fresh vote first to 3: MIRROR style replaces LASER',
  s.styleMode === 'mirror' && s.styleRemainingMs > 40000, `style=${s.styleMode}`);
await emit([{ type: 'comment', name: 'Grace', text: 'dance' }, // join, dance word 10s -> mirror 20s, +6E, bass 7
  { type: 'follow', name: 'Heidi' }]);                          // front + mirror glow, +8E, bass 12
s = await state();
check('MIRROR effect: dance-word dance lasts ~20s, follow is front+glow, energy 35, voters never joined',
  dancer(s, 'Grace').danceRemainingMs > 15000 && dancer(s, 'Heidi').seat === 'front' &&
  dancer(s, 'Heidi').glow === true && s.energy === 35 && s.charge === 12 &&
  s.dancers.length === 3,
  `graceDanceMs=${dancer(s, 'Grace').danceRemainingMs} energy=${s.energy} dancers=${s.dancers.length}`);

// ---- 4) SOLO pump, GOLDEN BALL at 5th gift, bass to 61, claim fires DROP ----
await reset();
await comment('Mia', 'SOLO'); // under 60: pumps bass +6, no join, no XP, no energy
s = await state();
check('SOLO under 60 pumps bass: charge 6, no claim, nobody joins, no XP/energy',
  s.charge === 6 && s.soloClaims === 0 && s.dancers.length === 0 && s.energy === 0 && !s.crew.Mia,
  `charge=${s.charge}`);
await emit(['Ava', 'Liam', 'Noah', 'Ethan'].map(name => ({ type: 'gift', name, coins: 10 })));
s = await state();
check('bass 30 (pump+4 small gifts), energy 48, 4 stools, no golden ball yet',
  s.charge === 30 && s.energy === 48 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.dancers.every(d => d.seat === 'stool'),
  `charge=${s.charge} energy=${s.energy}`);
await emit([{ type: 'gift', name: 'Ruby', coins: 10 }]); // 5th gift
s = await state();
check('5th gift: GOLDEN BALL pending, bass 36, energy 60',
  s.goldenPending === 1 && s.charge === 36 && s.energy === 60,
  `golden=${s.goldenPending} charge=${s.charge} energy=${s.energy}`);
await comment('Vic', 'BALL');
s = await state();
check('BALL claims golden ball: Vic joins front+glow, shield up, energy 72, Vic 15 XP Floor Filler on top',
  s.ballClaims === 1 && s.goldenPending === 0 && s.shield === true && s.energy === 72 &&
  dancer(s, 'Vic').seat === 'front' && dancer(s, 'Vic').glow === true &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `claims=${s.ballClaims} energy=${s.energy} topCrew=${JSON.stringify(s.topCrew)}`);
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }, // energy 88, bass 46; Liam keeps stool
  { type: 'comment', name: 'Heidi', text: 'hello floor' }, // plain chat +4E/+3 bass = 92/49
  { type: 'comment', name: 'Nina', text: 'SOLO' },         // pump +6 = 55
  { type: 'comment', name: 'Omar', text: 'SOLO' }]);        // pump +6 = 61 (SOLO window)
s = await state();
check('share/follow/chat/pumps charge bass to 61, energy 92, Liam keeps stool over front',
  s.charge === 61 && s.energy === 92 && dancer(s, 'Liam').seat === 'stool',
  `charge=${s.charge} energy=${s.energy}`);
const stripDom = await page.evaluate(() => ({
  solo: document.getElementById('d-solo').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SOLO ready/vote/context/rank',
  /SOLO 61/.test(stripDom.solo) && /LASER 0/.test(stripDom.vote) &&
  /(shield|LIFT)/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '086-feature.png') });
await comment('Vic', 'SOLO'); // claim: +15E = 107 -> THE DROP
s = await state();
check('SOLO at 61: spotlight +15 energy fires THE DROP (drops 1, energy 7), bass spent, Vic 25 XP, seats/king untouched',
  s.soloClaims === 1 && s.charge === 0 && s.drops === 1 && s.energy === 7 &&
  s.crew.Vic.xp === 25 && dancer(s, 'Vic').seat === 'front' &&
  dancer(s, 'Ava').seat === 'stool' && s.king === null,
  `drops=${s.drops} energy=${s.energy} charge=${s.charge}`);
// exact claim at 60: ten distinct pumps, nobody on the floor
await reset();
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'SOLO' })));
s = await state();
check('ten pumps charge bass to exactly 60, nobody joins, no XP/energy',
  s.charge === 60 && s.dancers.length === 0 && s.energy === 0 && Object.keys(s.crew).length === 0,
  `charge=${s.charge}`);
await comment('Vince', 'SOLO');
s = await state();
check('SOLO claim at exactly 60: Vince joins front+glow, energy 15, bass spent, claimer 10 XP',
  s.soloClaims === 1 && s.charge === 0 && s.energy === 15 &&
  dancer(s, 'Vince').seat === 'front' && dancer(s, 'Vince').glow === true && s.crew.Vince.xp === 10,
  `energy=${s.energy} charge=${s.charge}`);

// ---- 5) FLICKER x3 distinct vs RESET x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'dance' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'lets groove' }]); // energy 16, bass 9
await emit([{ type: 'comment', name: 'Chaos1', text: 'FLICKER' },
  { type: 'comment', name: 'Chaos2', text: 'FLICKER' },
  { type: 'comment', name: 'Chaos1', text: 'FLICKER' }]); // duplicate chanter
s = await state();
check('FLICKER x2 distinct (duplicate ignored): chant at 2/3, no flicker yet, chanters no XP/join',
  s.flickerVotes === 2 && s.hazards === 0 && s.hazardActive === false && !s.crew.Chaos1 &&
  !dancer(s, 'Chaos1'),
  `flicker=${s.flickerVotes}`);
await comment('Chaos3', 'FLICKER'); // 3rd distinct chanter summons it
s = await state();
check('3rd FLICKER starts the power flicker: hazard on, RESET open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.flickerReset === 0 && s.flickerVotes === 0,
  `hazards=${s.hazards} reset=${s.flickerReset}`);
await comment('Chaos4', 'FLICKER'); // active / 20s cooldown
s = await state();
check('FLICKER inside cooldown is a no-op', s.hazards === 1 && s.flickerVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'RESET' },
  { type: 'comment', name: 'L2', text: 'RESET' },
  { type: 'comment', name: 'L2', text: 'RESET' }]); // duplicate
s = await state();
check('RESET x2 distinct (duplicate ignored): flicker still on at 2/3',
  s.flickerReset === 2 && s.resetWins === 0 && s.hazardActive === true, `reset=${s.flickerReset}`);
await comment('L3', 'RESET');
s = await state();
check('3rd RESET fixes the breaker: +10 bass (9->19), flicker spent, resetters +5 XP, energy untouched',
  s.resetWins === 1 && s.flickerReset === null && s.hazardActive === false &&
  s.charge === 19 && s.energy === 16 && s.crew.L1.xp === 5,
  `wins=${s.resetWins} charge=${s.charge} energy=${s.energy}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'dance' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'lets groove' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'FLICKER' })));
s = await pollUntil(x => x.hazardActive && x.flickerReset === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows RESET 0/3 for the screenshot', /RESET 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '086-hazard.png') });

// ---- 6) flicker expiry penalty: energy -12, bass -15, stumble ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'dance' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'lets groove' }]); // energy 16, bass 9
await emit([{ type: 'gift', name: 'Ava', coins: 199 },   // VIP, energy 36, bass 19
  { type: 'gift', name: 'Liam', coins: 10 }]);           // stool, energy 48, bass 25
s = await state();
check('expiry setup: energy 48, bass 25', s.energy === 48 && s.charge === 25,
  `energy=${s.energy} charge=${s.charge}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'FLICKER' })));
s = await state();
check('flicker incoming for expiry test', s.hazardActive === true && s.flickerReset === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('flicker expiry: bite hits, energy 48->36, bass 25->10, dancers stumble',
  s.hazardWins === 1 && s.flickerReset === null && s.energy === 36 && s.charge === 10 &&
  /stumble/.test(dancer(s, 'Ava').move) && dancer(s, 'Ava').danceRemainingMs === 0,
  `wins=${s.hazardWins} energy=${s.energy} charge=${s.charge} move=${dancer(s, 'Ava').move}`);

// ---- 7) LIFT x3 back-row comeback, re-armed by THE DROP ----
await reset();
await emit(['Ana', 'Ben', 'Cleo', 'Dan', 'Eve', 'Fay'].map(name =>
  ({ type: 'comment', name, text: 'hello floor' }))); // 6 floor dancers, energy 24, bass 18
await emit([{ type: 'gift', name: 'Fay', coins: 10 }]); // Fay stool: disparity, energy 36, bass 24
s = await pollUntil(x => x.lift !== null, 40, 100);
check('6 dancers + a seated stool: LIFT opens for earliest back-row Ana',
  s.lift === 0 && s.liftTarget === 'Ana' && s.energy === 36 && s.charge === 24,
  `lift=${s.lift} target=${s.liftTarget}`);
await emit([{ type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, { type: 'comment', name: 'W2', text: 'LIFT' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'LIFT' }]);
s = await state();
check('3rd LIFT lifts Ana to glowing front row: energy 46, comeback spent, lifters +10 XP',
  s.liftWins === 1 && s.lift === null && s.liftUsed === true &&
  dancer(s, 'Ana').seat === 'front' && dancer(s, 'Ana').y === 88 &&
  dancer(s, 'Ana').glow === true && dancer(s, 'Ana').points === 11 &&
  s.energy === 46 && s.crew.W1.xp === 10,
  `wins=${s.liftWins} anaSeat=${dancer(s, 'Ana').seat} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '086-comeback.png') });
await comment('W4', 'LIFT');
s = await state();
check('LIFT after the comeback is spent is a no-op', s.liftWins === 1 && s.lift === null,
  `wins=${s.liftWins}`);
await emit([{ type: 'like', name: 'Eve', count: 100 },  // 5 batches +50E = 96, bass 29
  { type: 'like', name: 'Fay', count: 20 }]);           // +10E = 106: THE DROP, bass 30
s = await pollUntil(x => x.lift !== null, 40, 100);
check('THE DROP re-arms LIFT: drops 1, energy 6, LIFT reopens for next back-row Ben',
  s.drops === 1 && s.energy === 6 && s.charge === 30 && s.liftUsed === false &&
  s.lift === 0 && s.liftTarget === 'Ben',
  `drops=${s.drops} energy=${s.energy} target=${s.liftTarget}`);

// ---- 8) bass hitting 100 unspent: SPEAKER FEEDBACK ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'dance' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'lets groove' }]); // energy 16, bass 9
await emit(Array.from({ length: 7 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'SOLO' }))); // bass 51
await emit(Array.from({ length: 16 }, (_, i) => ({ type: 'comment', name: 'Chat' + i, text: 'hello floor' }))); // energy 80, bass 99
s = await state();
check('bass at 99 (SOLO-window edge), no feedback yet, 19 dancers, energy 80',
  s.charge === 99 && s.overflows === 0 && s.energy === 80 && s.dancers.length === 19,
  `charge=${s.charge} energy=${s.energy} dancers=${s.dancers.length}`);
const fb = await emitAround([{ type: 'like', name: 'Grace', count: 20 }]); // bass +1 = 100 unspent -> feedback
s = fb.after;
check('bass hitting 100 unspent: SPEAKER FEEDBACK, bass spent, energy 80-15+10=75, floor stumbles',
  s.overflows === 1 && s.charge === 0 && s.energy === 75 &&
  /stumble/.test(dancer(s, 'Ava').move) && s.dancers.length === 20,
  `overflows=${s.overflows} energy=${s.energy} charge=${s.charge}`);

// ---- 9) flicker expiry absorbed by golden-ball shield; XP persists ----
await reset();
await emit([{ type: 'comment', name: 'Maya', text: 'dance' },        // energy 6, bass 3
  { type: 'comment', name: 'Ruby', text: 'hello floor' }]);           // energy 10, bass 6, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // energy 70, bass 36, ball pending
await comment('Vic', 'BALL'); // shield up, energy 82
s = await state();
check('shield setup: ball claimed, shield up, energy 82, bass 36, Ruby 26 XP',
  s.shield === true && s.ballClaims === 1 && s.energy === 82 && s.charge === 36 && s.crew.Ruby.xp === 26,
  `energy=${s.energy} charge=${s.charge} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'FLICKER' })));
s = await state();
check('flicker incoming for shield test', s.hazardActive === true && s.flickerReset === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('flicker expiry: golden shield absorbs it (shield spent, energy/bass untouched)',
  s.hazardWins === 1 && s.flickerReset === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.energy === 82 && s.charge === 36,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} energy=${s.energy} charge=${s.charge}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Groove Regular on top), bass fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Groove Regular' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('086-block-disco-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) mode switch preserves depth; depth works in BOTH modes ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'dance' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'lets groove' }]); // energy 16, bass 9
await emit([{ type: 'comment', name: 'Ava', text: 'LASER' },
  { type: 'comment', name: 'Ben', text: 'LASER' },
  { type: 'comment', name: 'Mia', text: 'SOLO' },
  { type: 'comment', name: 'Nina', text: 'SOLO' }]); // laser votes 2, bass 21
await emit(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
s = await state(); // energy 76, bass 51, golden ball pending, 6 dancers
check('pre-switch setup: energy 76, bass 51, LASER 2 votes, ball pending, voxel',
  s.mode === 'voxel' && s.energy === 76 && s.charge === 51 && s.laserVotes === 2 &&
  s.goldenPending === 1 && s.dancers.length === 6,
  `energy=${s.energy} charge=${s.charge} votes=${s.laserVotes}`);
await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })));
s = await state();
check('M switch to club preserves depth: bass/votes/ball/energy/seats all carry',
  s.mode === 'club' && s.charge === 51 && s.laserVotes === 2 && s.goldenPending === 1 &&
  s.energy === 76 && s.dancers.length === 6 && dancer(s, 'Ava').seat === 'stool',
  `mode=${s.mode} charge=${s.charge} energy=${s.energy}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'LASER' }, // 3rd vote in club: LASER style
  { type: 'comment', name: 'Omar', text: 'SOLO' },            // pump bass 57
  { type: 'comment', name: 'Pia', text: 'SOLO' }]);           // pump bass 63
await comment('Vic', 'SOLO'); // claim in club: +15E laser-boosted to +23 = 99
s = await state();
check('depth works in club: LASER style set, SOLO claim front+glow, energy 99, bass spent, no drop',
  s.mode === 'club' && s.styleMode === 'laser' && s.soloClaims === 1 && s.charge === 0 &&
  s.energy === 99 && s.drops === 0 && dancer(s, 'Vic').seat === 'front' && dancer(s, 'Vic').glow === true,
  `style=${s.styleMode} energy=${s.energy} charge=${s.charge}`);
await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })));
await comment('Zoe', 'BALL'); // claim back in voxel: +12E laser-boosted +18 = 117 -> DROP
s = await state();
check('M switch back to voxel preserves style; BALL claim there shields + fires THE DROP',
  s.mode === 'voxel' && s.styleMode === 'laser' && s.ballClaims === 1 && s.shield === true &&
  s.drops === 1 && s.energy === 17 && dancer(s, 'Zoe').seat === 'front',
  `mode=${s.mode} style=${s.styleMode} drops=${s.drops} energy=${s.energy}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['hello', 'LASER', 'MIRROR', 'SOLO', 'FLICKER', 'RESET', 'LIFT', 'BALL', 'dance', 'groove'];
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
check('flood survived, caps hold, depth state sane (bass 75, votes 2-2, FLICKER chant 2/3, king Fan5, drop fired)',
  s.totalGifts === 3 && s.charge === 75 && s.soloClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.styleMode === null && s.laserVotes === 2 && s.mirrorVotes === 2 &&
  s.hazards === 0 && s.flickerVotes === 2 && s.king && s.king.name === 'Fan5' &&
  s.drops === 1 && s.energy === 60 && s.dancers.length === 8 &&
  s.crew.Fan2.xp === 15 && s.crew.Fan0.xp === 9,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} votes=${s.laserVotes}-${s.mirrorVotes} flicker=${s.flickerVotes} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '086-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '086-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-086: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
