// Depth proof for 080-stick-brawl: node tests/depth-080.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (RUSH charge claim 60-99 adrenaline surge / 100 overheat,
// SWIFT/HEAVY first-to-3 style vote with real charge effects, CHAIR x3
// distinct vs DODGE x3 + expiry smashing the ring, RALLY x3 comeback for
// the trailing fighter, GOLDEN GLOVE every 5 gifts gold+shield, Brawl Crew
// XP ranks persisted in localStorage), normal FIGHT/punch/gift/like/share/
// follow flow unchanged, round rollover re-arming RALLY while rush/crew
// persist, 0 pageerrors, screenshots tests/screenshots/depth/080-*.png.
// Lobby is 3.5s / fight cap 5.5s (test scale), so each section resets first
// and HP-exact sections stay in the lobby; rush/crew survive rounds by design.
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
const URL1 = `http://127.0.0.1:${port}/games/080-stick-brawl/?sim=1`;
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
const fighter = (s, n) => s.fighters.find(f => f.name === n);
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
check('idle defaults: rush 0, no votes/mode, no chair/rally/glove/shield/crew, periodic chair armed, round 1 lobby',
  s.rush === 0 && s.rushClaims === 0 && s.swiftVotes === 0 && s.heavyVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.shield === false && s.chairVotes === 0 &&
  s.topCrew === null && s.round === 1 && s.phase === 'lobby' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `rush=${s.rush} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sb-header'),
    scene: r('#sb-scene'), cta: document.getElementById('sb-cta').textContent, ctaBottom: r('#sb-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches RUSH/DODGE/GLOVE', /RUSH/.test(rects.cta) && /DODGE/.test(rects.cta) && /GLOVE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '080-idle.png') });

// ---- 2) normal drop-in/punch/gift/like/share/follow unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'DODGE' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'GLOVE' }]); // nothing active; any-comment still drops them in
s = await state();
check('DODGE/RALLY/GLOVE with nothing active: no-op, no XP, rush untouched, fighters dropped in',
  s.dodgeWins === 0 && s.rallyWins === 0 && s.gloveClaims === 0 && s.rush === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && s.fighters.length === 3,
  `rush=${s.rush} fighters=${s.fighters.length}`);
await comment('Hank', 'rush please'); // exact-word only: plain chat drop-in + charge
s = await state();
check('"rush please" is not a command: rush 3, Hank 1 XP, no claim, Hank in arena',
  s.rush === 3 && s.rushClaims === 0 && s.crew.Hank.xp === 1 && !!fighter(s, 'Hank'), `rush=${s.rush}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'fight' }, { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'fight' }, { type: 'comment', name: 'Noah', text: 'fight' }]);
s = await state();
check('drop-ins by FIGHT/ME: 4 fighters in lobby, rush 12 (chat charge), Ava 1 XP',
  s.fighters.length === 4 && s.phase === 'lobby' && s.rush === 12 && s.crew.Ava.xp === 1,
  `fighters=${s.fighters.length} rush=${s.rush}`);
s = await pollUntil(x => x.phase === 'fight', 24); // 3.5s lobby
check('lobby timer starts the fight at 4 fighters', s.phase === 'fight', `phase=${s.phase}`);
await comment('Liam', 'take that!'); // comment punch
await emit([{ type: 'like', name: 'Ava', count: 20 }]); // heal batch, rush +1
s = await gift('Ava', 10);   // small: special move, rush +6
s = await gift('Maya', 199); // medium: weapon, rush +10
s = await gift('Noah', 999); // large: ground slam, rush +14
await emit([{ type: 'share', name: 'Liam' }]); // heal, rush +5
await emit([{ type: 'follow', name: 'Ethan' }]); // gold drop-in, rush +5
s = await state();
check('punch/likes/gifts/share/follow unchanged: rush 53 (punch chat inside 5s charge cooldown), 5 fighters, Ethan gold, Maya weapon, damage dealt',
  s.rush === 53 && s.fighters.length === 5 && fighter(s, 'Ethan').gold === true &&
  fighter(s, 'Maya').weapon !== '' && s.fighters.some(f => f.damageDealt > 0) &&
  s.totalGifts === 3 && s.totalShares === 1 && s.totalFollows === 1 && s.aliveCount >= 4,
  `rush=${s.rush} fighters=${s.fighters.length} alive=${s.aliveCount}`);

