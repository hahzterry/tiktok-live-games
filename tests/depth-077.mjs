// Depth proof for 077-mars-legion: node tests/depth-077.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ION CORE charge IGNITE claim 60-99 / 100 meltdown,
// BLAST/MARCH first-to-3 doctrine vote with real charge+claim effects,
// STORM x3 spotters vs BRACE x3 + expiry scattering soldiers, RALLY x3
// comeback for the trailing reinforcer, GOLDEN AEGIS POD every 5 gifts
// +shield, Legion XP ranks persisted in localStorage), normal vote/join/
// gift/like/follow/share flow unchanged, level transition re-arming RALLY
// while ion/crew persist, 0 pageerrors, screenshots
// tests/screenshots/depth/077-*.png.
// Level timers are test-shortened (run 1.2s, vote 2.8s, ceremony 14s), so
// exact soldier counts are asserted inside one gate window after a reset;
// gift soldiers land through the 300ms gift queue, so sections wait for it.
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
const URL1 = `http://127.0.0.1:${port}/games/077-mars-legion/?sim=1`;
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
async function gift(name, coins, waitMs = 450) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(waitMs);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const pts = (s, name) => (s.topReinforcers.find(t => t.name === name) || {}).points;

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: ion 0, no votes/mode, no storm/rally/aegis/shield/crew, periodic storm armed, level 1, 10 AI soldiers',
  s.ion === 0 && s.ionClaims === 0 && s.blastVotes === 0 && s.marchVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.aegisShield === false &&
  s.topCrew === null && s.level === 1 && s.soldiers === 10 && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `ion=${s.ion} mode=${s.mode} hazardInMs=${s.hazardInMs} soldiers=${s.soldiers}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ml-header'),
    scene: r('#ml-scene'), cta: document.getElementById('ml-cta').textContent, ctaBottom: r('#ml-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk, was 1006 before), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches IGNITE/BRACE/AEGIS', /IGNITE/.test(rects.cta) && /BRACE/.test(rects.cta) && /AEGIS/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '077-idle.png') });

// ---- 2) normal join/vote/gift/like unchanged; inactive depth words are no-ops ----
await reset();
await comment('Ava', 'JOIN'); // enlist, ion 3
await comment('Liam', '1'); // run phase: enlists gate 1, ion 6
s = await gift('Ava', 10); // small pod +2, ion 12, Ava 6 XP
check('JOIN+vote-enlist+gift: soldiers 14, ion 12, Ava/Liam named, Ava 6 XP',
  s.soldiers >= 14 && s.ion === 12 && s.namedSoldiers.includes('Ava') &&
  s.namedSoldiers.includes('Liam') && s.crew.Ava.xp === 6,
  `soldiers=${s.soldiers} ion=${s.ion}`);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // morale 100, bonus soldier, ion +5
s = await state();
check('100 likes: morale 100, bonus soldier (>=15), ion 17', s.morale === 100 && s.soldiers >= 15 && s.ion === 17,
  `morale=${s.morale} soldiers=${s.soldiers} ion=${s.ion}`);
await emit([ // BRACE no storm, RALLY not open, AEGIS none pending, STORM <3 crew
  { type: 'comment', name: 'Cleo', text: 'BRACE' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'AEGIS' }, { type: 'comment', name: 'Finn', text: 'STORM' }]);
s = await state();
check('BRACE/RALLY/AEGIS/STORM with nothing active: no-op, no XP, ion/soldiers untouched',
  s.braceWins === 0 && s.rallyWins === 0 && s.aegisClaims === 0 && s.hazards === 0 && s.stormCalls === 0 &&
  s.ion === 17 && s.soldiers >= 15 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `ion=${s.ion} soldiers=${s.soldiers}`);
await comment('Hank', 'ignite please'); // exact-word only: plain chat charge
s = await state();
check('"ignite please" is not a command: ion 20, Hank 1 XP, no claim, not enlisted',
  s.ion === 20 && s.ionClaims === 0 && s.crew.Hank.xp === 1 && !s.namedSoldiers.includes('Hank'), `ion=${s.ion}`);
const beforeFollow = (await state()).soldiers;
await emit([{ type: 'follow', name: 'Ethan' }]); // gold visor soldier, ion 25
s = await state();
check('follow unchanged: Ethan gold visor, soldiers +1, ion 25, Ethan 5 XP',
  s.soldiers === beforeFollow + 1 && s.goldVisors === 1 && s.ion === 25 && s.crew.Ethan.xp === 5,
  `soldiers=${s.soldiers} ion=${s.ion}`);
const beforeShare = (await state()).soldiers;
await emit([{ type: 'share', name: 'Noah' }]); // enlist +2 soldiers, ion 30
s = await state();
check('share unchanged: soldiers +3, ion 30, Noah 3 XP',
  s.soldiers === beforeShare + 3 && s.ion === 30 && s.crew.Noah.xp === 3,
  `soldiers=${s.soldiers} ion=${s.ion}`);

// ---- 3) BLAST/MARCH doctrine vote: switchable, first to 3, both charge effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BLAST' },
  { type: 'comment', name: 'Ben', text: 'march' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BLAST' }]);
s = await state();
check('BLAST leading 2-1 but under 3: no doctrine yet, voters enlisted +2 XP, ion untouched',
  s.mode === null && s.blastVotes === 2 && s.marchVotes === 1 && s.crew.Ava.xp === 2 && s.ion === 0 && s.soldiers >= 13,
  `mode=${s.mode} votes=${s.blastVotes}-${s.marchVotes} soldiers=${s.soldiers}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MARCH' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MARCH' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no doctrine, no double XP',
  s.mode === null && s.blastVotes === 1 && s.marchVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.blastVotes}-${s.marchVotes}`);
await comment('Dave', 'MARCH'); // third march vote
s = await state();
check('first to 3: MARCH doctrine for ~45s, votes reset',
  s.mode === 'march' && s.blastVotes === 0 && s.marchVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // march: share ion double +10
s = await state();
check('MARCH effect: share charges ion double (+10), Eve 3 XP', s.ion === 10 && s.crew.Eve.xp === 3, `ion=${s.ion}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'BLAST' },
  { type: 'comment', name: 'Jack', text: 'BLAST' }, { type: 'comment', name: 'Kim', text: 'BLAST' }]);
