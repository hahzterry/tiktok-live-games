// Depth proof for 082-punch-battle: node tests/depth-082.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HAYMAKER charge claim 60-99 heal+damage / 100 overcharge
// winding both fighters floor-1, JAB/HOOK first-to-3 corner-style vote with
// real charge/heal/damage effects, BOTTLE chant x3 distinct vs DUCK x3 +
// expiry smashing the ring, CORNER x3 comeback for the trailing fighter,
// GOLDEN BELT every 5 gifts +12 HP/shield, Corner Crew XP ranks persisted
// in localStorage), normal 1/2 pick/punch/like-flurry/gift/share/follow
// flow unchanged, round rollover re-arming CORNER while charge/crew
// persist, 0 pageerrors, screenshots tests/screenshots/depth/082-*.png.
// Intro is 2.8s / round 9s (test scale), so each section resets first and
// charge-building stays in the intro where gifts/likes deal no damage.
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
const URL1 = `http://127.0.0.1:${port}/games/082-punch-battle/?sim=1`;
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
  await page.waitForTimeout(50);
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
check('idle defaults: charge 0, no votes/mode, no bottle/corner/belt/shield/crew, periodic bottle armed, round 1 intro, HP 55/55',
  s.charge === 0 && s.claims === 0 && s.jabVotes === 0 && s.hookVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.corner === null && s.shield === false && s.bottleVotes === 0 &&
  s.topCrew === null && s.round === 1 && s.phase === 'intro' && s.hazards === 0 &&
  s.hp[1] === 55 && s.hp[2] === 55 && s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pb-header'),
    scene: r('#pb-scene'), cta: document.getElementById('pb-cta').textContent, ctaBottom: r('#pb-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk, was 1006 before)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005,
  JSON.stringify(rects));
check('CTA teaches HAYMAKER/DUCK/BELT', /HAYMAKER/.test(rects.cta) && /DUCK/.test(rects.cta) && /BELT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '082-idle.png') });

// ---- 2) normal pick/punch/flurry/gift/share/follow unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Dan', text: 'DUCK' }, { type: 'comment', name: 'Eve', text: 'CORNER' },
  { type: 'comment', name: 'Finn', text: 'BELT' }]); // nothing active; depth words do not side anyone
s = await state();
check('DUCK/CORNER/BELT with nothing active: no-op, no XP, charge untouched, nobody sided, HP untouched',
  s.duckWins === 0 && s.cornerWins === 0 && s.beltClaims === 0 && s.charge === 0 &&
  !s.crew.Dan && !s.crew.Eve && !s.crew.Finn && s.supporters[1] === 0 && s.supporters[2] === 0 &&
  s.hp[1] === 55 && s.hp[2] === 55,
  `charge=${s.charge} supporters=${s.supporters[1]}-${s.supporters[2]}`);
await comment('Hank', 'haymaker please'); // exact-word only: plain unsided chat + charge, reminder only
s = await state();
check('"haymaker please" is not a command: charge 3, Hank 1 XP, no claim, Hank still unsided',
  s.charge === 3 && s.claims === 0 && s.crew.Hank.xp === 1 && !s.sides.Hank, `charge=${s.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' }, { type: 'comment', name: 'Liam', text: '2' },
  { type: 'comment', name: 'Maya', text: '1' }, { type: 'comment', name: 'Noah', text: '2' }]);
s = await state();
check('side picks by 1/2: 2v2 supporters in intro, charge 12 (chat charge), Ava 1 XP',
  s.supporters[1] === 2 && s.supporters[2] === 2 && s.phase === 'intro' && s.charge === 12 && s.crew.Ava.xp === 1,
  `supporters=${s.supporters[1]}-${s.supporters[2]} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'fight', 24); // 2.8s intro
