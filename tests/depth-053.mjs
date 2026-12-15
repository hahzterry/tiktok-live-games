// Depth proof for 053-noche-latina: node tests/depth-053.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (RITMO charge DALE 60-99 +15pts/+10% energy / 100 speaker
// BLOWOUT -15%, LUCES/TAMBOR first-to-3 vote with real effects, APAGON vs
// VELA x3 + expiry penalty, FUEGO x3 comeback at energy <=30, ROSA DORADA
// every 5 gifts +20 + shield, Bailador XP ranks persisted in localStorage),
// normal dance/vote/gift flow unchanged, crowning guard, 0 pageerrors,
// screenshots tests/screenshots/depth/053-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/053-noche-latina/?sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
// energy decays 0.12%/s: assert within a decay-tolerant window
const near = (v, target) => v > target - 1.6 && v < target + 0.6;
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
  await page.waitForTimeout(400); // queue gap 300ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (club 1014px) ----
let s = await state();
check('idle defaults: ritmo 0, no votes/mode, no apagon/fuego/rosa/shield/crew, periodic apagon armed, song 1, 6 AI dancers',
  s.ritmo === 0 && s.dales === 0 && s.lucesVotes === 0 && s.tamborVotes === 0 && s.mode === null &&
  s.rosasPending === 0 && s.fuego === null && s.shield === false &&
  s.topCrew === null && s.phase === 'song' && s.songNumber === 1 && s.dancers === 6 &&
  s.apagons === 0 && s.apagonInMs > 0 && s.apagonInMs <= 50000 && near(s.energy, 35),
  `ritmo=${s.ritmo} mode=${s.mode} energy=${s.energy} apagonInMs=${s.apagonInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#nl-header'), scene: r('#nl-club'),
    cta: document.getElementById('nl-cta').textContent, ctaBottom: r('#nl-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1014px (not shrunk), CTA on stage',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1014 && rects.ctaBottom <= 1920,
  JSON.stringify(rects));
check('CTA teaches DALE/VELA', /DALE/.test(rects.cta) && /VELA/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '053-idle.png') });

// ---- 2) normal dance/vote/gift unchanged; inactive depth words are no-ops ----
await emit([{ type: 'comment', name: 'Ava', text: 'salsa' }, { type: 'comment', name: 'Liam', text: 'bachata' }]);
s = await gift('Ava', 10); // small spotlight +10 pts, +2% energy
check('normal vote+gift: Ava 13 pts (vote2+comment1+gift10), Liam 3, ritmo 14, votes 1-1, Ava 6 XP',
  s.points.Ava === 13 && s.points.Liam === 3 && s.ritmo === 14 &&
  s.votes.salsa === 1 && s.votes.bachata === 1 && s.crew.Ava.xp === 6 && s.mode === null &&
  near(s.energy, 37.8),
  `points=${JSON.stringify(s.points)} ritmo=${s.ritmo} energy=${s.energy}`);
await emit([ // VELA no apagon, FUEGO energy fine, ROSA none pending, APAGON club under 40%
  { type: 'comment', name: 'Cleo', text: 'VELA' }, { type: 'comment', name: 'Dan', text: 'FUEGO' },
  { type: 'comment', name: 'Eve', text: 'ROSA' }, { type: 'comment', name: 'Finn', text: 'APAGÓN' }]);
s = await state();
check('VELA/FUEGO/ROSA/APAGÓN with nothing active: no-op, no XP, ritmo/points untouched',
  s.velaWins === 0 && s.fuegoWins === 0 && s.rosasClaimed === 0 && s.apagons === 0 &&
  s.ritmo === 14 && s.points.Ava === 13 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `ritmo=${s.ritmo} energy=${s.energy}`);
await comment('Hank', 'dale fuego'); // exact-word only: normal comment, joins floor
s = await state();
check('"dale fuego" is not a command: Hank +1 pt, ritmo 17, Hank 1 XP, no dale/fuego',
  s.points.Hank === 1 && s.ritmo === 17 && s.dales === 0 && s.crew.Hank.xp === 1,
  `points=${JSON.stringify(s.points)} ritmo=${s.ritmo}`);

// ---- 3) LUCES/TAMBOR vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hola' }, { type: 'comment', name: 'Liam', text: 'vamos' }]);
await emit([{ type: 'comment', name: 'Ava', text: 'LUCES' },
  { type: 'comment', name: 'Ben', text: 'tambor' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'LUCES' }]);
s = await state();
check('LUCES leading 2-1 but under 3: no vibe yet, voters +2 XP (Ava 3 with comment)',
  s.mode === null && s.lucesVotes === 2 && s.tamborVotes === 1 && s.crew.Ava.xp === 3,
  `mode=${s.mode} votes=${s.lucesVotes}-${s.tamborVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'TAMBOR' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'TAMBOR' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no vibe, no double XP',
  s.mode === null && s.lucesVotes === 1 && s.tamborVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.lucesVotes}-${s.tamborVotes}`);
await comment('Dave', 'TAMBOR'); // third tambor vote
s = await state();
check('first to 3: TAMBOR vibe for ~45s, votes reset',
  s.mode === 'tambor' && s.lucesVotes === 0 && s.tamborVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Eve', text: 'salsa' },   // vote +4, comment +3
  { type: 'comment', name: 'Frank', text: 'baila' }]);          // comment +3
s = await state();
check('TAMBOR effect: Eve 7 pts (vote4+comment3), Frank 3 pts, ritmo 12',
  s.points.Eve === 7 && s.points.Frank === 3 && s.ritmo === 12 && s.votes.salsa === 1,
  `points=${JSON.stringify(s.points)} ritmo=${s.ritmo}`);
await emit([{ type: 'comment', name: 'Heidi', text: 'LUCES' },
  { type: 'comment', name: 'Ivy', text: 'LUCES' }, { type: 'comment', name: 'Jack', text: 'LUCES' }]);
s = await state();
check('fresh vote first to 3: LUCES vibe replaces TAMBOR',
  s.mode === 'luces' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
const energyBeforeLikes = s.energy;
await emit([{ type: 'like', name: 'Grace', count: 26 },  // luces: 13 per +1% => +2%, +2 pts
  { type: 'share', name: 'Heidi' },                      // luces: +10 pts, +5% energy
  { type: 'follow', name: 'Ivy' }]);                     // luces: +10 pts
s = await state();
check('LUCES effect: 26 likes +2% energy/+2 pts, share/follow +10 pts each, ritmo 14',
  s.points.Grace === 2 && s.points.Heidi === 10 && s.points.Ivy === 10 &&
  near(s.energy, energyBeforeLikes + 7) && s.ritmo === 14 &&
  s.crew.Heidi.xp === 5 && s.crew.Ivy.xp === 7,
  `points=${JSON.stringify(s.points)} energy=${s.energy} ritmo=${s.ritmo}`);

// ---- 4) DALE charges then drops the beat at 60; ROSA DORADA at 5th gift ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hola' }, { type: 'comment', name: 'Liam', text: 'vamos' }]);
await comment('Mia', 'DALE'); // under 60: calls the beat +6, joins floor
s = await state();
check('DALE under 60 adds charge: ritmo 12, no beat dropped, Mia on floor, no XP',
  s.ritmo === 12 && s.dales === 0 && s.realDancers === 3 && !s.crew.Mia,
  `ritmo=${s.ritmo} dancers=${s.realDancers}`);
s = await gift('Ava', 10);   // small +10 pts, ritmo 20
s = await gift('Liam', 199); // medium +30 pts, ritmo 32
s = await gift('Ava', 199);  // medium +30 pts, ritmo 44
s = await gift('Liam', 10);  // small +10 pts, ritmo 52
check('ritmo charged to 52 (comments+DALE+gifts), Ava/Liam 41 pts each, no rosa yet',
  s.ritmo === 52 && s.points.Ava === 41 && s.points.Liam === 41 &&
  s.giftsSeen === 4 && s.rosasPending === 0,
  `ritmo=${s.ritmo} points=${JSON.stringify(s.points)}`);
s = await gift('Ava', 10); // 5th gift: rosa drops, ritmo 60, Ava 51
check('5th gift: ROSA DORADA pending, ritmo 60 in DALE window, Ava 51 pts',
  s.rosasPending === 1 && s.ritmo === 60 && s.points.Ava === 51,
  `rosas=${s.rosasPending} ritmo=${s.ritmo} energy=${s.energy}`);
const stripDom = await page.evaluate(() => ({
  ritmo: document.getElementById('d-ritmo').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows DALE ready/vote/rosa/rank',
  /DALE 60/.test(stripDom.ritmo) && /LUCES 0/.test(stripDom.vote) &&
  /ROSA/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '053-feature.png') });
const energyBeforeDale = s.energy;
await comment('Uma', 'DALE'); // drops the beat: +15 pts, +10% energy, spotlight
s = await state();
check('DALE at 60: Uma +15 pts, +10% energy, spotlight, ritmo spent, Uma Bailador (10 XP)',
  s.dales === 1 && s.ritmo === 0 && s.points.Uma === 15 &&
  near(s.energy, energyBeforeDale + 10) && s.spotlight === 'Uma' &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `dales=${s.dales} energy=${s.energy} spotlight=${s.spotlight}`);
const energyBeforeRosa = s.energy;
await comment('Vic', 'ROSA'); // claims rosa: +20 pts, +8% energy, shield
s = await state();
check('ROSA claims rosa dorada: Vic +20 pts, +8% energy, shield up, Vic 15 XP',
  s.rosasClaimed === 1 && s.rosasPending === 0 && s.shield === true &&
  s.points.Vic === 20 && near(s.energy, energyBeforeRosa + 8) && s.crew.Vic.xp === 15,
  `claimed=${s.rosasClaimed} energy=${s.energy} shield=${s.shield}`);

// ---- 5) APAGON vs VELA x3 ----
await reset();
await emit([{ type: 'share', name: 'Ava' }, { type: 'share', name: 'Liam' }]); // energy ~45%
await comment('Chaos1', 'APAGON');
s = await state();
check('APAGON blacks out the club: hazard on, VELA open, caller tally up',
  s.apagonActive === true && s.apagons === 1 && s.vela === 0 && s.topApagonCaller.name === 'Chaos1',
  `apagons=${s.apagons} vela=${s.vela} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '053-hazard.png') });