s = await state();
check('fresh vote first to 3: BLAST doctrine replaces MARCH', s.mode === 'blast' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
const beforeBlastLike = (await state()).soldiers;
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // blast: like ion double +20
s = await state();
check('BLAST effect: 200 likes charge ion double (10->30), morale 200, 2 bonus soldiers',
  s.ion === 30 && s.morale === 200 && s.soldiers === beforeBlastLike + 2, `ion=${s.ion} soldiers=${s.soldiers}`);

// ---- 4) IGNITE taps then claims at 60+; GOLDEN AEGIS POD at 5th gift ----
await reset();
await comment('Mia', 'IGNITE'); // under 60: stokes core +6, enlists, no XP
s = await state();
check('IGNITE under 60 adds ion: 6, no claim, Mia enlisted, no XP',
  s.ion === 6 && s.ionClaims === 0 && s.soldiers === 11 && !s.crew.Mia, `ion=${s.ion} soldiers=${s.soldiers}`);
s = await gift('Ava', 10, 150);   // ion 12, gifts 1
s = await gift('Liam', 10, 150);  // ion 18, gifts 2
s = await gift('Ava', 10, 150);   // ion 24, gifts 3
s = await gift('Liam', 10, 800);  // ion 30, gifts 4, queue drained
check('ion charged to 30 (tap+gifts), soldiers 21, no golden pod yet',
  s.ion === 30 && s.giftsSeen === 4 && s.goldenPending === 0 && s.soldiers === 21,
  `ion=${s.ion} soldiers=${s.soldiers}`);
s = await gift('Ava', 10); // 5th gift: golden aegis pod drops, ion 36
check('5th gift: GOLDEN AEGIS POD pending, ion 36 (soldiers +2 pod, gate may also resolve +2)',
  s.goldenPending === 1 && s.ion === 36 && s.soldiers >= 23, `golden=${s.goldenPending} ion=${s.ion} soldiers=${s.soldiers}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // ion +10 = 46, +2 bonus soldiers
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // ion 56, share +2, Liam gold
await comment('Heidi', 'hello mars'); // plain chat charge +3 = 59
await comment('Nina', 'IGNITE'); // core stoking +6 = 65 (IGNITE window), Nina enlists
s = await state();
check('likes/share/follow/chat/tap charge ion to 65 (IGNITE window), soldiers >=28',
  s.ion === 65 && s.soldiers >= 28, `ion=${s.ion} soldiers=${s.soldiers}`);
const stripDom = await page.evaluate(() => ({
  ion: document.getElementById('d-ion').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows IGNITE ready/vote/aegis/rank',
  /IGNITE 65/.test(stripDom.ion) && /BLAST 0/.test(stripDom.vote) &&
  /AEGIS/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.waitForTimeout(700); // engine legend/MVP stack settles below the strip
await page.screenshot({ path: path.join(OUT, '077-feature.png') });
const beforeClaim = (await state()).soldiers; // gate/boss may move ranks during the screenshot
await comment('Vic', 'IGNITE'); // claim: ion spent, Vic enlists +3 soldiers, Vic 10 XP
s = await state();
check('IGNITE at 65: core claimed, ion spent, soldiers +4 (Vic + 3), Vic 16 pts, Vic 10 XP, lastIgnite +3',
  s.ionClaims === 1 && s.ion === 0 && s.soldiers === beforeClaim + 4 && pts(s, 'Vic') === 16 &&
  s.crew.Vic.xp === 10 && s.lastIgnite.soldiers === 3 && s.lastIgnite.bossDamage === 0,
  `claims=${s.ionClaims} soldiers=${s.soldiers} vicPts=${pts(s, 'Vic')}`);
const beforeAegis = (await state()).soldiers;
await comment('Vic', 'AEGIS'); // claims golden pod: +2 soldiers, gold visor, shield
s = await state();
check('AEGIS claims golden pod: shield up, soldiers +2, Vic gold, Vic 25 XP Corporal, top crew',
  s.aegisClaims === 1 && s.goldenPending === 0 && s.aegisShield === true && s.soldiers === beforeAegis + 2 &&
  s.goldVisors === 2 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.aegisClaims} soldiers=${s.soldiers} gold=${s.goldVisors} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) doctrine claim rewards: BLAST scorches Titan, MARCH drops 5 ----
await reset();
await emit(['Ava', 'Ben', 'Cleo'].map(name => ({ type: 'comment', name, text: 'BLAST' })));
s = await gift('Ava', 999); // large: orbital strike 75->45, ion 14
await emit(Array.from({ length: 16 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'hello' }))); // ion 62
s = await state();
check('BLAST claim setup: doctrine blast, ion 62, Titan 45 HP, soldiers 13',
  s.mode === 'blast' && s.ion === 62 && s.bossHp === 45 && s.soldiers >= 13,
  `mode=${s.mode} ion=${s.ion} boss=${s.bossHp} soldiers=${s.soldiers}`);
const beforeBlastClaim = (await state()).soldiers;
await comment('Dana', 'IGNITE');
s = await state();
check('BLAST IGNITE claim: +4 soldiers (Dana + 3), Titan scorched 45->35',
  s.ionClaims === 1 && s.soldiers === beforeBlastClaim + 4 && s.bossHp === 35 &&
  s.lastIgnite.soldiers === 3 && s.lastIgnite.bossDamage === 10 && s.lastIgnite.mode === 'blast',
  `soldiers=${s.soldiers} boss=${s.bossHp} last=${JSON.stringify(s.lastIgnite)}`);
await emit(['Ivy', 'Jack', 'Kim'].map(name => ({ type: 'comment', name, text: 'MARCH' })));
await emit(Array.from({ length: 20 }, (_, i) => ({ type: 'comment', name: 'D' + i, text: 'hello' }))); // ion 60
s = await state();
check('MARCH claim setup: doctrine march, ion 60, soldiers 20, Titan still 35',
  s.mode === 'march' && s.ion === 60 && s.soldiers >= 20 && s.bossHp === 35,
  `mode=${s.mode} ion=${s.ion} soldiers=${s.soldiers} boss=${s.bossHp}`);
const beforeMarchClaim = (await state()).soldiers;
await comment('Erin', 'IGNITE');
s = await state();
check('MARCH IGNITE claim: +6 soldiers (Erin + 5), no Titan damage',
  s.ionClaims === 2 && s.soldiers === beforeMarchClaim + 6 && s.bossHp === 35 &&
  s.lastIgnite.soldiers === 5 && s.lastIgnite.bossDamage === 0 && s.lastIgnite.mode === 'march',
  `soldiers=${s.soldiers} boss=${s.bossHp} last=${JSON.stringify(s.lastIgnite)}`);

// ---- 6) STORM x3 spotters vs BRACE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // ion 9, crew 3
await emit([{ type: 'comment', name: 'Chaos1', text: 'STORM' },
  { type: 'comment', name: 'Chaos1', text: 'STORM' }, // duplicate spotter
  { type: 'comment', name: 'Chaos2', text: 'STORM' }]);
s = await state();
check('STORM x2 distinct spotters (duplicate ignored): storm gathering 2/3, not yet landed',
  s.stormCalls === 2 && s.hazards === 0 && s.hazardActive === false, `calls=${s.stormCalls} hazards=${s.hazards}`);
await comment('Chaos3', 'STORM');
s = await state();
check('3rd STORM spotter lands it: hazard on, BRACE open, spotter tally up, spotters enlisted',
  s.hazardActive === true && s.hazards === 1 && s.brace === 0 && s.stormCalls === 0 &&
  s.soldiers >= 13 && s.topStormSpotter.name === 'Chaos3',
  `hazards=${s.hazards} brace=${s.brace} soldiers=${s.soldiers}`);
await comment('Chaos4', 'STORM'); // active / 20s cooldown
s = await state();
check('STORM inside cooldown is a no-op', s.hazards === 1 && s.stormCalls === 0 && !s.namedSoldiers.includes('Chaos4'),
  `hazards=${s.hazards} calls=${s.stormCalls}`);
await emit([{ type: 'comment', name: 'L1', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' }]); // duplicate
s = await state();
check('BRACE x2 distinct (duplicate ignored): storm still blowing at 2/3',
  s.brace === 2 && s.braceWins === 0 && s.hazardActive === true, `brace=${s.brace}`);
const beforeBrace = (await state()).soldiers;
await comment('L3', 'BRACE');
s = await state();
check('3rd BRACE locks the shield line: +10 ion (19), brace crew +5 XP each, L3 enlists',
  s.braceWins === 1 && s.brace === null && s.hazardActive === false &&
  s.ion === 19 && s.soldiers === beforeBrace + 1 && s.crew.L1.xp === 5,
  `wins=${s.braceWins} ion=${s.ion} soldiers=${s.soldiers}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'STORM' })));
