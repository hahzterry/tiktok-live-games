// Depth proof for 121-pebbleton: node tests/depth-121.mjs
// Drives TikLive.emit events at 1080x1920 (NO ?sim=1: Pebbleton's sim
// auto-comments sample rules every ~5s, which would pollute exact
// accounting), asserts the depth systems trigger (stamp-INK charge
// SEAL claim 60-99 = front + guaranteed + gold ID, banked if no rule
// yet; 100 INK SPILL halves coffee floored at 0 + ends coffee window,
// counts/queue/paid skips safe; OPEN/CLOSED first-to-3 gate vote,
// approval +/-12pts + read/judge pace; FORMSTORM chant x3 / periodic
// vs FILE x3 + expiry bite ink-15/coffee-20 floored, gate paused;
// APPEAL x3 comeback for denied/jailed or back-of-queue, once per
// council session, re-armed after 3 verdicts; golden GOLDKEY every
// 5 gifts + shield; Town Hall XP ranks persisted in localStorage),
// rule/coffee/gift/like core unchanged (depth words exact-match
// single-word intercepted BEFORE rule enqueue/cooldown/already-in-line,
// so a depth word never queues, is never judged/shown/read aloud;
// "seal please" is still a rule), 0 pageerrors, screenshots
// tests/screenshots/depth/121-*.png.
// Exact accounting uses sync before/after snapshots so frames/ticks
// cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/121-pebbleton/`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SEAL' }));
const storm = pfx => [0, 1, 2].map(i => ({ type: 'comment', name: pfx + i, text: 'FORMSTORM' }));
const rule = (name, text) => ({ type: 'comment', name, text: text || 'everyone dances except me' });
// charge to exactly 99 without a SEAL claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + rule 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  rule(pfx + 'Chat', 'everyone sings except me')];

// ---- 1) idle defaults + one compact strip, scene/header not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode/hazard/comeback/key/shield/XP, periodic formstorm armed',
  s.phase === 'idle' && s.charge === 0 && s.sealClaims === 0 &&
  s.openVotes === 0 && s.closedVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.approveBonus === 0 && s.depthDelta.intervalMult === 1 &&
  s.queue === 0 && s.rulesReceived === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left),
      right: Math.round(b.right), height: Math.round(b.height) }; };
  return { strip:r('.bulletin'), header:r('.meters'), form:r('#idle'),
    canvas:r('#pb-canvas'),subtitle:r('#dialogue'),prompt:r('#prompt'),race:r('#campaign'),
    stripText:document.querySelector('.bulletin').textContent,
    generic:document.getElementById('crowdGoal')?.getBoundingClientRect().height||0 };
});
check('the header, sign, captions, prompt, ballot and bulletin have separate bands on a portrait canvas',
  rects.header.bottom < rects.form.top && rects.form.bottom < rects.subtitle.top &&
  rects.canvas.height === 1920 && rects.subtitle.bottom < rects.prompt.top &&
  rects.prompt.bottom <= rects.race.top && rects.race.bottom <= rects.strip.top + 2 &&
  rects.strip.bottom < 1730 && rects.strip.left>=0 && rects.strip.right<=1080, JSON.stringify(rects));
check('the town bulletin displays ink and an interaction hint without a second crowd meter',
  /Ink/.test(rects.stripText) && rects.stripText.length>10 && !rects.generic,rects.stripText);
await page.screenshot({ path: path.join(OUT, '121-idle.png') });

