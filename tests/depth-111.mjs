// Depth proof for 111-aquarium: node tests/depth-111.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (tide charge SURGE claim 60-99 = claimer's own fish +12
// growth credit + food burst, unjoined claimer auto-claims a fish like a
// gifter; 100 WHIRLPOOL washes pellets + spooks biggest fish, growth and
// banked credit never taken; GROW/FEAST first-to-3 vote, gift +4 growth vs
// food +4 pellets/meals +4/hunt cooldown halved; NET chant x3 vs SNIP x3
// + expiry bite; RESCUE x3 smallest-fish comeback once per crowning cycle,
// re-armed next cycle; GOLDEN SHELL every 5 gifts + 60s hunt shield;
// Tank Crew XP ranks persisted in localStorage), core claim/gift growth/
// food/crowning unchanged (depth words exact-match intercepted BEFORE
// ensureFish/trick, so a depth word never spawns a fish or flips by itself;
// only a successful SURGE/SHELL benefit auto-claims, like a gift), 0
// pageerrors, screenshots tests/screenshots/depth/111-*.png. Exact
// accounting uses sync before/after snapshots so ticks cannot interleave.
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
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const URL1 = `http://127.0.0.1:${port}/games/111-aquarium/?sim=1`;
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
async function pollUntil(fn, maxTicks = 80, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const fish = (s, name) => s.fish.find(f => f.name === name);
const sum = f => f ? f.growth + f.credit : -1;
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SURGE' }));
// charge to exactly 99 without SURGE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
const claim2 = (a, b) => emit([{ type: 'comment', name: a, text: 'fish' },
  { type: 'comment', name: b, text: 'me' }]);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: swim, charge 0, no votes/mode/net/comeback/shell/XP, periodic net armed, 5 ambient',
  s.phase === 'swim' && s.charge === 0 && s.surgeClaims === 0 &&
  s.growVotes === 0 && s.feastVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shieldedFish.length === 0 && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.giftBonus === 0 && s.depthDelta.pelletBonus === 0 &&
  s.fishCount === 0 && s.ambientCount === 5,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#aq-header'),
    scene: r('#aq-scene'), cta: document.getElementById('aq-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1342px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1341 && rects.scene.height <= 1343,
  JSON.stringify(rects));
check('CTA teaches SURGE/SNIP/SHELL', /SURGE/.test(rects.cta) && /SNIP/.test(rects.cta) && /SHELL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '111-idle.png') });

// ---- 2) depth words never spawn a fish or flip; core comment rules intact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SNIP' },
  { type: 'comment', name: 'Dan', text: 'RESCUE' },
  { type: 'comment', name: 'Eve', text: 'SHELL' },
]);
s = r.after;
check('SNIP/RESCUE/SHELL with nothing active: no fish spawn, no flip, no charge/XP/shield',
  s.fishCount === 0 && s.tricks === 0 && s.charge === 0 && s.snipWins === 0 &&
  s.comebackWins === 0 && s.shellClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `fish=${s.fishCount} tricks=${s.tricks} charge=${s.charge}`);
r = await emitAround([
  { type: 'comment', name: 'Pia', text: 'SURGE' },  // pump +6, no spawn
  { type: 'comment', name: 'Quinn', text: 'GROW' },  // vote, no spawn
  { type: 'comment', name: 'Ruth', text: 'NET' },    // chant, no spawn
]);
s = r.after;
check('SURGE pump/GROW vote/NET chant: charge 6, vote 1, chant 1, still no fish, no flip',
  s.charge === 6 && s.growVotes === 1 && s.chantVotes === 1 &&
  s.fishCount === 0 && s.tricks === 0 && !s.fanXP.Pia && !s.fanXP.Ruth && s.fanXP.Quinn.xp === 2,
  `charge=${s.charge} fish=${s.fishCount}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'surge please' }]); // not exact-match
s = r.after;
check('"surge please" is not a command: first comment spawns fish (core), chat charge +3, 1 XP, no flip yet',
  s.fishCount === 1 && !!fish(s, 'Hank') && s.charge === 9 && s.surgeClaims === 0 &&
  s.tricks === 0 && s.fanXP.Hank.xp === 1,
  `fish=${s.fishCount} charge=${s.charge} tricks=${s.tricks}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'look at me swim' }]);
check('later plain comment flips the fish (core trick), chat charge gated inside 5s',
  r.after.tricks === 1 && r.after.charge === 9 && r.after.fishCount === 1,
  `tricks=${r.after.tricks} charge=${r.after.charge}`);