await comment('Chaos2', 'APAGON'); // active / 20s cooldown
s = await state();
check('second APAGON inside cooldown is a no-op', s.apagons === 1, `apagons=${s.apagons}`);
await emit([{ type: 'comment', name: 'L1', text: 'VELA' },
  { type: 'comment', name: 'L2', text: 'VELA' },
  { type: 'comment', name: 'L2', text: 'VELA' }]); // duplicate
s = await state();
check('VELA x2 distinct (duplicate ignored): blackout still on at 2/3, candle crew +5 pts',
  s.vela === 2 && s.velaWins === 0 && s.apagonActive === true && s.points.L1 === 5,
  `vela=${s.vela} active=${s.apagonActive}`);
const energyBeforeVela = s.energy;
await comment('L3', 'VELA');
s = await state();
check('3rd VELA relights the club: +6% energy, vela crew +5 XP each',
  s.velaWins === 1 && s.vela === null && s.apagonActive === false &&
  near(s.energy, energyBeforeVela + 6) && s.crew.L1.xp === 5 && s.points.L3 === 5,
  `wins=${s.velaWins} energy=${s.energy}`);

// ---- 6) apagon expiry crashes energy, FUEGO x3 reignites ----
await reset();
await emit([{ type: 'share', name: 'Ava' }, { type: 'share', name: 'Liam' }]); // energy ~45%
await comment('Chaos1', 'APAGON');
s = await state();
check('expiry setup: blackout incoming at ~45% energy',
  s.apagonActive === true && s.vela === 0 && near(s.energy, 45),
  `apagons=${s.apagons} energy=${s.energy}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('apagon expiry: energy -15% crashes to <=30, FUEGO comeback opens',
  s.apagonWins === 1 && s.apagonActive === false && s.vela === null &&
  s.energy <= 30 && s.fuego === 0,
  `apagonWins=${s.apagonWins} energy=${s.energy} fuego=${s.fuego}`);
await emit([{ type: 'comment', name: 'W1', text: 'FUEGO' },
  { type: 'comment', name: 'W2', text: 'FUEGO' }, { type: 'comment', name: 'W2', text: 'FUEGO' }]); // duplicate
s = await state();
check('FUEGO x2 distinct (duplicate ignored): still open at 2/3',
  s.fuego === 2 && s.fuegoWins === 0, `fuego=${s.fuego}`);
await page.screenshot({ path: path.join(OUT, '053-fuego.png') });
const energyBeforeFuego = s.energy;
await comment('W3', 'FUEGO');
s = await state();
check('3rd FUEGO reignites the floor: +18% energy, fuego crew +5 pts/+10 XP, comeback spent',
  s.fuegoWins === 1 && s.fuego === null && s.fuegoUsed === true &&
  near(s.energy, energyBeforeFuego + 18) && s.points.W1 === 5 && s.crew.W1.xp === 10,
  `wins=${s.fuegoWins} energy=${s.energy}`);

// ---- 7) ritmo hitting 100 unspent: SPEAKER BLOWOUT ----
await reset();
const chargers = [];
for (let i = 0; i < 25; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'baila baila' });
await emit(chargers); // ritmo 75, energy ~45%
await emit([{ type: 'like', name: 'Ava', count: 240 }]); // ritmo +24 = 99, energy +9%
s = await state();
check('ritmo at 99 (DALE-window edge), no blowout yet',
  s.ritmo === 99 && s.blowouts === 0 && near(s.energy, 54),
  `ritmo=${s.ritmo} energy=${s.energy}`);
const energyBeforeBlowout = s.energy;
await comment('Burst1', 'una mas'); // +3 ritmo unspent -> blowout -15%
s = await state();
check('ritmo hitting 100 unspent: BLOWOUT -15% energy, ritmo 0, FUEGO stays closed',
  s.blowouts === 1 && s.ritmo === 0 && s.blowoutActive === true &&
  near(s.energy, energyBeforeBlowout + 0.4 - 15) && s.fuego === null,
  `blowouts=${s.blowouts} energy=${s.energy}`);

// ---- 8) apagon expiry penalty absorbed by rosa shield ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hola' }, { type: 'comment', name: 'Liam', text: 'vamos' }]);
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small: rosa pending, energy ~45.8%
await comment('Vic', 'ROSA'); // +20 pts, +8% energy, shield up
s = await state();
check('shield setup: rosa claimed, shield up, energy ~53.8%',
  s.shield === true && s.rosasClaimed === 1 && near(s.energy, 53.8),
  `energy=${s.energy} ritmo=${s.ritmo}`);
await comment('Chaos1', 'APAGON');
s = await state();
check('blackout incoming for shield test', s.apagonActive === true && s.vela === 0, `apagons=${s.apagons}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('apagon expiry: rosa shield absorbs -15% (energy holds, shield spent)',
  s.apagonWins === 1 && s.apagonActive === false && s.vela === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.energy > 48,
  `apagonWins=${s.apagonWins} energy=${s.energy} shielded=${s.shieldedPenalties}`);

// ---- 9) Bailador XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Salsero on top), ritmo fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 && s.topCrew.rank === 'Salsero' && s.ritmo === 0,
  `topCrew=${JSON.stringify(s.topCrew)} ritmo=${s.ritmo}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('053-noche-latina-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) crowning guard: depth words/gifts no-op, next song fresh ----
await comment('Ava', 'salsa');
for (let i = 0; i < 60 && s.phase !== 'crowning'; i++) { await page.waitForTimeout(250); s = await state(); }
check('song ends into crowning: Ava crowned top contributor',
  s.phase === 'crowning' && s.king && s.king.name === 'Ava' && s.crownings === 1,
  `phase=${s.phase} king=${JSON.stringify(s.king)}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DALE' }, { type: 'comment', name: 'Dan', text: 'LUCES' },
  { type: 'comment', name: 'Eve', text: 'VELA' }, { type: 'comment', name: 'Finn', text: 'ROSA' }]);