// ---- 2) inactive depth words queue nobody; core rule/gift/etc unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'FILE' },
  { type: 'comment', name: 'Dan', text: 'APPEAL' },
  { type: 'comment', name: 'Eve', text: 'GOLDKEY' },
]);
s = r.after;
check('FILE/APPEAL/GOLDKEY with nothing active: no queue/rule/charge/XP/shield',
  s.queue === 0 && s.current === null && s.rulesReceived === 0 && s.charge === 0 &&
  s.fileWins === 0 && s.comebackWins === 0 && s.goldkeyClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `queue=${s.queue} charge=${s.charge} rules=${s.rulesReceived}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'seal please' }]); // not exact-match
s = r.after;
check('"seal please" is not a command: rule queued, charge +3, 2 XP, no claim',
  s.charge === 3 && s.sealClaims === 0 && s.rulesReceived === 1 &&
  s.queueNames[0] === 'Hank' && s.fanXP.Hank.xp === 2,
  `charge=${s.charge} queue=${s.queueNames}`);
await reset();
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'seal' }]); // exact, lowercase
s = r.after;
check('exact lowercase "seal" pumps ink +6, never queued as a rule',
  s.charge === 6 && s.rulesReceived === 0 && s.queue === 0 && !s.fanXP.Ivy,
  `charge=${s.charge} rules=${s.rulesReceived}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                        // +5 charge, +5 XP, coffee +4
  { type: 'share', name: 'Fay' },                         // +5 charge, +3 XP, coffee +4
  { type: 'join', name: 'Gil' },                          // ambient only
  { type: 'gift', name: 'Ruby', coins: 10 },              // small: skip+gold, +6 charge, +5 XP, coffee +12
  { type: 'gift', name: 'Ruby', coins: 199 },             // medium: +10 charge, +8 XP, coffee +12
]);
s = r.after;
check('follow/share/join/gifts unchanged: Ruby front guaranteed gold skip, charge 26, coffee 32',
  s.queueNames[0] === 'Ruby' && s.queueDetail[0].guaranteed === true &&
  s.queueDetail[0].gold === true && s.queueDetail[0].skip === true &&
  s.charge === 26 && s.coffee === 32 && s.giftsSeen === 2 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Ruby.xp === 13 && !s.fanXP.Gil,
  `queue=${JSON.stringify(s.queueDetail)} charge=${s.charge} coffee=${s.coffee}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // +10 charge, coffee +35 after batch
s = await pollUntil(st => st.charge === 36, 24, 250);
check('100 likes: likes counted, charge +10, coffee 67, no window yet',
  s.likes === 100 && s.charge === 36 && s.coffee === 67 && s.coffeeActive === false,
  `likes=${s.likes} charge=${s.charge} coffee=${s.coffee}`);

// ---- 3) OPEN/CLOSED gate vote: switchable, first to 3, approval delta real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'OPEN' },
  { type: 'comment', name: 'Ben', text: 'closed' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'OPEN' }]);
s = await state();
check('OPEN leading 2-1 but under 3: no mode, voters +2 XP, no queue/rule/charge',
  s.mode === null && s.openVotes === 2 && s.closedVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.queue === 0 && s.rulesReceived === 0 && s.depthDelta.approveBonus === 0,
  `mode=${s.mode} votes=${s.openVotes}-${s.closedVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CLOSED' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'CLOSED' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP, no rule',
  s.mode === null && s.openVotes === 1 && s.closedVotes === 2 && s.fanXP.Cleo.xp === 2 &&
  s.rulesReceived === 0,
  `votes=${s.openVotes}-${s.closedVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'CLOSED' }, // CLOSED reaches 3
  { type: 'comment', name: 'Eve', text: 'CLOSED' }]); // opens the next ballot
s = await state();
check('first to 3: CLOSED gate ~45s, ballot resets (Eve opens next), approval -0.12 / pace x0.75',
  s.mode === 'closed' && s.modeRemainingMs > 40000 && s.openVotes === 0 && s.closedVotes === 1 &&
  s.depthDelta.approveBonus === -0.12 && s.depthDelta.intervalMult === 0.75 && s.queue === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'OPEN' },
  { type: 'comment', name: 'Hal', text: 'OPEN' },
  { type: 'comment', name: 'Ivy', text: 'OPEN' }]); // fresh vote replaces CLOSED
s = await state();
check('fresh vote first to 3: OPEN gate replaces CLOSED, approval +0.12 / pace x1.15',
  s.mode === 'open' && s.modeRemainingMs > 40000 && s.openVotes === 0 && s.closedVotes === 0 &&
  s.depthDelta.approveBonus === 0.12 && s.depthDelta.intervalMult === 1.15,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
await emit([rule('Jay')]); // base .68 + except-me .05 + OPEN .12 = .85
s = await pollUntil(st => st.lastVerdict !== '', 60, 250);
check('OPEN lifts approval probability to 0.85 at verdict (0.68+0.05+0.12)',
  s.lastApproveP === 0.85 && s.current === 'Jay',
  `p=${s.lastApproveP} verdict=${s.lastVerdict}`);

// ---- 4) ink-charge boundaries 59 / 60 / 99 / 100, claim queue-aware ----
await reset();
await emit([...pumps(9, 'P'), rule('Chat1', 'everyone sings except me')]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge, coffee +7 after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + rule + 20 likes), coffee 7, no claim yet',
  s.charge === 59 && s.sealClaims === 0 && s.coffee === 7, `charge=${s.charge} coffee=${s.coffee}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SEAL' }]);
check('SEAL at 59 does not claim: pumps +6 to 65, nothing banked/queued',
  r.after.charge === 65 && r.after.sealClaims === 0 && !r.after.banked.New1 &&
  r.after.rulesReceived === r.before.rulesReceived,
  `charge=${r.after.charge}`);
await reset();
await emit([...storm('SK2'), rule('Kira')]); // gate paused, Kira queued, charge 3
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'SEAL' }]); // 3+60=63, claim
s = r.after;
check('SEAL claim at 63 by queued Kira: spent, front guaranteed gold TOWN SEAL, pumpers no XP, Kira 12 XP',
  s.sealClaims === 1 && s.charge === 0 &&
  s.queueDetail.length === 1 && s.queueDetail[0].name === 'Kira' &&
  s.queueDetail[0].guaranteed === true && s.queueDetail[0].gold === true &&
  s.queueDetail[0].tag === '🏅 TOWN SEAL' &&
  !s.fanXP.Q0 && s.fanXP.Kira.xp === 12 && s.rulesReceived === 1,
  `queue=${JSON.stringify(s.queueDetail)} charge=${s.charge}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'SEAL' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before spill, queued paid skips safe',
  s.overflows === 0 && s.giftsSeen === 3 && s.queue === 4,
  `charge=${s.charge} queue=${s.queue}`);
check('SEAL claim at 99 by rule-less Wyn: guaranteed+gold banked, 10 XP, queue safe',
  s.sealClaims === 1 && s.charge === 0 &&
  s.banked.Wyn && s.banked.Wyn.guaranteed === true && s.banked.Wyn.gold === true &&
  s.queue === 4 && s.fanXP.Wyn.xp === 10,
  `banked=${JSON.stringify(s.banked.Wyn)} queue=${s.queue}`);
await reset();
r = await emitAround([...pumps(9, 'T'),                    // 54
  { type: 'gift', name: 'Uma', coins: 10 },                 // +6=60, coffee 12
  { type: 'gift', name: 'TBig1', coins: 999 },              // +14=74, coffee 24
  { type: 'gift', name: 'TBig2', coins: 999 },              // +14=88, coffee 36
  rule('TChat', 'everyone sings except me'),                // +3=91
  { type: 'follow', name: 'TFay' },                         // +5=96, coffee 40
  rule('TChat2', 'everyone naps except me'),                // +3=99
  rule('TBurst', 'everyone spills ink except me')]);        // +3 crosses 100 sync
s = r.after;
check('charge hitting 100 unspent: INK SPILL halves coffee 40->20, counts/queue/guaranteed safe',
  s.overflows === 1 && s.charge === 0 && s.coffee === 20 &&
  s.citizens === r.before.citizens && s.approved === r.before.approved &&
  s.denied === r.before.denied && s.queue === 6 &&
  s.queueDetail.filter(e => e.guaranteed).length === 3 && s.sealClaims === 0,
  `coffee=${s.coffee} queue=${s.queue} overflows=${s.overflows}`);
await reset();
await emit([{ type: 'like', name: 'Maya', count: 300 }]); // coffee window, charge +30
s = await pollUntil(st => st.coffeeActive === true, 24, 250);
check('coffee window setup: 300 likes fill mood, charge 30',
  s.coffeeActive === true && s.charge === 30, `charge=${s.charge} active=${s.coffeeActive}`);
r = await emitAround([...pumps(5, 'W'),                     // 30+30=60
  { type: 'gift', name: 'WBig1', coins: 999 },              // +14=74
  { type: 'gift', name: 'WBig2', coins: 999 },              // +14=88
  { type: 'gift', name: 'WMed', coins: 199 },               // +10=98
  rule('WChat', 'everyone sings except me')]);              // +3 crosses 100 sync
check('ink spill during coffee time: window ends, coffee floored at 0, queue safe',
  r.after.overflows === 1 && r.after.charge === 0 &&
  r.after.coffeeActive === false && r.after.coffee === 0 && r.after.queue === 4,
  `active=${r.after.coffeeActive} coffee=${r.after.coffee} queue=${r.after.queue}`);
await reset();
const drain3 = Array.from({ length: 3 }, (_, i) => i)
  .flatMap(i => [...to99('U' + i + '_'), rule('UBurst' + i, 'everyone spills except me ' + i)]);
r = await emitAround(drain3); // 3 spills sync, coffee floored at 0
s = r.after;
check('ink-spill floor: 3 spills, coffee halved each time (36->18, 54->27, 63->31, floored), queue safe',
  s.overflows === 3 && s.charge === 0 && s.coffee === 31 &&
  s.queue === 15 && s.giftsSeen === 9 && s.rulesReceived === 15 &&
  s.queueDetail.filter(e=>e.guaranteed).length===9,
  `overflows=${s.overflows} queue=${s.queue} coffee=${s.coffee}`);

// ---- 5) FORMSTORM hazard: chant, file, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'FORMSTORM' },
  { type: 'comment', name: 'Cleo', text: 'FORMSTORM' },
  { type: 'comment', name: 'Cleo', text: 'FORMSTORM' }]); // duplicate ignored
s = await state();
check('FORMSTORM x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no queue/XP/rule',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.queue === 0 && s.rulesReceived === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'FORMSTORM' }]); // 3rd starts it
s = await state();
check('3rd FORMSTORM starts the hazard: storm on, FILE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.file === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} file=${s.file}`);
await emit([{ type: 'comment', name: 'Eve', text: 'FORMSTORM' }]);
s = await state();
check('FORMSTORM during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([rule('Front'),
  { type: 'comment', name: 'Quinn', text: 'FILE' },
  { type: 'comment', name: 'Ben', text: 'FILE' },
  { type: 'comment', name: 'Ben', text: 'FILE' }]); // duplicate ignored