await page.screenshot({ path: path.join(OUT, '077-hazard.png') });

// ---- 7) storm expiry penalty: 3 soldiers scatter ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // ion 9, crew 3
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'STORM' })));
s = await state();
check('expiry setup: storm blowing, soldiers 13, no storm losses yet',
  s.hazardActive === true && s.brace === 0 && s.soldiers >= 13 && s.stormLosses === 0,
  `soldiers=${s.soldiers}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('storm expiry: 3 soldiers scattered, storm spent',
  s.hazardWins === 1 && s.brace === null && s.stormLosses === 3,
  `wins=${s.hazardWins} losses=${s.stormLosses} soldiers=${s.soldiers} phase=${s.phase}`);

// ---- 8) RALLY x3 trailing-reinforcer comeback ----
await reset();
await gift('Ava', 999); // large: Ava 81 pts leads, ion 14
s = await gift('Liam', 10); // Liam 11 pts trails by 70, ion 20
s = await pollUntil(x => x.rally === 0, 20);
check('trailing reinforcer: RALLY opens for Liam',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.ion === 20 && pts(s, 'Ava') === 81 && pts(s, 'Liam') === 11,
  `rally=${s.rally} target=${s.rallyTarget} ion=${s.ion}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
const beforeRally = (await state()).soldiers;
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY lifts Liam: gold visor, 11->31 pts, +3 soldiers (W3 + 2), comeback spent, ralliers +10 XP',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true && pts(s, 'Liam') === 31 &&
  s.goldVisors === 1 && s.soldiers === beforeRally + 3 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} liamPts=${pts(s, 'Liam')} soldiers=${beforeRally}->${s.soldiers}`);
await page.screenshot({ path: path.join(OUT, '077-comeback.png') });

// ---- 9) ion hitting 100 unspent: MELTDOWN ----
await reset();
await comment('Ava', 'hello'); // ion 3
s = await gift('Ava', 199); // medium +5 soldiers, ion 13, soldiers 16
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'hello' }))); // ion 97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // ion +2 = 99, morale 40
s = await state();
check('ion at 99 (IGNITE-window edge), no meltdown yet', s.ion === 99 && s.overflows === 0 && s.soldiers >= 16,
  `ion=${s.ion} soldiers=${s.soldiers}`);
const beforeMeltdown = (await state()).soldiers;
await comment('C99', 'hello'); // plain chat charge +3 = 102 unspent -> meltdown
s = await state();
check('ion hitting 100 unspent: MELTDOWN, ion spent, 2 soldiers scattered',
  s.overflows === 1 && s.ion === 0 && s.meltdownLosses === 2 && s.soldiers === beforeMeltdown - 2,
  `overflows=${s.overflows} losses=${s.meltdownLosses} soldiers=${s.soldiers}`);

// ---- 10) storm expiry penalty absorbed by golden aegis shield ----
await reset();
await comment('Ruby', 'hello'); // ion 3, Ruby 1 XP
for (let i = 0; i < 5; i++) await gift('Ruby', 10, 150); // ion 33, aegis pending, Ruby 26 XP
await page.waitForTimeout(900); // gift queue drains: soldiers 21
await comment('Vic', 'AEGIS'); // gold visor +2 soldiers + shield
await comment('Nina', 'hello'); // 3rd crew so STORM can be spotted, ion 36
s = await state();
check('shield setup: aegis claimed, shield up, ion 36, soldiers >=24 (gate may resolve), Ruby 26 XP',
  s.aegisShield === true && s.aegisClaims === 1 && s.ion === 36 && s.soldiers >= 24 && s.crew.Ruby.xp === 26,
  `ion=${s.ion} shield=${s.aegisShield} soldiers=${s.soldiers}`);
await emit(['S1', 'S2', 'S3'].map(name => ({ type: 'comment', name, text: 'STORM' })));
s = await state();
check('storm incoming for shield test', s.hazardActive === true && s.brace === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('storm expiry: aegis shield absorbs it (no scatter, shield spent)',
  s.hazardWins === 1 && s.brace === null && s.aegisShield === false &&
  s.shieldedPenalties === 1 && s.stormLosses === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} losses=${s.stormLosses}`);

