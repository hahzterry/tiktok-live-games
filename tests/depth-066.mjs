// Depth proof for 066-horon: node tests/depth-066.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (RHYTHM charge SPIN 60-99 flourish +15 pts/+10 energy/
// tempo+8 / 100 STRING SNAP energy-12/tempo base/top contributor -10,
// KICK/SWAY first-to-3 vote with real effects, village RAIN vs COVER x3 +
// expiry penalty, ENCORE x3 trailing-dancer comeback, GOLDEN TRAY every
// 5 gifts front-of-circle+crown+shield, Dance Crew XP ranks persisted in
// localStorage), normal me-join + gift flow unchanged, ceremony celebration
// guard + next-dance auto-restart resetting depth, 0 pageerrors,
// screenshots tests/screenshots/depth/066-*.png. Energy/tempo decay, so
// assertions pin rhythm/contributor points/XP exactly and energy/tempo
// only where decay cannot move them.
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
const URL1 = `http://127.0.0.1:${port}/games/066-horon/?sim=1`;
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
  await page.waitForTimeout(480); // gift queue FIFO gap 350ms + run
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
check('idle defaults: rhythm 0, no votes/mode, no rain/encore/tray/shield/crew, periodic rain armed, dancing',
  s.rhythm === 0 && s.spinClaims === 0 && s.kickVotes === 0 && s.swayVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.encore === null && s.shield === false &&
  s.topCrew === null && s.phase === 'dancing' && s.rains === 0 &&
  s.rainInMs > 0 && s.rainInMs <= 50000,
  `rhythm=${s.rhythm} mode=${s.mode} rainInMs=${s.rainInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ho-header'), scene: r('#ho-scene'),
    cta: document.getElementById('ho-cta').textContent, ctaBottom: r('#ho-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1102px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1102 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches SPIN/COVER/TRAY', /SPIN/.test(rects.cta) && /COVER/.test(rects.cta) && /TRAY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '066-idle.png') });

// ---- 2) normal me-join + gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: rhythm +6, Ava join 5 + gift 10 pts, crown spotlight
check('normal join+gift: Ava/Liam dancing, rhythm 12, Ava 15 pts, spotlight Ava, Ava 6 XP, giftsSeen 1',
  s.dancers === 2 && s.rhythm === 12 && s.contributorPoints.Ava === 15 &&
  s.spotlight === 'Ava' && s.crew.Ava.xp === 6 && s.giftsSeen === 1 && s.mode === null,
  `rhythm=${s.rhythm} pts=${JSON.stringify(s.contributorPoints)}`);
await emit([ // COVER no rain, ENCORE not open, TRAY none pending, RAIN <3 crew
  { type: 'comment', name: 'Cleo', text: 'COVER' }, { type: 'comment', name: 'Dan', text: 'ENCORE' },
  { type: 'comment', name: 'Eve', text: 'TRAY' }, { type: 'comment', name: 'Finn', text: 'RAIN' }]);
s = await state();
check('COVER/ENCORE/TRAY/RAIN with nothing active: no-op, no XP, rhythm/pts untouched',
  s.coverWins === 0 && s.encoreWins === 0 && s.trayClaims === 0 && s.rains === 0 &&
  s.rhythm === 12 && s.contributorPoints.Ava === 15 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `rhythm=${s.rhythm} pts=${JSON.stringify(s.contributorPoints)}`);
await comment('Hank', 'spin please'); // exact-word only: normal chat charge
s = await state();
check('"spin please" is not a command: Hank not dancing, rhythm 15, Hank 1 XP, no spin',
  !s.dancerNames.includes('Hank') && s.rhythm === 15 &&
  s.spinClaims === 0 && s.crew.Hank.xp === 1,
  `rhythm=${s.rhythm} dancers=${JSON.stringify(s.dancerNames)}`);
await emit([{ type: 'follow', name: 'Maya' }]); // joins circle, rhythm +5
s = await state();
check('follow unchanged: Maya joins circle, rhythm 20, Maya 5 XP',
  s.dancers === 3 && s.rhythm === 20 && s.crew.Maya.xp === 5,
  `rhythm=${s.rhythm} dancers=${JSON.stringify(s.dancerNames)}`);

// ---- 3) KICK/SWAY vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'KICK' },
  { type: 'comment', name: 'Ben', text: 'sway' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'KICK' }]);
s = await state();
check('KICK leading 2-1 but under 3: no style yet, voters +2 XP, nobody joined the circle',
  s.mode === null && s.kickVotes === 2 && s.swayVotes === 1 && s.crew.Ava.xp === 2 &&
  s.dancers === 0,
  `mode=${s.mode} votes=${s.kickVotes}-${s.swayVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SWAY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SWAY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.kickVotes === 1 && s.swayVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.kickVotes}-${s.swayVotes}`);
await comment('Dave', 'SWAY'); // third sway vote
s = await state();
check('first to 3: SWAY style for ~45s, votes reset',
  s.mode === 'sway' && s.kickVotes === 0 && s.swayVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // sway: rhythm double +20
s = await state();
check('SWAY effect: 200 likes charge rhythm double (+20)', s.rhythm === 20, `rhythm=${s.rhythm}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'KICK' },
  { type: 'comment', name: 'Jack', text: 'KICK' }, { type: 'comment', name: 'Kim', text: 'KICK' }]);
