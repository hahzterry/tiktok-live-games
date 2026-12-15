// Depth proof for 035-block-jury: node tests/depth-035.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (COURT FAVOR meter: VERDICT at 60-99 surges, 100 =
// CONTEMPT docking the leader; MERCY/STRICT tug; OBJECTION hazard vs
// OBJECT x3 + expiry penalty; APPEAL x3 comeback at gap 10; GOLD SEAL
// every 5 gifts; Jury XP ranks persisted in localStorage), normal
// comments unchanged, 0 pageerrors, screenshots tests/screenshots/depth/035-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/035-block-jury/?sim=1`;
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
// Fast phases for the proof; hazard under manual control unless stated.
const tune = () => page.evaluate(() => {
  const st = window.__tiklive.settings;
  st.lobbyMs = 1800; st.ratingMsPerContestant = 14000;
  st.objectionEveryMs = 60000; st.objectionCooldownMs = 0; st.objectionWindowMs = 12000;
  window.TikLive.config.set('roundSeconds', 60); // duels 60s: screenshots are slow headless
});
await tune();
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
const emit = evs => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = () => page.evaluate(() => window.__tiklive.state());
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function waitPhase(phase, timeoutMs = 20000) {
  const t0 = Date.now();
  let s = await state();
  while (s.phase !== phase && Date.now() - t0 < timeoutMs) {
    await page.waitForTimeout(200); s = await state();
  }
  return s;
}
const cheerOf = (s, n) => (s.contestants.find(c => c.name === n) || {}).cheer;

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 940px) ----
let s = await state();
check('idle defaults: favor 0, no tug/objection/appeal/seal/crew, lobby, 0 contestants',
  s.favor === 0 && s.verdicts === 0 && s.mode === null && s.objection === null &&
  s.appeal === null && s.sealsPending === 0 && s.topCrew === null &&
  s.phase === 'lobby' && s.contestants.length === 0,
  `favor=${s.favor} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bj-header'), hero: r('.p2-hero'),
    scene: r('#bj-canvas-wrap'), cta: r('#bj-cta'),
    ctaText: document.getElementById('bj-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=940px (not shrunk), CTA clear of chat zone',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 940 && rects.cta.bottom <= 1560,
  JSON.stringify(rects));
check('rotating prompt teaches VERDICT/OBJECT', /VERDICT/.test(rects.ctaText) && /OBJECT/.test(rects.ctaText), rects.ctaText);
await page.screenshot({ path: path.join(OUT, '035-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello court!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: +1 XP, +3 favor, no contestant/mode change',
  s.crew.Ava.xp === 1 && s.favor === 3 && s.contestants.length === 0 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} favor=${s.favor}`);
await comment('Ben', 'VERDICT');   // favor under 60
await comment('Cleo', 'OBJECT');   // no objection
await comment('Dan', 'APPEAL');    // no duel
await comment('Eve', 'SEAL');      // no seal pending
await comment('Finn', 'OBJECTION'); // lobby: hazard cannot fire
await page.waitForTimeout(400);
s = await state();
check('VERDICT/OBJECT/APPEAL/SEAL/OBJECTION with nothing active: no-op, no XP, favor untouched',
  s.verdicts === 0 && s.sustained === 0 && s.appealSaves === 0 && s.sealsClaimed === 0 &&
  s.objections === 0 && s.favor === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `verdicts=${s.verdicts} favor=${s.favor}`);
await comment('Gus', 'verdict please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"verdict please" is not a command: normal comment, favor 6',
  s.favor === 6 && s.crew.Gus.xp === 1, `favor=${s.favor}`);

// ---- 3) MERCY/STRICT tug (switchable, tie = neutral) ----
await comment('Ava', 'MERCY');
await comment('Ben', 'strict'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('MERCY/STRICT tied 1-1: mode neutral, first tug vote +2 XP',
  s.mode === null && s.mercyVotes === 1 && s.strictVotes === 1 && s.crew.Ava.xp === 3,
  `mode=${s.mode} votes=${s.mercyVotes}-${s.strictVotes}`);
await comment('Cleo', 'MERCY');
await page.waitForTimeout(300);
s = await state();
check('MERCY leading 2-1: mode=mercy', s.mode === 'mercy' && s.mercyVotes === 2, `mode=${s.mode}`);
await comment('Cleo', 'STRICT'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=strict, no double XP',
  s.mode === 'strict' && s.mercyVotes === 1 && s.strictVotes === 2 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.mercyVotes}-${s.strictVotes}`);
await comment('Cleo', 'STRICT'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate tug vote is a no-op', s.strictVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.mercyVotes}-${s.strictVotes}`);