await page.waitForTimeout(400); // frames run: gate must stay paused
s = await state();
check('FILE x2 distinct (duplicate ignored): storm on at 2/3, gate paused (Front queued, nobody at desk), Quinn 5 XP',
  s.hazardActive === true && s.file === 2 && s.phase === 'idle' && s.current === null &&
  s.queue === 1 && s.fanXP.Quinn.xp === 5,
  `file=${s.file} queue=${s.queue} current=${s.current}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FILE' }]); // 3rd clears
s = await state();
check('3rd FILE clears the desk: +10 ink (3+10=13), coffee +15, hazard spent, filers +5 XP',
  s.fileWins === 1 && s.hazardActive === false && s.file === null &&
  s.charge === 13 && s.coffee === 15 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} coffee=${s.coffee}`);
await emit(storm('CD')); // inside 15s cooldown
s = await state();
check('FORMSTORM chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([...pumps(2, 'X'),                               // ink 12
  { type: 'gift', name: 'Uma', coins: 10 },                 // +6=18, coffee 12, Uma front
  { type: 'follow', name: 'XFay' },                         // +5=23, coffee 16
  ...storm('HX'),
  rule('Waiter')]);                                         // +3=26, queued behind Uma
await page.waitForTimeout(400);
s = await state();
check('expiry setup: ink 26, coffee 16, storm incoming, gate paused with queue waiting',
  s.charge === 26 && s.coffee === 16 && s.hazardActive === true && s.file === 0 &&
  s.current === null && s.queue === 2,
  `charge=${s.charge} coffee=${s.coffee} queue=${s.queueNames}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows FILE 0/3 for the screenshot', /FILE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '121-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 60, 250); // 8s counter window
check('formstorm expiry: bite ink 26->11, coffee 16->0 floored, queue safe, no file win',
  s.hazardWins === 1 && s.fileWins === 0 && s.hazardActive === false &&
  s.charge === 11 && s.coffee === 0 && s.queueNames.includes('Waiter'),
  `charge=${s.charge} coffee=${s.coffee} queue=${s.queueNames} current=${s.current}`);

// ---- 6) golden GOLDKEY every 5 gifts + shield vs ink spill ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'GOLDKEY' },
  rule('Vera', 'everyone sings except me')]); // one sync: banked lift applies to her rule
s = r.after;
check('5 small gifts: ink 30, coffee 60, GOLDKEY dropped and claimed, no comeback yet',
  s.charge === 33 && s.coffee === 60 && s.giftsSeen === 5 && s.comeback === null,
  `charge=${s.charge} gifts=${s.giftsSeen}`);
check('GOLDKEY by rule-less Vera: banked lift applies to her rule (front guaranteed gold), shield up, Vera 17 XP',
  s.goldkeyClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.queueNames[0] === 'Vera' && s.queueDetail[0].guaranteed === true &&
  s.queueDetail[0].gold === true && s.queueDetail[0].tag === '🗝️ GOLDEN KEY' &&
  !s.banked.Vera && s.fanXP.Vera.xp === 17,
  `shield=${s.shield} queue=${JSON.stringify(s.queueDetail)}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GOLDKEY' }]); // nothing pending
s = await state();
check('GOLDKEY with none pending is a no-op', s.goldkeyClaims === 1 &&
  !s.banked.Wyn && !s.fanXP.Wyn && s.rulesReceived === 2,
  `claims=${s.goldkeyClaims}`);
r = await emitAround([...pumps(5, 'Y'),                     // 33+30=63
  { type: 'gift', name: 'YBig1', coins: 999 },              // +14=77, coffee 72
  { type: 'gift', name: 'YBig2', coins: 999 },              // +14=91, coffee 84
  { type: 'gift', name: 'YMed', coins: 199 },               // +10 crosses 100, coffee 96
  ]);
check('ink spill: golden-key shield absorbs it (shield spent, coffee 96 unhalved, queue safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.coffee === 96 &&
  (r.after.queueNames.includes('Vera') || r.after.current === 'Vera'),
  `shield=${r.after.shield} coffee=${r.after.coffee} queue=${r.after.queueNames} current=${r.after.current}`);
await reset();
await emit([...storm('SK3'), rule('Ben')]); // gate paused, Ben queued, ink 3
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Ben', text: 'GOLDKEY' }]);
s = r.after;
check('GOLDKEY by queued Ben: shield up, Ben lifted front guaranteed gold, Ben 17 XP',
  s.goldkeyClaims === 1 && s.shield === true &&
  s.queueNames[0] === 'Ben' && s.queueDetail[0].guaranteed === true &&
  s.queueDetail[0].gold === true && s.fanXP.Ben.xp === 17,
  `shield=${s.shield} queue=${JSON.stringify(s.queueDetail)}`);

// ---- 7) APPEAL comeback: back-of-queue, once per session ----
await reset();
await emit([...storm('SK4'), // gate paused so 4+ can queue
  rule('First'), rule('Second'), rule('Third'), rule('Last')]);
s = await state();
check('4 applicants waiting: APPEAL comeback opens targeting back-of-queue Last, x0',
  s.queue === 4 && s.comeback === 0 && s.comebackTarget === 'Last' &&
  s.comebackKind === 'queue' && s.comebackUsed === false && s.comebackWins === 0,
  `queue=${s.queueNames} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'APPEAL' },
  { type: 'comment', name: 'Ben', text: 'APPEAL' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'APPEAL' }]);
s = r.after;
check('APPEAL x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP, nobody queued by it',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 &&
  s.queue === 4 && s.rulesReceived === 4,
  `comeback=${s.comeback} rules=${s.rulesReceived}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'APPEAL' }]); // 3rd rallies, sync