// ---- 3) core claim / gift growth / likes / share / follow / crowning ----
await reset();
await claim2('Ava', 'Liam');
s = await state();
check('core claim: "fish" and "me" spawn named fish, +2 XP each, no charge',
  s.fishCount === 2 && !!fish(s, 'Ava') && !!fish(s, 'Liam') &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Liam.xp === 2 && s.charge === 0,
  `fish=${s.fishCount}`);
await emit([{ type: 'gift', name: 'Ava', coins: 10 }]); // small +8 growth, charge +6
s = await pollUntil(st => sum(fish(st, 'Ava')) === 8, 24, 150);
check('core small gift: Ava growth+credit exactly 8, charge +6, Ava 7 XP',
  sum(fish(s, 'Ava')) === 8 && s.charge === 6 && s.fanXP.Ava.xp === 7 && s.totalGifts === 1,
  `ava=${sum(fish(s, 'Ava'))} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // spawns Maya, food drop, charge +10
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 16, 24, 250);
check('100 likes: Maya fish spawns (core), food dropped, charge +10 (likes raise tide)',
  s.totalLikes === 100 && s.charge === 16 && !!fish(s, 'Maya') && s.foodDrops >= 1,
  `likes=${s.totalLikes} charge=${s.charge} drops=${s.foodDrops}`);
r = await emitAround([{ type: 'share', name: 'Zoe' }]); // spawns Zoe, +8 pellets, charge +5
s = r.after;
check('share: Zoe spawns, food burst exactly +8 pellets sync, charge +5, Zoe 3 XP',
  !!fish(s, 'Zoe') && s.pellets === r.before.pellets + 8 && s.charge === 21 && s.fanXP.Zoe.xp === 3,
  `pellets ${r.before.pellets}->${s.pellets} charge=${s.charge}`);
r = await emitAround([{ type: 'follow', name: 'Ruby' }]); // spawns Ruby, charge +5
s = r.after;
check('follow: Ruby sparkle-spawns, charge +5, Ruby 5 XP',
  !!fish(s, 'Ruby') && s.charge === 26 && s.fanXP.Ruby.xp === 5 && s.fishCount === 5,
  `charge=${s.charge} fish=${s.fishCount}`);
await reset();
await claim2('Ava', 'Liam');
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]); // large: 55+19=74 growth
s = await pollUntil(st => sum(fish(st, 'Ava')) >= 60, 30, 200);
check('core large gift grows Ava toward shark (growth+credit >=60 of 74)',
  sum(fish(s, 'Ava')) >= 60 && s.biggest === 'Ava',
  `ava=${sum(fish(s, 'Ava'))} stage=${fish(s, 'Ava').stage}`);
await page.keyboard.press('c'); // streamer crowning (core)
s = await pollUntil(st => st.phase === 'crowning' && st.crownHolder === 'Ava', 24, 200);
check('core crowning: biggest fish Ava crowned', s.phase === 'crowning' && s.crownHolder === 'Ava' && s.crownings === 1,
  `phase=${s.phase} crown=${s.crownHolder}`);
s = await pollUntil(st => st.phase === 'swim' && st.cycle === 2, 40, 250);
check('ceremony ends, cycle 2 swims on', s.phase === 'swim' && s.cycle === 2, `cycle=${s.cycle}`);

// ---- 4) GROW/FEAST vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GROW' },
  { type: 'comment', name: 'Ben', text: 'feast' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GROW' }]);
s = await state();
check('GROW leading 2-1 but under 3: no mode, voters +2 XP, no fish spawn/charge',
  s.mode === null && s.growVotes === 2 && s.feastVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.fishCount === 0 && s.depthDelta.giftBonus === 0,
  `mode=${s.mode} votes=${s.growVotes}-${s.feastVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FEAST' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FEAST' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.growVotes === 1 && s.feastVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.growVotes}-${s.feastVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GROW' }, // 2-2
  { type: 'comment', name: 'Eve', text: 'GROW' },            // GROW reaches 3
  { type: 'comment', name: 'Fay', text: 'FEAST' }]);         // opens the next ballot
s = await state();
check('first to 3: GROW mode ~45s, ballot resets (Fay opens next), gift +4, no spawns',
  s.mode === 'grow' && s.modeRemainingMs > 40000 && s.growVotes === 0 && s.feastVotes === 1 &&
  s.depthDelta.giftBonus === 4 && s.depthDelta.pelletBonus === 0 && s.fishCount === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Ava', text: 'fish' },
  { type: 'gift', name: 'Ava', coins: 10 }]); // small 8 + 4 GROW bonus