s = await state();
check('fresh vote first to 3: KICK style replaces SWAY', s.mode === 'kick' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Eve', 10); // small gift: rhythm 20+6+5 kick bonus, Eve join5+kick5+gift10 pts
check('KICK effect: small gift rhythm 31 (6+5 bonus), Eve 20 pts (5+5+10), Eve 5 XP',
  s.rhythm === 31 && s.contributorPoints.Eve === 20 && s.crew.Eve.xp === 5,
  `rhythm=${s.rhythm} pts=${s.contributorPoints.Eve}`);

// ---- 4) SPIN taps then flourishes at 60+; GOLDEN TRAY at 5th gift ----
await reset();
await comment('Mia', 'SPIN'); // under 60: taps the beat +6, no join, no XP
s = await state();
check('SPIN under 60 adds rhythm: 6, no spin, Mia not dancing, no XP',
  s.rhythm === 6 && s.spinClaims === 0 && !s.dancerNames.includes('Mia') && !s.crew.Mia,
  `rhythm=${s.rhythm}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // rhythm 6
s = await gift('Ava', 10);   // rhythm 12, Ava 15 pts
s = await gift('Liam', 10);  // rhythm 18, Liam 15 pts
s = await gift('Ava', 10);   // rhythm 24, Ava 25 pts
s = await gift('Liam', 10);  // rhythm 30, Liam 25 pts
check('rhythm charged to 30 (chat+gifts), Ava/Liam 25 pts each, no tray yet',
  s.rhythm === 30 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.contributorPoints.Ava === 25 && s.contributorPoints.Liam === 25,
  `rhythm=${s.rhythm} pts=${JSON.stringify(s.contributorPoints)}`);
s = await gift('Ava', 10); // 5th gift: golden tray raised, rhythm 36, Ava 35 pts
check('5th gift: GOLDEN TRAY pending, rhythm 36, Ava 35 pts',
  s.goldenPending === 1 && s.rhythm === 36 && s.contributorPoints.Ava === 35,
  `golden=${s.goldenPending} rhythm=${s.rhythm}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 rhythm = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // rhythm 56, Ava +10 pts
await comment('Heidi', 'go dancers!'); // chat charge +3 = 59
await comment('Mia', 'SPIN'); // beat tap +6 = 65 (SPIN window)
s = await state();
check('likes/share/follow/chat/tap charge rhythm to 65 (SPIN window)',
  s.rhythm === 65, `rhythm=${s.rhythm}`);
const stripDom = await page.evaluate(() => ({
  rhythm: document.getElementById('d-rhythm').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SPIN ready/vote/tray/rank',
  /SPIN 65/.test(stripDom.rhythm) && /KICK 0/.test(stripDom.vote) &&
  /TRAY/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '066-feature.png') });
await comment('Ava', 'SPIN'); // flourish: +15 pts, spotlight, rhythm spent
s = await state();
check('SPIN at 65: flourish, rhythm spent, Ava 60 pts, spotlight Ava, Ava Step Keeper (29 XP), tempo up',
  s.spinClaims === 1 && s.rhythm === 0 && s.contributorPoints.Ava === 60 &&
  s.spotlight === 'Ava' && s.crew.Ava.xp === 29 && s.crew.Ava.rank === 2 && s.tempo > 96,
  `claims=${s.spinClaims} pts=${s.contributorPoints.Ava} tempo=${s.tempo}`);
await comment('Vic', 'TRAY'); // claims golden tray: joins front, +20 pts, shield
s = await state();
check('TRAY claims golden tray: Vic front of circle, shield up, Vic 25 pts, Vic 15 XP',
  s.trayClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.dancerNames[0] === 'Vic' && s.contributorPoints.Vic === 25 && s.crew.Vic.xp === 15,
  `claims=${s.trayClaims} dancers=${JSON.stringify(s.dancerNames)}`);

// ---- 5) village RAIN vs COVER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // rhythm 9, crew 3
await comment('Chaos1', 'RAIN');
s = await state();
check('RAIN spotted: hazard on, COVER open, spotter tally up',
  s.rainActive === true && s.rains === 1 && s.cover === 0 &&
  s.topRainCaller.name === 'Chaos1',
  `rains=${s.rains} cover=${s.cover}`);
await page.screenshot({ path: path.join(OUT, '066-hazard.png') });
await comment('Chaos2', 'RAIN'); // active / 20s cooldown
s = await state();
check('second RAIN inside cooldown is a no-op', s.rains === 1, `rains=${s.rains}`);
await emit([{ type: 'comment', name: 'L1', text: 'COVER' },
  { type: 'comment', name: 'L2', text: 'COVER' },
  { type: 'comment', name: 'L2', text: 'COVER' }]); // duplicate
s = await state();
check('COVER x2 distinct (duplicate ignored): shower still falling at 2/3',
  s.cover === 2 && s.coverWins === 0 && s.rainActive === true, `cover=${s.cover}`);
await comment('L3', 'COVER');
s = await state();
check('3rd COVER covers the circle: +10 rhythm, cover crew +5 XP each',
  s.coverWins === 1 && s.cover === null && s.rainActive === false &&
  s.rhythm === 19 && s.crew.L1.xp === 5,
  `wins=${s.coverWins} rhythm=${s.rhythm}`);

// ---- 6) rain expiry penalty; ENCORE x3 trailing-dancer comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // rhythm 9, crew 3
s = await gift('Ava', 199); // rhythm 19, Ava top contributor 35 pts
await comment('Chaos1', 'RAIN');
s = await state();
check('expiry setup: rain over Ava 35 pts, rhythm 19',
  s.rainActive === true && s.cover === 0 && s.contributorPoints.Ava === 35 && s.rhythm === 19,
  `rhythm=${s.rhythm} pts=${s.contributorPoints.Ava}`);
s = await pollUntil(x => x.rainWins === 1); // 8s window expires uncountered
check('rain expiry: top contributor Ava knocked 35->25, shower spent',
  s.rainWins === 1 && s.cover === null && s.contributorPoints.Ava === 25,
  `wins=${s.rainWins} pts=${s.contributorPoints.Ava} phase=${s.phase}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // rhythm 6
s = await gift('Ava', 199); // rhythm 16, Ava 35 -> Liam trails by 30
await page.waitForTimeout(400); // encore watch ticks at 250ms
s = await state();
check('trailing by 30: ENCORE comeback opens for Liam',
  s.encore === 0 && s.encoreTarget === 'Liam' && s.contributorPoints.Ava === 35,
  `encore=${s.encore}/${s.encoreTarget} pts=${JSON.stringify(s.contributorPoints)}`);
await emit([{ type: 'comment', name: 'W1', text: 'ENCORE' },
  { type: 'comment', name: 'W2', text: 'ENCORE' }, { type: 'comment', name: 'W2', text: 'ENCORE' }]); // duplicate
s = await state();
check('ENCORE x2 distinct (duplicate ignored): still open at 2/3',
  s.encore === 2 && s.encoreWins === 0, `encore=${s.encore}`);
await comment('W3', 'ENCORE');
s = await state();
check('3rd ENCORE encores Liam: +20 pts (25), spotlight Liam, encore crew +10 XP, comeback spent',
  s.encoreWins === 1 && s.encore === null && s.encoreUsed === true &&
  s.contributorPoints.Liam === 25 && s.spotlight === 'Liam' &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.encoreWins} pts=${JSON.stringify(s.contributorPoints)}`);
await page.screenshot({ path: path.join(OUT, '066-comeback.png') });

// ---- 7) rhythm hitting 100 unspent: STRING SNAP ----
await reset();
await comment('Ava', 'me'); // rhythm 3
s = await gift('Ava', 199); // rhythm 13, Ava 35 pts
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // rhythm 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // rhythm +2 = 99
s = await state();
check('rhythm at 99 (SPIN-window edge), no snap yet', s.rhythm === 99 && s.snaps === 0,
  `rhythm=${s.rhythm}`);
await comment('C99', 'go!'); // chat charge +3 = 102 unspent -> snap
s = await state();
check('rhythm hitting 100 unspent: STRING SNAP, rhythm spent, Ava 35->25 pts, tempo back to base',
  s.snaps === 1 && s.rhythm === 0 && s.contributorPoints.Ava === 25 && s.tempo === 96,
  `snaps=${s.snaps} pts=${s.contributorPoints.Ava} tempo=${s.tempo}`);

// ---- 8) rain expiry penalty absorbed by golden-tray shield ----
await reset();
await comment('Ava', 'me'); // rhythm 3
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // rhythm 33, Ava 55 pts, tray pending
await comment('Vic', 'TRAY'); // front of circle, gold crown + shield
await comment('Maya', 'me'); // 3rd crew so RAIN can be spotted, rhythm 36
s = await state();
check('shield setup: tray claimed, shield up, Ava top contributor 55',
  s.shield === true && s.trayClaims === 1 && s.contributorPoints.Ava === 55 &&
  s.contributorPoints.Vic === 25 && s.crew.Ava.xp === 26,
  `pts=${JSON.stringify(s.contributorPoints)} dancers=${JSON.stringify(s.dancerNames)} rhythm=${s.rhythm}`);
await comment('Chaos1', 'RAIN');
s = await state();
check('rain incoming for shield test', s.rainActive === true && s.cover === 0, `rains=${s.rains}`);
s = await pollUntil(x => x.rainWins === 1); // 8s window expires uncountered
check('rain expiry: golden shield absorbs the penalty (Ava holds 55, shield spent)',
  s.rainWins === 1 && s.cover === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.contributorPoints.Ava === 55,
  `wins=${s.rainWins} shielded=${s.shieldedPenalties} pts=${s.contributorPoints.Ava}`);

// ---- 9) Dance Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Step Keeper on top), rhythm fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 && s.topCrew.rank === 'Step Keeper' && s.rhythm === 0,
  `topCrew=${JSON.stringify(s.topCrew)} rhythm=${s.rhythm}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('066-horon-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) celebration guard (ceremony) + next-dance auto-restart resets depth ----
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // rhythm 6
s = await gift('Ruby', 999); // rhythm 20, giftsSeen 1, wedding-role ceremony
s = await pollUntil(x => x.phase === 'ceremony', 40, 100);
check('large gift: ceremony celebration, rhythm 20, giftsSeen 1',
  s.phase === 'ceremony' && s.ceremonies === 1 && s.rhythm === 20 && s.giftsSeen === 1,
  `phase=${s.phase} ceremonies=${s.ceremonies} rhythm=${s.rhythm}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SPIN' }, { type: 'comment', name: 'Dan', text: 'KICK' },
  { type: 'comment', name: 'Eve', text: 'COVER' }, { type: 'comment', name: 'Finn', text: 'TRAY' }]);