// ---- 4) rating phase: MERCY gift cheers x2, OBJECTION vs OBJECT x3, VERDICT surge ----
await reset();
await emit([
  { type: 'comment', name: 'Pia', text: 'ME' },
  { type: 'comment', name: 'Quinn', text: 'ME' },
]);
s = await waitPhase('rating');
check('2 contestants entered (favor 6 from entry comments), Pia on the stand',
  s.contestants.length === 2 && s.stand === 'Pia' && s.favor === 6 && s.crew.Pia.xp === 3,
  `stand=${s.stand} favor=${s.favor} names=${s.contestants.map(c => c.name)} pia=${JSON.stringify(s.crew.Pia)}`);
await comment('Zoe', '9');
await comment('Omar', '8');
await comment('Zoe', 'MERCY');
await comment('Omar', 'MERCY');
await page.waitForTimeout(350);
s = await gift('Ruby', 10); // small gift on the stand: cheer 1 x2 MERCY, favor +8 (6+6 ratings+8=20)
check('ratings land (Pia avg 8.5), MERCY mode, gift cheers doubled to 2, favor 20',
  s.contestants[0].avg === 8.5 && s.mode === 'mercy' && cheerOf(s, 'Pia') === 2 && s.favor === 20,
  `avg=${s.contestants[0].avg} cheer=${cheerOf(s, 'Pia')} favor=${s.favor}`);
await comment('Chaos', 'OBJECTION');
await page.waitForTimeout(300);
s = await state();
check('OBJECTION hazard opens at 0/3 during rating', s.objection === 0 && s.objections === 1,
  `objection=${s.objection}`);