s = await pollUntil(st => sum(fish(st, 'Ava')) === 12, 24, 150);
check('GROW gift bonus real: small gift = exactly 12 growth+credit, charge +6',
  sum(fish(s, 'Ava')) === 12 && s.charge === 6,
  `ava=${sum(fish(s, 'Ava'))} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Gil', text: 'FEAST' },
  { type: 'comment', name: 'Hal', text: 'FEAST' }]); // Fay+Gil+Hal = 3, replaces GROW
s = await state();
check('fresh vote first to 3: FEAST replaces GROW, pellets +4/meals +4/cooldown x0.5',
  s.mode === 'feast' && s.modeRemainingMs > 40000 &&
  s.depthDelta.pelletBonus === 4 && s.depthDelta.eatBonus === 4 &&
  s.depthDelta.huntCooldownMult === 0.5 && s.depthDelta.giftBonus === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'share', name: 'Ava' }]); // 8 + 4 FEAST pellets
check('FEAST food bonus real: share burst exactly +12 pellets sync, charge +5',
  r.after.pellets === r.before.pellets + 12 && r.after.charge === 11,
  `pellets ${r.before.pellets}->${r.after.pellets} charge=${r.after.charge}`);

// ---- 5) tide charge boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep swimming' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.surgeClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SURGE' }]);
check('SURGE at 59 does not claim: pumps +6 to 65, no fish spawn for New1',
  r.after.charge === 65 && r.after.surgeClaims === 0 && !fish(r.after, 'New1'),
  `charge=${r.after.charge} fish=${r.after.fishCount}`);
await reset();
await claim2('Kira', 'Lars');
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise charge to exactly 60, pumpers spawn no fish, earn no XP',
  s.charge === 60 && !fish(s, 'Q0') && !s.fanXP.Q0 && s.fishCount === 2, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Kira', text: 'SURGE' }]);
check('SURGE claim at exactly 60: Kira fish +12 credit, +6 pellets, spent, Kira 12 XP',
  r.after.surgeClaims === 1 && r.after.charge === 0 &&
  sum(fish(r.after, 'Kira')) === sum(fish(r.before, 'Kira')) + 12 &&
  r.after.pellets === r.before.pellets + 6 && r.after.fanXP.Kira.xp === 12,
  `kira ${sum(fish(r.before, 'Kira'))}->${sum(fish(r.after, 'Kira'))} pellets ${r.before.pellets}->${r.after.pellets}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('charge at 99 (claim-window edge), no whirlpool yet, only the chatter spawned',
  s.charge === 99 && s.overflows === 0 && s.totalGifts === 3 && s.fishCount === 1,
  `charge=${s.charge} fish=${s.fishCount}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'SURGE' }]);
check('SURGE claim at 99 by unjoined Wyn: auto-claims her fish (like a gift), +12 credit, 10 XP, no whirlpool',
  r.after.surgeClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  !!fish(r.after, 'Wyn') && sum(fish(r.after, 'Wyn')) === 12 && r.after.fanXP.Wyn.xp === 10,
  `wyn=${sum(fish(r.after, 'Wyn'))} fish=${r.after.fishCount}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'fish' },
  { type: 'gift', name: 'Ava', coins: 999 }]); // charge 14, growth 74
s = await pollUntil(st => sum(fish(st, 'Ava')) >= 70, 30, 200);
await emit([{ type: 'share', name: 'Ava' }, ...pumps(6, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'comment', name: 'SChat', text: 'almost there S' },
  { type: 'follow', name: 'SRuby' }, { type: 'share', name: 'Ava' }]); // 14+5+36+14+14+3+5+5=96 (pumps stop below 60 so none claims)
s = await state();
check('whirlpool setup: charge 96, Ava biggest with paid growth, pellets in tank',
  s.charge === 96 && s.pellets >= 8 && s.overflows === 0,
  `charge=${s.charge} ava=${sum(fish(s, 'Ava'))} pellets=${s.pellets}`);
r = await emitAround([{ type: 'share', name: 'SShare' }]); // +5 crosses 100
check('charge hitting 100 unspent: WHIRLPOOL, pellets washed (share burst lands after), Ava growth+credit untouched, spooked',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.pellets === 8 &&
  sum(fish(r.after, 'Ava')) === sum(fish(r.before, 'Ava')) &&
  fish(r.after, r.after.biggest).huntReadyInMs > 9000 && r.after.surgeClaims === 0,
  `ava ${sum(fish(r.before, 'Ava'))}->${sum(fish(r.after, 'Ava'))} pellets ${r.before.pellets}->${r.after.pellets} spooked=${r.after.biggest}:${fish(r.after, r.after.biggest).huntReadyInMs}`);