// ---- 11) Legion XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: Legion XP restored from localStorage (Ruby 26 XP Corporal on top), ion fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Corporal' && s.ion === 0,
  `topCrew=${JSON.stringify(s.topCrew)} ion=${s.ion}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('077-mars-legion-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 12) level transition re-arms RALLY; ion/crew persist ----
await reset();
await gift('Ava', 999);
await gift('Liam', 10); // RALLY opens for Liam, ion 20
await pollUntil(x => x.rally === 0, 20);
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'RALLY' }))); // spent
s = await state();
check('level-1 setup: RALLY spent for Liam, ion 20, level 1',
  s.rallyUsed === true && s.rallyWins === 1 && s.ion === 20 && s.level === 1,
  `used=${s.rallyUsed} ion=${s.ion} level=${s.level}`);
// gates (8s) + Titan arena + 14s ceremony -> next level (or wipe restart)
s = await pollUntil(x => x.rallyUsed === false && x.phase === 'run', 180);
check('level transition: RALLY re-armed, ion/crew persist (Ava 20 XP)',
  s.rallyUsed === false && s.rally === null && s.ion === 20 && s.crew.Ava.xp === 20 &&
  (s.level >= 2 || s.wipes >= 1),
  `level=${s.level} wipes=${s.wipes} titans=${s.titansDown} ion=${s.ion} phase=${s.phase}`);
await gift('Ben', 999);
s = await gift('Cleo', 10); // Cleo trails Ben by 70 in the new level's race
s = await pollUntil(x => x.rally === 0, 20);
check('new level: RALLY opens again, this time for Cleo',
  s.rally === 0 && s.rallyTarget === 'Cleo',
  `rally=${s.rally} target=${s.rallyTarget} level=${s.level}`);

// ---- 13) flood ----
await reset();
const flood = [];
const texts = ['1', 'JOIN', 'BLAST', 'MARCH', 'IGNITE', 'STORM', 'BRACE', 'RALLY', 'AEGIS', 'hello'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await page.waitForTimeout(800); // gift queue drains
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(300);
s = await state();
// crew 11: engine duplicate-text suppression eats Fan10 '1' + Fan11 'JOIN'
check('flood survived, caps hold, depth state sane (ion 71, votes 2-2, storm gathering 2/3, 11 crew, soldiers >=35)',
  s.totalGifts === 3 && s.ion === 71 && s.ionClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.blastVotes === 2 && s.marchVotes === 2 &&
  s.hazards === 0 && s.stormCalls === 2 && s.soldiers >= 35,
  `gifts=${s.totalGifts} ion=${s.ion} crew=${Object.keys(s.crew).length} soldiers=${s.soldiers} mode=${s.mode} votes=${s.blastVotes}-${s.marchVotes} hazards=${s.hazards} calls=${s.stormCalls}`);
await page.screenshot({ path: path.join(OUT, '077-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '077-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-077: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