await comment('L1', 'OBJECT');
await comment('L2', 'OBJECT');
await comment('L2', 'OBJECT'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('OBJECT x2 distinct (duplicate ignored): still open at 2/3',
  s.objection === 2 && s.sustained === 0, `objection=${s.objection}`);
await comment('L3', 'OBJECT');
await page.waitForTimeout(350);
s = await state();
check('3rd OBJECT sustains: objection cleared, +10 favor (30), objectors +5 XP',
  s.objection === null && s.sustained === 1 && s.favor === 30 && s.crew.L1.xp === 5,
  `sustained=${s.sustained} favor=${s.favor}`);
await emit([{ type: 'like', name: 'Rosa', count: 250 }]); // +25 favor = 55
await emit([{ type: 'like', name: 'Rosa', count: 100 }]); // +10 favor = 65
await page.waitForTimeout(400);
s = await state();
const stripDom = await page.evaluate(() => ({
  favor: document.getElementById('d-favor').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('favor charged to 65; strip shows VERDICT READY/tug/seal progress/rank',
  s.favor === 65 && /VERDICT 65!/.test(stripDom.favor) && /MERCY 2/.test(stripDom.vote) &&
  /seal 1\/5/.test(stripDom.context) && /XP/.test(stripDom.rank),
  `favor=${s.favor} ${JSON.stringify(stripDom)}`);
await page.screenshot({ path: path.join(OUT, '035-feature.png') });
await comment('Uma', 'VERDICT');
await page.waitForTimeout(350);
s = await state();
check('VERDICT at 65: stand +15 cheers (Pia 17), favor spent, Uma Juror (10 XP)',
  s.verdicts === 1 && s.favor === 0 && cheerOf(s, 'Pia') === 17 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `verdicts=${s.verdicts} cheer=${cheerOf(s, 'Pia')} uma=${JSON.stringify(s.crew.Uma)}`);

// ---- 5) duel: STRICT leader gifts +50%, APPEAL x3, MERCY follow/like double, SEAL ----
s = await waitPhase('final', 25000);
check('final duel reached (2 advance): A=Pia vs B=Quinn, 0-0',
  s.duel && s.duel.a === 'Pia' && s.duel.b === 'Quinn' && s.duel.votesA === 0 && s.duel.votesB === 0,
  `duel=${JSON.stringify(s.duel)} phase=${s.phase}`);
await comment('Ben', 'STRICT');
await comment('Cleo', 'STRICT');
await comment('Dan', 'STRICT'); // strict 3 > mercy 2
await page.waitForTimeout(300);
await comment('Ivy', 'A');
await page.waitForTimeout(350);
s = await gift('Ivy', 10); // small +3, STRICT leader bonus +2 = +5 -> A 6
check('STRICT court: leader gift +50% (A 1+5=6), Ivy 8 XP, favor 11',
  s.mode === 'strict' && s.duel.votesA === 6 && s.duel.votesB === 0 &&
  s.crew.Ivy.xp === 8 && s.favor === 11,
  `mode=${s.mode} votes=${s.duel.votesA}-${s.duel.votesB} favor=${s.favor}`);
s = await gift('Ivy', 199); // medium +10 +5 strict = +15 -> A 21, gap 21
await page.waitForTimeout(400); // appeal opens on the 250ms tick
s = await state();
check('gap 21 opens APPEAL at 0/3, Ivy Juror (16 XP), favor 23',
  s.duel.votesA === 21 && s.appeal === 0 && s.crew.Ivy.xp === 16 && s.favor === 23,
  `votes=${s.duel.votesA}-${s.duel.votesB} appeal=${s.appeal}`);
await page.screenshot({ path: path.join(OUT, '035-duel.png') });
await comment('W1', 'APPEAL');
await comment('W2', 'APPEAL');
await comment('W2', 'APPEAL'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('APPEAL x2 distinct: still open at 2/3, B still 0',
  s.appeal === 2 && s.appealSaves === 0 && s.duel.votesB === 0, `appeal=${s.appeal}`);
await comment('W3', 'APPEAL');
await page.waitForTimeout(350);
s = await state();
check('3rd APPEAL granted: trailer +12 (21-12), pleaders +10 XP (Juror)',
  s.appeal === null && s.appealSaves === 1 && s.duel.votesB === 12 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `votes=${s.duel.votesA}-${s.duel.votesB} saves=${s.appealSaves}`);
await comment('Eve', 'MERCY');
await comment('Finn', 'MERCY'); // mercy 4 > strict 3
await page.waitForTimeout(300);
await emit([{ type: 'follow', name: 'Gus' }]); // MERCY: underdog follow 2x2=4 -> B 16
await page.waitForTimeout(600);
s = await state();
check('MERCY court: follow underdog votes doubled (B 16), Gus 5 XP, favor 31',
  s.mode === 'mercy' && s.duel.votesB === 16 && s.crew.Gus.xp === 5 && s.favor === 31,
  `mode=${s.mode} votes=${s.duel.votesA}-${s.duel.votesB} favor=${s.favor}`);
await emit([{ type: 'like', name: 'Kai', count: 20 }]); // +2 favor; comeback +2 MERCY -> B 18
await page.waitForTimeout(1100); // like meter bucket
s = await state();
check('MERCY court: 20 likes = +2 comeback votes (B 18), favor 33',
  s.duel.votesB === 18 && s.favor === 33, `votes=${s.duel.votesA}-${s.duel.votesB} favor=${s.favor}`);
s = await gift('Hana', 10); // underdog B +3 = 21, gifts 4
s = await gift('Ivan', 10); // underdog is A now? tied 21-21 -> underdog B (lower avg) +3 = 24, gifts 5 -> SEAL
check('5th gift drops GOLD SEAL, B leads 24-21, favor 49',
  s.totalGifts === 5 && s.sealsPending === 1 && s.duel.votesA === 21 && s.duel.votesB === 24 && s.favor === 49,
  `gifts=${s.totalGifts} seals=${s.sealsPending} votes=${s.duel.votesA}-${s.duel.votesB} favor=${s.favor}`);
await comment('Uma', 'SEAL'); // no duel vote -> underdog A +6 = 27
await page.waitForTimeout(350);
s = await state();
check('SEAL claimed: underdog +6 (A 27-24), Uma Foreperson (25 XP)',
  s.sealsPending === 0 && s.sealsClaimed === 1 && s.duel.votesA === 27 &&
  s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `votes=${s.duel.votesA}-${s.duel.votesB} uma=${JSON.stringify(s.crew.Uma)}`);

// ---- 6) CONTEMPT at 100 unspent (lobby: cheers halved) ----
await page.evaluate(() => { window.__tiklive.settings.lobbyMs = 30000; });
await reset();
await emit([
  { type: 'comment', name: 'Tara', text: 'ME' },
  { type: 'comment', name: 'Ugo', text: 'ME' },
]);
await page.waitForTimeout(700); // entries land (favor 6)
await emit([{ type: 'like', name: 'Maya', count: 500 }]);
await emit([{ type: 'like', name: 'Maya', count: 500 }]);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // favor 66
await page.waitForTimeout(300);
await comment('Uma', 'VERDICT'); // lobby surge: +5 cheers each, favor 0
await page.waitForTimeout(300);
s = await state();
check('lobby VERDICT: every contestant +5 cheers, favor spent',
  s.verdicts === 1 && s.favor === 0 && cheerOf(s, 'Tara') === 5 && cheerOf(s, 'Ugo') === 5,
  `favor=${s.favor} cheers=${cheerOf(s, 'Tara')}/${cheerOf(s, 'Ugo')}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]);
await emit([{ type: 'like', name: 'Maya', count: 500 }]);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // favor 75
s = await gift('Zoe', 999); // large +18 favor = 93, Zoe 20 XP
check('favor overcharged to 93, Zoe Juror (20 XP)', s.favor === 93 && s.crew.Zoe.xp === 20,
  `favor=${s.favor} zoe=${JSON.stringify(s.crew.Zoe)}`);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // +10 -> 103 CONTEMPT
await page.waitForTimeout(400);
s = await state();
check('favor hitting 100 unspent: CONTEMPT, favor 0, all cheers halved (5->2)',
  s.contempts === 1 && s.favor === 0 && cheerOf(s, 'Tara') === 2 && cheerOf(s, 'Ugo') === 2,
  `contempts=${s.contempts} favor=${s.favor} cheers=${cheerOf(s, 'Tara')}/${cheerOf(s, 'Ugo')}`);
await page.evaluate(() => { window.__tiklive.settings.lobbyMs = 1800; });

// ---- 7) OBJECTION expiry penalty (stand docked 10 cheers) ----
await page.evaluate(() => { window.__tiklive.settings.objectionWindowMs = 900; });
await reset();
await emit([
  { type: 'comment', name: 'Vera', text: 'ME' },
  { type: 'comment', name: 'Walt', text: 'ME' },
]);
s = await waitPhase('rating');
s = await gift('Ruby', 999); // stand cheer 5, favor 6+18=24
await emit([{ type: 'like', name: 'Maya', count: 400 }]); // +20 = 44
await emit([{ type: 'like', name: 'Maya', count: 200 }]); // +20 = 64
await page.waitForTimeout(300);
await comment('Uma', 'VERDICT'); // stand +15 cheers = 20
await page.waitForTimeout(300);
s = await state();
check('stand cheers built to 20 before the objection', cheerOf(s, 'Vera') === 20 && s.favor === 0,
  `cheer=${cheerOf(s, 'Vera')} favor=${s.favor}`);
await comment('Chaos', 'OBJECTION');
await page.waitForTimeout(1600); // 900ms window expires unanswered
s = await state();
check('OBJECTION unanswered: expired, stand docked 10 cheers (20->10)',
  s.objection === null && s.objectionExpired === 1 && cheerOf(s, 'Vera') === 10,
  `expired=${s.objectionExpired} cheer=${cheerOf(s, 'Vera')}`);
await page.evaluate(() => { window.__tiklive.settings.objectionWindowMs = 12000; });

// ---- 8) Jury XP persists in localStorage across reload; reset clears it ----
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1100);
await tune();
s = await state();
check('Jury XP survives reload (Uma 10 XP Juror from localStorage)',
  s.crew.Uma && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1 && s.topCrew.v >= 10,
  `uma=${JSON.stringify(s.crew.Uma)} top=${JSON.stringify(s.topCrew)}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('035-block-jury:jury-xp'));
check('reset clears crew + localStorage XP', s.topCrew === null && stored === null,
  `top=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 9) flood ----
const flood = [];
const texts = ['ME', 'hello court', 'MERCY', 'STRICT', 'VERDICT', 'OBJECT', 'APPEAL', 'SEAL', '9', 'A'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2600);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.favor < 100 && s.sealsPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.contestants.length <= 8 &&
  (s.objection === null || s.objection <= 3),
  `gifts=${s.totalGifts} favor=${s.favor} crew=${Object.keys(s.crew).length} contestants=${s.contestants.length} mode=${s.mode} contempts=${s.contempts}`);
await page.screenshot({ path: path.join(OUT, '035-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '035-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-035: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