check('intro timer starts the fight', s.phase === 'fight', `phase=${s.phase}`);
await comment('Ava', 'take that!'); // punch: HP2 54
await comment('Liam', 'right back!'); // punch: HP1 54
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // flurry 5: HP2 49, charge +2
s = await gift('Liam', 10);   // small heavy 5: HP1 49, charge +6
s = await gift('Maya', 199);  // medium combo 15: HP2 34, charge +10
await emit([{ type: 'share', name: 'Noah' }]); // jab 2: HP1 47, charge +5
await emit([{ type: 'follow', name: 'Zoe' }]); // pending heavy, charge +5
await comment('Zoe', '2'); // pick + punch 1 + follow heavy 5: HP1 41, charge +3
s = await state();
check('punch/flurry/gifts/share/follow unchanged: HP 41/34, charge 43, supporters 2-3, flurry counted',
  s.hp[1] === 41 && s.hp[2] === 34 && s.charge === 43 && s.supporters[1] === 2 && s.supporters[2] === 3 &&
  s.flurries === 1 && s.totalGifts === 2 && s.totalShares === 1 && s.totalFollows === 1 && s.corner === null,
  `hp=${s.hp[1]}/${s.hp[2]} charge=${s.charge} supporters=${s.supporters[1]}-${s.supporters[2]}`);

// ---- 3) JAB/HOOK corner-style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'JAB' },
  { type: 'comment', name: 'Ben', text: 'hook' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'JAB' }]);
s = await state();
check('JAB leading 2-1 but under 3: no style yet, voters +2 XP, charge untouched, nobody sided',
  s.mode === null && s.jabVotes === 2 && s.hookVotes === 1 && s.crew.Ava.xp === 2 && s.charge === 0 &&
  s.supporters[1] === 0 && s.supporters[2] === 0,
  `mode=${s.mode} votes=${s.jabVotes}-${s.hookVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HOOK' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'HOOK' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.jabVotes === 1 && s.hookVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.jabVotes}-${s.hookVotes}`);