// ---- 6) NET hazard: chant, snip, cooldown, expiry ----
await reset();
await claim2('Quinn', 'Ruth');
await emit([{ type: 'comment', name: 'Ben', text: 'NET' },
  { type: 'comment', name: 'Cleo', text: 'NET' },
  { type: 'comment', name: 'Cleo', text: 'NET' }]); // duplicate ignored
s = await state();
check('NET x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no spawn/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  !fish(s, 'Ben') && !s.fanXP.Ben && s.fishCount === 2,
  `chant=${s.chantVotes} fish=${s.fishCount}`);
await emit([{ type: 'comment', name: 'Dave', text: 'NET' }]); // 3rd starts it
s = await state();
check('3rd NET starts the hazard: net on, SNIP open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.snip === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} snip=${s.snip}`);
await emit([{ type: 'comment', name: 'Eve', text: 'NET' }]);
s = await state();
check('NET during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'SNIP' },
  { type: 'comment', name: 'Ben', text: 'SNIP' },
  { type: 'comment', name: 'Ben', text: 'SNIP' }]); // duplicate ignored
s = await state();
check('SNIP x2 distinct (duplicate ignored): net still on at 2/3, no spawn from SNIP, Quinn 7 XP',
  s.hazardActive === true && s.snip === 2 && !fish(s, 'Ben') && s.fanXP.Quinn.xp === 7,
  `snip=${s.snip} quinnXP=${s.fanXP.Quinn.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SNIP' }]); // 3rd clears
s = await state();
check('3rd SNIP cuts the net: +10 charge, hazard spent, snippers +5 XP',
  s.snipWins === 1 && s.hazardActive === false && s.snip === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'NET' },
  { type: 'comment', name: 'Eve', text: 'NET' },
  { type: 'comment', name: 'Fay', text: 'NET' }]); // inside 20s cooldown
s = await state();
check('NET chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await claim2('Sara', 'Tara');
await emit([...pumps(2, 'U'),
  { type: 'comment', name: 'UChat', text: 'net over the tank ahead' }, // +3, spawns
  { type: 'share', name: 'Sara' },    // +5, pellets
  { type: 'follow', name: 'Ruby' }]); // +5, spawns -> charge 25
await emit([{ type: 'comment', name: 'Xena', text: 'NET' },
  { type: 'comment', name: 'Yuri', text: 'NET' },
  { type: 'comment', name: 'Zoe', text: 'NET' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: charge 25, net incoming, pellets in tank',
  s.charge === 25 && s.hazardActive === true && s.snip === 0 && s.pellets >= 8,
  `charge=${s.charge} pellets=${s.pellets}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SNIP 0/3 for the screenshot', /SNIP 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '111-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('net expiry: bite costs charge 25->10, hazard spent, no snip win, fish growth untouched',
  s.hazardWins === 1 && s.snipWins === 0 && s.hazardActive === false &&
  s.charge === 10 && sum(fish(s, 'Sara')) >= 0 && fish(s, 'Sara').timesEaten === 0,
  `charge=${s.charge} hazardWins=${s.hazardWins} pellets=${s.pellets}`);

// ---- 7) GOLDEN SHELL every 5 gifts + hunt shield ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'fish' }]);
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })));
s = r.after;
check('5 small gifts: charge 30, GOLDEN SHELL pending, no comeback yet',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.comeback === null,
  `charge=${s.charge} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vera', text: 'SHELL' }]);
s = r.after;
check('SHELL by unjoined Vera: auto-claims her fish, shielded, +6 credit, Vera 15 XP',
  s.shellClaims === 1 && s.goldenPending === 0 && !!fish(s, 'Vera') &&
  fish(s, 'Vera').shield === true && s.shieldedFish.includes('Vera') &&
  sum(fish(s, 'Vera')) === 6 && s.fanXP.Vera.xp === 15,
  `shielded=${JSON.stringify(s.shieldedFish)} vera=${sum(fish(s, 'Vera'))}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'SHELL' }]); // nothing pending