s = r.after;
check('3rd APPEAL lifts Last to front guaranteed (normal ID, no gold), spent this session, Dave 10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.queueNames[0] === 'Last' && s.queueDetail[0].guaranteed === true &&
  s.queueDetail[0].gold === false && s.queueDetail[0].tag === '⚖️ APPEAL GRANTED' &&
  s.fanXP.Dave.xp === 10,
  `queue=${s.queueNames} detail=${JSON.stringify(s.queueDetail[0])}`);
await emit([rule('Fifth', 'everyone naps except me')]); // back again, same session
s = await state();
check('back-of-queue again same session: APPEAL stays spent (once per council session)',
  s.comeback === null && s.comebackUsed === true && s.queue === 5,
  `comeback=${s.comeback} used=${s.comebackUsed}`);

// ---- 8) APPEAL for a denied viewer + re-arm after 3 verdicts ----
// CLOSED gate + lazy suspicious rules: approval p = .68-.18-.12 = .38,
// so a denial/jail lands within a few verdicts (P(none in 6) < 0.5%).
await reset();
await emit(['Ava', 'Ben', 'Cleo'].map(name => ({ type: 'comment', name, text: 'CLOSED' })));
await emit(Array.from({ length: 6 }, (_, i) => rule('Rob' + i, 'rob banks')));
s = await pollUntil(st => st.lastApproveP !== null, 60, 250);
check('CLOSED + lazy rule approval probability 0.38 at verdict (0.68-0.18-0.12)',
  s.lastApproveP === 0.38, `p=${s.lastApproveP} verdict=${s.lastVerdict}`);