s = await gift('Zoe', 10); // gift during crowning: no ritmo/rosa/XP depth effects
await page.screenshot({ path: path.join(OUT, '053-results.png') });
check('crowning guard: depth words + gift are no-ops (ritmo/votes/rosa frozen)',
  s.phase === 'crowning' && s.dales === 0 && s.lucesVotes === 0 && s.mode === null &&
  s.rosasPending === 0 && s.rosasClaimed === 0 && s.ritmo === 3 && !s.crew.Zoe,
  `phase=${s.phase} ritmo=${s.ritmo}`);
for (let i = 0; i < 40 && s.phase === 'crowning'; i++) { await page.waitForTimeout(250); s = await state(); }
check('next song auto-starts fresh: song 2 salsa (voted), ritmo/mode/shield reset, crew XP persists (Ava 1)',
  s.phase === 'song' && s.songNumber === 2 && s.style === 'salsa' && s.ritmo === 0 &&
  s.mode === null && s.shield === false && s.crew.Ava.xp === 1,
  `phase=${s.phase} song=${s.songNumber} style=${s.style} ritmo=${s.ritmo}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['salsa', 'bachata', 'LUCES', 'TAMBOR', 'DALE', 'dale fuego', 'APAGON', 'VELA', 'FUEGO', 'ROSA'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1600); // gift queue drains
await emit([
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (ritmo 93, no dale/blowout/apagon, vote 2-2)',
  s.totalGifts === 3 && s.ritmo === 93 && s.dales === 0 && s.blowouts === 0 &&
  s.rosasPending === 0 && Object.keys(s.crew).length === 10 && // 6 normal + 4 voters; DALE-under-60 earns no XP
  s.lucesVotes === 2 && s.tamborVotes === 2 && s.mode === null && s.apagons === 0 &&
  s.phase === 'song' && s.king && s.king.name === 'Fan5',
  `gifts=${s.totalGifts} ritmo=${s.ritmo} crew=${Object.keys(s.crew).length} energy=${s.energy} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '053-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '053-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-053: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