// ---- 3) SWIFT/HEAVY style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SWIFT' },
  { type: 'comment', name: 'Ben', text: 'heavy' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SWIFT' }]);
s = await state();
check('SWIFT leading 2-1 but under 3: no style yet, voters +2 XP, rush untouched',
  s.mode === null && s.swiftVotes === 2 && s.heavyVotes === 1 && s.crew.Ava.xp === 2 && s.rush === 0,
  `mode=${s.mode} votes=${s.swiftVotes}-${s.heavyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HEAVY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'HEAVY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.swiftVotes === 1 && s.heavyVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.swiftVotes}-${s.heavyVotes}`);
await comment('Dave', 'HEAVY'); // third heavy vote
s = await state();
check('first to 3: HEAVY style for ~45s, votes reset',
  s.mode === 'heavy' && s.swiftVotes === 0 && s.heavyVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // heavy: like rush double +20
s = await state();
check('HEAVY effect: 200 likes charge rush double (+20)', s.rush === 20, `rush=${s.rush}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SWIFT' },
  { type: 'comment', name: 'Jack', text: 'SWIFT' }, { type: 'comment', name: 'Kim', text: 'SWIFT' }]);
s = await state();
check('fresh vote first to 3: SWIFT style replaces HEAVY', s.mode === 'swift' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // swift: share rush double +10
s = await state();
check('SWIFT effect: share charges rush double (20->30), Eve 3 XP', s.rush === 30 && s.crew.Eve.xp === 3,
  `rush=${s.rush}`);
await emit([{ type: 'follow', name: 'Finn' }]); // swift: follow rush double +10, gold drop-in
s = await state();
check('SWIFT effect: follow charges rush double (30->40), Finn gold', s.rush === 40 && fighter(s, 'Finn').gold === true,
  `rush=${s.rush}`);

// ---- 4) RUSH taps then adrenaline-surges at 60+; GOLDEN GLOVE at 5th gift ----
await reset();
await comment('Mia', 'RUSH'); // under 60: pumps the crowd +6, no XP
s = await state();
check('RUSH under 60 adds rush: 6, no claim, no XP, Mia dropped in',
  s.rush === 6 && s.rushClaims === 0 && !s.crew.Mia && !!fighter(s, 'Mia'), `rush=${s.rush}`);
for (const n of ['Ava', 'Liam', 'Noah', 'Ethan']) s = await gift(n, 10); // rush 12/18/24/30, gifts 1-4
check('rush charged to 30 (tap+gifts), no golden glove yet',
  s.rush === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `rush=${s.rush}`);
s = await gift('Ruby', 10); // 5th gift: golden glove drops, rush 36
check('5th gift: GOLDEN GLOVE pending, rush 36',
  s.goldenPending === 1 && s.rush === 36, `golden=${s.goldenPending} rush=${s.rush}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // rush +10 = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // rush 56
await comment('Heidi', 'hello arena'); // plain chat charge +3 = 59
await comment('Nina', 'RUSH'); // crowd pump +6 = 65 (RUSH window)
s = await state();
check('likes/share/follow/chat/tap charge rush to 65 (RUSH window)',
  s.rush === 65, `rush=${s.rush} phase=${s.phase}`);
const stripDom = await page.evaluate(() => ({
  rush: document.getElementById('d-rush').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows RUSH ready/vote/glove/rank',
  /RUSH 65/.test(stripDom.rush) && /SWIFT 0/.test(stripDom.vote) &&
  /GLOVE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '080-feature.png') });
await comment('Vic', 'RUSH'); // adrenaline surge: rush spent, +20 max/+25 HP, weapon, Vic 10 XP
s = await state();
const vic = fighter(s, 'Vic');
check('RUSH at 65: adrenaline surge lands, rush spent, Vic 140/140 HP + weapon 15s, Vic 10 XP',
  s.rushClaims === 1 && s.rush === 0 && vic && vic.hp === 140 && vic.maxHp === 140 &&
  vic.weapon !== '' && vic.weaponMsLeft > 10000 && vic.weaponMsLeft <= 15000 && s.crew.Vic.xp === 10,
  `claims=${s.rushClaims} vic=${JSON.stringify(vic)}`);
await comment('Vic', 'GLOVE'); // claims golden glove: gold, shield, ring shield
s = await state();
check('GLOVE claims golden glove: shield up, Vic gold + shielded, Vic 25 XP Brawler on top',
  s.gloveClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  fighter(s, 'Vic').gold === true && fighter(s, 'Vic').shielded === true &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.gloveClaims} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) CHAIR x3 distinct vs DODGE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // rush 6
await emit([{ type: 'comment', name: 'Chaos1', text: 'CHAIR' },
  { type: 'comment', name: 'Chaos2', text: 'CHAIR' },
  { type: 'comment', name: 'Chaos1', text: 'CHAIR' }]); // duplicate chanter
s = await state();
check('CHAIR x2 distinct (duplicate ignored): chant at 2/3, no chair thrown yet',
  s.chairVotes === 2 && s.hazards === 0 && s.hazardActive === false, `chair=${s.chairVotes}`);
await comment('Chaos3', 'CHAIR'); // 3rd distinct chanter throws it
s = await state();
check('3rd CHAIR hurls the chair: hazard on, DODGE open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.dodge === 0 && s.chairVotes === 0,
  `hazards=${s.hazards} dodge=${s.dodge}`);
await comment('Chaos4', 'CHAIR'); // active / 20s cooldown
s = await state();
check('CHAIR inside cooldown is a no-op', s.hazards === 1 && s.chairVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'DODGE' },
  { type: 'comment', name: 'L2', text: 'DODGE' },
  { type: 'comment', name: 'L2', text: 'DODGE' }]); // duplicate