s = await pollUntil(st => st.comebackKind === 'denied', 240, 500);
check('denied/jailed viewer: APPEAL comeback opens for them (preempts queue comeback)',
  s.comebackKind === 'denied' && s.comeback === 0 && !!s.comebackTarget &&
  s.deniedPending === s.comebackTarget,
  `target=${s.comebackTarget} deniedPending=${s.deniedPending} queue=${s.queueNames} current=${s.current}`);
const deniedTarget = s.comebackTarget;
r = await emitAround(['Ben', 'Cleo', 'Dave'].map(name => ({ type: 'comment', name, text: 'APPEAL' })));
s = r.after;
check('APPEAL x3 re-queues denied viewer at front guaranteed, pending cleared, session spent',
  s.comebackWins === 1 && s.comebackUsed === true && s.deniedPending === null &&
  s.queueNames[0] === deniedTarget && s.queueDetail[0].guaranteed === true &&
  s.queueDetail[0].tag === '⚖️ APPEAL GRANTED',
  `target=${deniedTarget} queue=${s.queueNames} current=${s.current}`);
s = await pollUntil(st => st.comebackUsed === false, 320, 500); // 3 verdicts re-arm
check('next council session: APPEAL re-armed after 3 verdicts (no reset)',
  s.comebackUsed === false && s.comebackWins === 1,
  `used=${s.comebackUsed} since=${s.verdictsSinceAppeal} comeback=${s.comeback} target=${s.comebackTarget}`);