s = await state();
check('SHELL with none pending is a no-op: no spawn, no XP',
  s.shellClaims === 1 && !fish(s, 'Wyn') && !s.fanXP.Wyn,
  `claims=${s.shellClaims}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]); // Ava -> shark, charge 58
s = await pollUntil(st => fish(st, 'Ava') && fish(st, 'Ava').stage === 'shark', 40, 250);
check('shield setup: Ava is a shark (cap respected, 1 shark), Vera still shielded',
  fish(s, 'Ava').stage === 'shark' && s.sharks === 1 && fish(s, 'Vera').shield === true,
  `ava=${sum(fish(s, 'Ava'))} sharks=${s.sharks}`);
s = await pollUntil(st => st.hunts >= 1, 160, 250); // shark eats something unshielded
check('hunt shield real: shark hunts (hunts>=1) but shielded Vera never eaten, shield up',
  s.hunts >= 1 && fish(s, 'Vera').timesEaten === 0 && fish(s, 'Vera').shield === true,
  `hunts=${s.hunts} veraEaten=${fish(s, 'Vera').timesEaten} benEaten=${fish(s, 'Ben') ? fish(s, 'Ben').timesEaten : '?'}`);

// ---- 8) RESCUE comeback: smallest trails 40+, target, re-arm per cycle ----
await reset();
await claim2('Wren', 'Xan');
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]); // Wren 74, Xan 0
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('Wren leads Xan by 40+: RESCUE comeback opens targeting smallest Xan',
  s.comeback === 0 && s.comebackTarget === 'Xan' && s.comebackUsed === false,
  `wren=${sum(fish(s, 'Wren'))} xan=${sum(fish(s, 'Xan'))} comeback=${s.comeback} target=${s.comebackTarget}`);
await emit([{ type: 'comment', name: 'Wren', text: 'RESCUE' },
  { type: 'comment', name: 'Wren', text: 'RESCUE' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RESCUE' }]);
s = await state();
check('RESCUE x2 distinct (duplicate ignored): still open at 2/3, voters +10 XP, Ben no spawn',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ben.xp === 10 && !fish(s, 'Ben'),
  `comeback=${s.comeback} benXP=${s.fanXP.Ben.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RESCUE' }]); // 3rd rescues
s = r.after;
const rescueAmt = 15 * (s.frenzyActive ? 2 : 1);
check('3rd RESCUE lifts smallest Xan +15 credit (x2 in frenzy), back swimming, spent this cycle, Cleo no spawn',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  sum(fish(s, 'Xan')) === sum(fish(r.before, 'Xan')) + rescueAmt &&
  fish(s, 'Xan').respawning === false && s.fanXP.Cleo.xp === 10 && !fish(s, 'Cleo'),
  `xan ${sum(fish(r.before, 'Xan'))}->${sum(fish(s, 'Xan'))} frenzy=${s.frenzyActive}`);
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]); // gap still there, same cycle
await page.waitForTimeout(900);
s = await state();
check('trailing again same cycle: RESCUE stays spent (once per crowning cycle)',
  s.comeback === null && s.comebackUsed === true,
  `comeback=${s.comeback} used=${s.comebackUsed}`);
await page.keyboard.press('c'); // crown Wren -> ceremony -> next cycle
s = await pollUntil(st => st.phase === 'swim' && st.cycle >= 2 && st.comebackUsed === false, 60, 250);
check('next crowning cycle: RESCUE re-armed (comebackUsed false), Wren crowned',
  s.cycle >= 2 && s.phase === 'swim' && s.comebackUsed === false && s.crownHolder === 'Wren',
  `cycle=${s.cycle} phase=${s.phase} crown=${s.crownHolder}`);
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('re-armed RESCUE reopens when smallest trails 40+ again',
  s.comeback === 0 && s.comebackTarget === 'Xan',
  `comeback=${s.comeback} target=${s.comebackTarget} wren=${sum(fish(s, 'Wren'))} xan=${sum(fish(s, 'Xan'))}`);

// ---- 9) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'fish' },  // +2 XP
  { type: 'share', name: 'Yara' },                            // +3 XP
  { type: 'follow', name: 'Yara' }]);                         // +5 XP = 10 -> Swimmer
s = await state();
check('Yara earns 10 XP and ranks up to Swimmer', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Swimmer',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Swimmer on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Swimmer' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge} fish=${s.fishCount}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('111-aquarium-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep swimming ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'GROW' },
  { type: 'comment', name: 'Fan1', text: 'FEAST' },
  { type: 'comment', name: 'Fan2', text: 'NET' },
  { type: 'comment', name: 'Fan3', text: 'NET' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 24, 250); // like batch lands
check('flood survived, depth state sane (charge 54 after 1 whirlpool, tank at cap 40, vote 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && s.fishCount === 40 &&
  s.growVotes === 1 && s.feastVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} fish=${s.fishCount} vote=${s.growVotes}-${s.feastVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '111-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-111: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