await comment('Dave', 'HOOK'); // third hook vote
s = await state();
check('first to 3: HOOK style for ~45s, votes reset',
  s.mode === 'hook' && s.jabVotes === 0 && s.hookVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // hook: like charge double +20 (intro: no flurry damage)
s = await state();
check('HOOK effect: 200 likes charge double (+20), HP untouched in intro',
  s.charge === 20 && s.hp[1] === 55 && s.hp[2] === 55, `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'JAB' },
  { type: 'comment', name: 'Jack', text: 'JAB' }, { type: 'comment', name: 'Kim', text: 'JAB' }]);
s = await state();
check('fresh vote first to 3: JAB style replaces HOOK', s.mode === 'jab' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // jab: share charge double +10
s = await state();
check('JAB effect: share charges double (20->30), Eve 3 XP', s.charge === 30 && s.crew.Eve.xp === 3,
  `charge=${s.charge}`);
await emit([{ type: 'follow', name: 'Finn' }]); // jab: follow charge double +10, pending heavy
s = await state();
check('JAB effect: follow charges double (30->40), Finn heavy pending',
  s.charge === 40 && s.pendingHeavy.includes('Finn'), `charge=${s.charge}`);

// ---- 4) HAYMAKER pumps then claims at 60+; GOLDEN BELT at 5th gift ----
await reset();
await comment('Mia', 'HAYMAKER'); // under 60: pumps the crowd +6, no XP, no side
s = await state();
check('HAYMAKER under 60 adds charge: 6, no claim, no XP, Mia unsided',
  s.charge === 6 && s.claims === 0 && !s.crew.Mia && !s.sides.Mia, `charge=${s.charge}`);
for (const n of ['Ava', 'Liam', 'Maya', 'Noah']) s = await gift(n, 10); // charge 12/18/24/30, gifts 1-4, auto-sided 2-2
check('charge charged to 30 (pump+gifts), supporters 2-2, no golden belt yet',
  s.charge === 30 && s.giftsSeen === 4 && s.goldenPending === 0 && s.supporters[1] === 2 && s.supporters[2] === 2,
  `charge=${s.charge} supporters=${s.supporters[1]}-${s.supporters[2]}`);
s = await gift('Ethan', 10); // 5th gift: golden belt drops, charge 36, supporters 3-2
check('5th gift: GOLDEN BELT pending, charge 36',
  s.goldenPending === 1 && s.charge === 36, `golden=${s.goldenPending} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // charge +10 = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // charge 56
await comment('Heidi', 'hello ring'); // plain chat charge +3 = 59
await comment('Nina', 'HAYMAKER'); // crowd pump +6 = 65 (HAYMAKER window)
s = await state();
check('likes/share/follow/chat/pump charge to 65 (HAYMAKER window)',
  s.charge === 65, `charge=${s.charge} phase=${s.phase}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows HAYMAKER ready/vote/belt/rank',
  /HAYMAKER 65/.test(stripDom.charge) && /JAB 0/.test(stripDom.vote) &&
  /BELT/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '082-feature.png') });
s = await pollUntil(x => x.phase === 'fight', 24);
await comment('Vic', 'HAYMAKER'); // claim: auto-backs trailing AZURE, +6 HP (55->61), 10 dmg (RUBY 55->45), Vic 10 XP
s = await state();
check('HAYMAKER at 65 mid-fight: charge spent, Vic sided AZURE, HP 45/61, Vic 10 XP',
  s.claims === 1 && s.charge === 0 && s.sides.Vic === 2 && s.hp[1] === 45 && s.hp[2] === 61 && s.crew.Vic.xp === 10,
  `claims=${s.claims} hp=${s.hp[1]}/${s.hp[2]} vicSide=${s.sides.Vic}`);
await comment('Vic', 'BELT'); // claims golden belt: AZURE +12 cap 65, shield up
s = await state();
check('BELT claims golden belt: shield up, AZURE 61->65 (cap), Vic 25 XP Cutman on top',
  s.beltClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.hp[2] === 65 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.beltClaims} hp2=${s.hp[2]} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) BOTTLE chant x3 distinct vs DUCK x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
await emit([{ type: 'comment', name: 'Chaos1', text: 'BOTTLE' },
  { type: 'comment', name: 'Chaos2', text: 'BOTTLE' },
  { type: 'comment', name: 'Chaos1', text: 'BOTTLE' }]); // duplicate chanter
s = await state();
check('BOTTLE x2 distinct (duplicate ignored): chant at 2/3, no bottle thrown yet',
  s.bottleVotes === 2 && s.hazards === 0 && s.hazardActive === false, `bottle=${s.bottleVotes}`);
await comment('Chaos3', 'BOTTLE'); // 3rd distinct chanter throws it
s = await state();
check('3rd BOTTLE hurls the bottle: hazard on, DUCK open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.duck === 0 && s.bottleVotes === 0,
  `hazards=${s.hazards} duck=${s.duck}`);
await comment('Chaos4', 'BOTTLE'); // active / 20s cooldown
s = await state();
check('BOTTLE inside cooldown is a no-op', s.hazards === 1 && s.bottleVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'DUCK' },
  { type: 'comment', name: 'L2', text: 'DUCK' },
  { type: 'comment', name: 'L2', text: 'DUCK' }]); // duplicate
s = await state();
check('DUCK x2 distinct (duplicate ignored): bottle still flying at 2/3',
  s.duck === 2 && s.duckWins === 0 && s.hazardActive === true, `duck=${s.duck}`);
await comment('L3', 'DUCK');
s = await state();
check('3rd DUCK saves the fighters: +10 charge, bottle spent, duckers +5 XP each, HP untouched',
  s.duckWins === 1 && s.duck === null && s.hazardActive === false &&
  s.charge === 16 && s.crew.L1.xp === 5 && s.hp[1] === 55 && s.hp[2] === 55,
  `wins=${s.duckWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
// fresh names: engine comment-dedupe (1200ms) would eat repeats of the S5 names
await emit([{ type: 'comment', name: 'Hana', text: '1' },
  { type: 'comment', name: 'Ivan', text: '2' }]);
await emit(['Rowdy1', 'Rowdy2', 'Rowdy3'].map(name => ({ type: 'comment', name, text: 'BOTTLE' })));
s = await state();
check('hazard screenshot setup state: bottle flying, supporters 1-1, charge 6',
  s.hazardActive === true && s.supporters[1] === 1 && s.supporters[2] === 1 && s.charge === 6,
  `hazard=${s.hazardActive} supporters=${s.supporters[1]}-${s.supporters[2]} charge=${s.charge}`);
await page.waitForTimeout(1200); // let the compositor catch up under swiftshader load
await page.screenshot({ path: path.join(OUT, '082-hazard.png') });

// ---- 6) bottle expiry penalty: smashes down, both fighters winded ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6, HP 55/55
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'BOTTLE' })));
s = await state();
check('expiry setup: bottle flying, HP 55/55',
  s.hazardActive === true && s.duck === 0 && s.hp[1] === 55 && s.hp[2] === 55, `hp=${s.hp[1]}/${s.hp[2]}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered, mid-fight
check('bottle expiry: smashes down mid-fight, both fighters -8 HP (55->47), bottle spent',
  s.hazardWins === 1 && s.duck === null && s.hp[1] === 47 && s.hp[2] === 47 && s.phase === 'fight',
  `wins=${s.hazardWins} hp=${s.hp[1]}/${s.hp[2]} phase=${s.phase}`);

// ---- 7) CORNER x3 trailing-fighter comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
s = await pollUntil(x => x.phase === 'fight', 24);
s = await gift('Ava', 199); // special combo 15: HP2 40, charge 16
s = await gift('Ava', 10);  // heavy 5: HP2 35, trails by 20, charge 22
s = await pollUntil(x => x.corner !== null, 12);
check('trailing fighter: CORNER opens for AZURE (side 2)',
  s.corner === 0 && s.cornerTarget === 2 && s.charge === 22 && s.hp[1] === 55 && s.hp[2] === 35,
  `corner=${s.corner} target=${s.cornerTarget} charge=${s.charge} hp=${s.hp[1]}/${s.hp[2]}`);
await emit([{ type: 'comment', name: 'W1', text: 'CORNER' },
  { type: 'comment', name: 'W2', text: 'CORNER' }, { type: 'comment', name: 'W2', text: 'CORNER' }]); // duplicate
s = await state();
check('CORNER x2 distinct (duplicate ignored): still open at 2/3',
  s.corner === 2 && s.cornerWins === 0, `corner=${s.corner}`);
await comment('W3', 'CORNER');
s = await state();
check('3rd CORNER lifts AZURE: 35->53 HP, comeback spent, corner crew +10 XP',
  s.cornerWins === 1 && s.corner === null && s.cornerUsed === true &&
  s.hp[2] === 53 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.cornerWins} hp2=${s.hp[2]}`);