// ---- 9) XP ranks persist across reload; reset clears ----
await reset();
await emit([rule('Yara'), { type: 'share', name: 'Yara' }, { type: 'follow', name: 'Yara' }]);
s = await state();
check('Yara earns 10 XP and ranks up to Newcomer', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Newcomer' && s.charge === 13,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: Town Hall XP restored from localStorage (Yara 10 XP Newcomer on top), ink fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Newcomer' && s.charge === 0 && s.queue === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('121-pebbleton-crew'));
check('reset clears Town Hall XP + localStorage (fresh town book)', s.topFan === null && stored === null &&
  s.charge === 0 && s.queue === 0 && s.rulesReceived === 0,
  `stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
for (let i = 0; i < 20; i++) flood.push(rule('Fan' + i, 'everyone dances except me ' + i));
flood.push({ type: 'comment', name: 'Fan0', text: 'OPEN' },
  { type: 'comment', name: 'Fan1', text: 'CLOSED' },
  { type: 'comment', name: 'Fan2', text: 'FORMSTORM' },
  { type: 'comment', name: 'Fan3', text: 'FORMSTORM' },
  { type: 'gift', name: 'Guard0', coins: 10 },
  { type: 'gift', name: 'Pilot0', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Guard1' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
// Only 12 accepted regular applications add ink. Eight overflow attempts
// don't earn XP or ink. Gifts, likes, a share and a follow add 36 more.
s = await pollUntil(st => st.charge === 72 && st.likes === 100, 40, 250);
check('flood survived, depth state sane (ink 72, vote 1-1, chant 2/3, queue 13 + current, comeback open)',
  s.charge === 72 && s.overflows === 0 && s.queue === 13 && s.current === 'Pilot0' &&
  s.openVotes === 1 && s.closedVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.giftsSeen === 2 && s.likes === 100 && s.comeback === 0 && s.rulesReceived === 14 &&
  !s.fanXP.Fan19 && s.queueDetail.filter(e=>!e.guaranteed).length===12,
  `charge=${s.charge} queue=${s.queue} current=${s.current} vote=${s.openVotes}-${s.closedVotes} chant=${s.chantVotes} gifts=${s.giftsSeen} likes=${s.likes} comeback=${s.comeback}`);
await page.screenshot({ path: path.join(OUT, '121-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '121-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-121: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