await emit([{ type: 'gift', name: 'Leo', coins: 10 }]); // gift during celebration: normal crown feed only
await page.screenshot({ path: path.join(OUT, '066-results.png') });
await page.waitForTimeout(500);
s = await state();
check('celebration guard: depth words + gift are no-ops (rhythm/votes/tray frozen, no Leo XP, Leo crowned normally)',
  s.spinClaims === 0 && s.kickVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.trayClaims === 0 && s.rhythm === 20 && s.giftsSeen === 1 &&
  !s.crew.Leo && s.contributorPoints.Leo === 15,
  `phase=${s.phase} rhythm=${s.rhythm} giftsSeen=${s.giftsSeen}`);
s = await pollUntil(x => x.phase === 'dancing', 40); // ceremony ends -> next dance
check('next dance auto-starts: Halay, rhythm/mode/shield/tray/encore reset, crew XP persists (Ruby 20)',
  s.phase === 'dancing' && s.dance === 'Halay' && s.rhythm === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.encoreUsed === false &&
  s.giftsSeen === 0 && s.crew.Ruby.xp === 20,
  `phase=${s.phase} dance=${s.dance} rhythm=${s.rhythm} crewRuby=${s.crew.Ruby && s.crew.Ruby.xp}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['go!', 'KICK', 'SWAY', 'SPIN', 'RAIN', 'COVER', 'ENCORE', 'TRAY', 'me', 'KICK'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await page.waitForTimeout(1400); // gift FIFO drains (350ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400); // encore watch tick
s = await state();
check('flood survived, caps hold, depth state sane (rhythm 80, kick mode, vote 1-1, rain spotted + COVER 2/3, 12 crew, encore for Fan8)',
  s.totalGifts === 3 && s.rhythm === 80 && s.spinClaims === 0 && s.snaps === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'kick' && s.kickVotes === 1 && s.swayVotes === 1 &&
  s.rains === 1 && s.cover === 2 && s.encoreTarget === 'Fan8' &&
  s.dancers === 5 && s.phase === 'dancing',
  `gifts=${s.totalGifts} rhythm=${s.rhythm} crew=${Object.keys(s.crew).length} phase=${s.phase} encore=${s.encore}/${s.encoreTarget} mode=${s.mode} votes=${s.kickVotes}-${s.swayVotes} rains=${s.rains} cover=${s.cover} dancers=${s.dancers} golden=${s.goldenPending}`);
await page.screenshot({ path: path.join(OUT, '066-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '066-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-066: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