await page.screenshot({ path: path.join(OUT, '082-comeback.png') });

// ---- 8) charge hitting 100 unspent mid-fight: OVERCHARGE ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
await emit(Array.from({ length: 8 }, () => ({ type: 'like', name: 'Grace', count: 200 }))); // charge +80 = 86 (intro)
await emit([{ type: 'share', name: 'Ava' }]); // charge 91
await comment('Heidi', 'hello ring'); // charge 94
await comment('Ivan', 'hello ring'); // charge 97
s = await state();
check('charge at 97 in intro, no overcharge yet, HP untouched',
  s.charge === 97 && s.overflows === 0 && s.hp[1] === 55 && s.hp[2] === 55 && s.phase === 'intro',
  `charge=${s.charge} phase=${s.phase}`);
s = await pollUntil(x => x.phase === 'fight', 24);
await comment('Judy', 'hello ring'); // plain chat +3 = 100 unspent -> overcharge (HAYMAKER would claim at 97)
s = await state();
check('charge hitting 100 unspent mid-fight: OVERCHARGE, charge spent, both winded 55->49 (floor 1, no K.O.)',
  s.overflows === 1 && s.charge === 0 && s.hp[1] === 49 && s.hp[2] === 49 && s.phase === 'fight',
  `overflows=${s.overflows} hp=${s.hp[1]}/${s.hp[2]}`);