s = await state();
check('DODGE x2 distinct (duplicate ignored): chair still flying at 2/3',
  s.dodge === 2 && s.dodgeWins === 0 && s.hazardActive === true, `dodge=${s.dodge}`);
await comment('L3', 'DODGE');
s = await state();
check('3rd DODGE scatters the fighters: +10 rush, chair spent, dodgers +5 XP each',
  s.dodgeWins === 1 && s.dodge === null && s.hazardActive === false &&
  s.rush === 16 && s.crew.L1.xp === 5,
  `wins=${s.dodgeWins} rush=${s.rush}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'CHAIR' })));
await page.screenshot({ path: path.join(OUT, '080-hazard.png') });

// ---- 6) chair expiry penalty: ring smashed, every fighter winded ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // rush 6, 2 fighters at 120
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'CHAIR' })));
s = await state();
const hpBefore = s.fighters.reduce((a, f) => a + f.hp, 0);
check('expiry setup: chair flying, 5 fighters at full HP',
  s.hazardActive === true && s.dodge === 0 && hpBefore === 600, `hp=${hpBefore}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
const hpAfter = s.fighters.reduce((a, f) => a + f.hp, 0);
check('chair expiry: smashes down, ring HP drops by 12/fighter or more (auto-brawl may add), chair spent',
  s.hazardWins === 1 && s.dodge === null && hpAfter <= hpBefore - 40,
  `wins=${s.hazardWins} hp ${hpBefore}->${hpAfter}`);

// ---- 7) RALLY x3 trailing-fighter comeback ----
await reset();
s = await gift('Ava', 10); s = await gift('Ava', 10); s = await gift('Ava', 10); // lobby buffs: Ava 165 HP, rush 18
await comment('Liam', 'fight'); // Liam 120 HP trails by 45, rush 21
s = await pollUntil(x => x.rally !== null, 12);
check('trailing fighter: RALLY opens for Liam',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.rush === 21 && fighter(s, 'Ava').hp === 165,
  `rally=${s.rally} target=${s.rallyTarget} rush=${s.rush}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY lifts Liam: 120->155 HP + shield, comeback spent, ralliers +10 XP',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  fighter(s, 'Liam').hp === 155 && fighter(s, 'Liam').maxHp === 155 && fighter(s, 'Liam').shielded === true &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} liam=${JSON.stringify(fighter(s, 'Liam'))}`);
await page.screenshot({ path: path.join(OUT, '080-comeback.png') });

// ---- 8) rush hitting 100 unspent: OVERHEAT ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // rush 6, 2 fighters (lobby extends, no fight)
await emit(Array.from({ length: 9 }, () => ({ type: 'like', name: 'Grace', count: 200 }))); // rush +90 = 96
await emit([{ type: 'like', name: 'Heidi', count: 40 }]); // rush +2 = 98
s = await state();
check('rush at 98 (RUSH-window edge), no overheat yet, fighters untouched',
  s.rush === 98 && s.overflows === 0 && fighter(s, 'Ava').hp === 120, `rush=${s.rush}`);
await emit([{ type: 'like', name: 'Ivan', count: 40 }]); // rush +2 = 100 unspent -> overheat
s = await state();
check('rush hitting 100 unspent: OVERHEAT, rush spent, every fighter winded 120->112',
  s.overflows === 1 && s.rush === 0 && fighter(s, 'Ava').hp === 112 && fighter(s, 'Liam').hp === 112,
  `overflows=${s.overflows} ava=${fighter(s, 'Ava').hp} liam=${fighter(s, 'Liam').hp}`);

// ---- 9) chair expiry penalty absorbed by golden-glove shield ----
await reset();
await comment('Ruby', 'hello'); // rush 3, Ruby 1 XP
for (let i = 0; i < 5; i++) s = await gift('Ruby', 10); // rush 33, glove pending, Ruby 26 XP
await comment('Vic', 'GLOVE'); // gold + shield
await comment('Nina', 'hello'); // rush 36
s = await state();
check('shield setup: glove claimed, shield up, rush 36, Ruby 26 XP',
  s.shield === true && s.gloveClaims === 1 && s.rush === 36 && s.crew.Ruby.xp === 26,
  `rush=${s.rush} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'CHAIR' })));
s = await state();
check('chair incoming for shield test', s.hazardActive === true && s.dodge === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('chair expiry: golden shield absorbs it (shield spent, rush untouched)',
  s.hazardWins === 1 && s.dodge === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.rush === 36,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} rush=${s.rush}`);

// ---- 10) Brawl Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Brawler on top), rush fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Brawler' && s.rush === 0,
  `topCrew=${JSON.stringify(s.topCrew)} rush=${s.rush}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('080-stick-brawl-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) round rollover re-arms RALLY; rush/crew persist ----
await reset();
s = await gift('Ava', 10); s = await gift('Ava', 10); s = await gift('Ava', 10); // Ava 165, rush 18
await comment('Liam', 'fight'); // rush 21, Liam trails
s = await pollUntil(x => x.rally !== null, 12);
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'RALLY' }))); // spent; 5 fighters
s = await state();
check('round-1 setup: RALLY spent for Liam, rush 21',
  s.rallyUsed === true && s.rallyWins === 1 && s.rush === 21 && s.round === 1,
  `used=${s.rallyUsed} rush=${s.rush}`);
s = await pollUntil(x => x.round >= 2 && x.phase === 'lobby', 96); // lobby+fight+champion ~16s
check('round rollover: round 2 lobby, RALLY re-armed, rush/crew persist (Ava 15 XP)',
  s.round === 2 && s.phase === 'lobby' && s.rallyUsed === false && s.rally === null &&
  s.rush === 21 && s.crew.Ava.xp === 15 && s.roundsCompleted === 1,
  `round=${s.round} phase=${s.phase} rush=${s.rush} champ=${JSON.stringify(s.champion)}`);
s = await gift('Ava', 10); s = await gift('Ava', 10); s = await gift('Ava', 10); // Ava 165 again, others 120
s = await pollUntil(x => x.rally !== null, 12);
check('new round: RALLY opens again for a trailing fighter (not Ava)',
  s.rally === 0 && s.rallyTarget !== null && s.rallyTarget !== 'Ava' && s.rush === 39,
  `rally=${s.rally} target=${s.rallyTarget} rush=${s.rush}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['fight', 'hello', 'SWIFT', 'HEAVY', 'RUSH', 'CHAIR', 'DODGE', 'RALLY', 'GLOVE', 'me'];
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
check('flood survived, caps hold, depth state sane (rush 71, votes 2-2, CHAIR chant 2/3, 20 fighters, 11 crew)',
  s.totalGifts === 3 && s.rush === 71 && s.rushClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.fighters.length === 20 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.swiftVotes === 2 && s.heavyVotes === 2 &&
  s.hazards === 0 && s.chairVotes === 2,
  `gifts=${s.totalGifts} rush=${s.rush} fighters=${s.fighters.length} crew=${Object.keys(s.crew).length} mode=${s.mode} votes=${s.swiftVotes}-${s.heavyVotes} chair=${s.chairVotes}`);
await page.screenshot({ path: path.join(OUT, '080-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '080-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-080: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