// ---- 9) bottle expiry penalty absorbed by golden-belt shield ----
await reset();
await comment('Ruby', '1'); // charge 3, Ruby 1 XP, side 1
for (let i = 0; i < 5; i++) s = await gift('Ruby', 10); // charge 33, belt pending, Ruby 26 XP
await comment('Vic', 'BELT'); // auto-backs AZURE: HP2 65, shield up
s = await state();
check('shield setup: belt claimed, shield up, charge 33, HP 55/65, Ruby 26 XP',
  s.shield === true && s.beltClaims === 1 && s.charge === 33 &&
  s.hp[1] === 55 && s.hp[2] === 65 && s.crew.Ruby.xp === 26,
  `charge=${s.charge} hp=${s.hp[1]}/${s.hp[2]} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'BOTTLE' })));
s = await state();
check('bottle incoming for shield test', s.hazardActive === true && s.duck === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered, mid-fight
check('bottle expiry: golden shield absorbs it (shield spent, charge/HP untouched)',
  s.hazardWins === 1 && s.duck === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.charge === 33 && s.hp[1] === 55 && s.hp[2] === 65,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge} hp=${s.hp[1]}/${s.hp[2]}`);

// ---- 10) Corner Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Cutman on top), charge fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Cutman' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('082-punch-battle-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) round rollover re-arms CORNER; charge/crew persist ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
s = await pollUntil(x => x.phase === 'fight', 24);
s = await gift('Ava', 199); s = await gift('Ava', 10); // HP2 35, charge 22, CORNER opens
s = await pollUntil(x => x.corner !== null, 12);
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'CORNER' }))); // spent, HP2 53
s = await state();
check('round-1 setup: CORNER spent for AZURE, charge 22, HP 55/53',
  s.cornerUsed === true && s.cornerWins === 1 && s.charge === 22 && s.round === 1 && s.hp[2] === 53,
  `used=${s.cornerUsed} charge=${s.charge} hp=${s.hp[1]}/${s.hp[2]}`);
s = await pollUntil(x => x.round >= 2 && x.phase === 'intro', 96); // timer decision + K.O. break
check('round rollover: round 2 intro, RUBY took round 1 on decision, CORNER re-armed, charge/crew persist (Ava 14 XP)',
  s.round === 2 && s.phase === 'intro' && s.wins[1] === 1 && s.wins[2] === 0 &&
  s.cornerUsed === false && s.corner === null && s.charge === 22 && s.crew.Ava.xp === 14 &&
  s.hp[1] === 55 && s.hp[2] === 55,
  `round=${s.round} phase=${s.phase} charge=${s.charge} wins=${s.wins[1]}-${s.wins[2]}`);
s = await pollUntil(x => x.phase === 'fight', 24);
s = await gift('Ava', 199); s = await gift('Ava', 10); // HP2 35 again, charge 38
s = await pollUntil(x => x.corner !== null, 12);
check('new round: CORNER opens again for trailing AZURE',
  s.corner === 0 && s.cornerTarget === 2 && s.charge === 38,
  `corner=${s.corner} target=${s.cornerTarget} charge=${s.charge}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['1', '2', 'hello', 'JAB', 'HOOK', 'HAYMAKER', 'BOTTLE', 'DUCK', 'CORNER', 'BELT'];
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
await page.waitForTimeout(200);
s = await state();
check('flood survived, caps hold, depth state sane (charge 71, votes 2-2, BOTTLE chant 2/3, supporters 3-3, 11 crew, HP untouched in intro)',
  s.totalGifts === 3 && s.charge === 71 && s.claims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.supporters[1] === 3 && s.supporters[2] === 3 &&
  Object.keys(s.crew).length === 11 && s.hp[1] === 55 && s.hp[2] === 55 &&
  s.mode === null && s.jabVotes === 2 && s.hookVotes === 2 &&
  s.hazards === 0 && s.bottleVotes === 2,
  `gifts=${s.totalGifts} charge=${s.charge} supporters=${s.supporters[1]}-${s.supporters[2]} crew=${Object.keys(s.crew).length} mode=${s.mode} votes=${s.jabVotes}-${s.hookVotes} bottle=${s.bottleVotes}`);
await page.screenshot({ path: path.join(OUT, '082-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '082-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-082: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
