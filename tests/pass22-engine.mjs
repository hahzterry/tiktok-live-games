// Pass-22 engine proof: mood pill out of chat zone (under legend/MVP),
// alternating bespoke/skip large-gift speech + speech lock, walker
// hat/name clearance + arms/badge, differentiated mascot reactions,
// flood dim. node tests/pass22-engine.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const cand = [process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href].filter(Boolean);
  for (const c of cand) { try { ({ chromium } = await import(c)); break; } catch {} }
  if (!chromium) throw new Error('Playwright not found');
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests', 'screenshots', 'pass22');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const fp = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  const f = fs.existsSync(fp) && fs.statSync(fp).isDirectory() ? path.join(fp, 'index.html') : fp;
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); }
    else { res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); } });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ headless: true });
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
const probe = page => page.evaluate(() => {
  const p = window.TikLive.featuresUI.pass16Probe();
  const stage = document.getElementById('stage');
  const scale = stage.getBoundingClientRect().width / 1080;
  const rect = el => { if (!el) return null; const r = el.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    return { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale,
      right: (r.right - sr.left) / scale, bottom: (r.bottom - sr.top) / scale,
      w: r.width / scale, h: r.height / scale }; };
  const overlap = (a, b) => (!a || !b) ? -1 :
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
  const walker = document.querySelector('.tl-fu-walker:not(.tl-fu-w-skipw)') ||
    document.querySelector('.tl-fu-walker');
  const skip = document.querySelector('.tl-fu-w-skipw');
  const arm = document.querySelector('.tl-fu-w-arm-l');
  return { ...p,
    legendRect: rect(document.getElementById('tl-fu-legend')),
    mvpRect: document.getElementById('tl-fu-mvp').hidden ? null
      : rect(document.getElementById('tl-fu-mvp')),
    hatNameOverlap: walker ? overlap(rect(walker.querySelector('.tl-fu-w-hat')),
      rect(walker.querySelector('.tl-fu-w-name'))) : -1,
    hatNameGap: walker ? rect(walker.querySelector('.tl-fu-w-hat')).y -
      rect(walker.querySelector('.tl-fu-w-name')).bottom : -999,
    skipHatOverlap: skip ? overlap(rect(skip.querySelector('.tl-fu-w-hat')),
      rect(skip.querySelector('.tl-fu-w-skiptag'))) : -1,
    skipHatNameOverlap: skip ? overlap(rect(skip.querySelector('.tl-fu-w-hat')),
      rect(skip.querySelector('.tl-fu-w-name'))) : -1,
    moodFits: (() => { const m = document.getElementById('tl-fu-mood');
      return m.scrollWidth <= m.clientWidth + 2; })(),
    armBg: arm ? getComputedStyle(arm).backgroundColor : '',
    armAnim: arm ? getComputedStyle(arm).animationName : '' };
});
async function open(slug) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.goto(`http://127.0.0.1:${port}/games/${slug}/`, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await page.waitForFunction(() => window.TikLive?.featuresUI?.pass16Probe);
  return { page, errors };
}
const emit = (page, ev) => page.evaluate(e => window.TikLive.emit(e), ev);
const V = n => ({ name: n, photoUrl: '' });

for (const slug of ['001-team-clash', '040-love-stage']) {
  const { page, errors } = await open(slug);
  // 1) mood pill: left column under legend, bottom above chat (y1400)
  let p = await probe(page);
  check(p.moodVisible && !p.moodInChatZone && p.moodRect.bottom <= 1400 &&
    p.moodRect.x >= 20 && p.moodRect.right <= 270 &&
    p.moodRect.y >= p.legendRect.bottom,
    `${slug} mood placement wrong: ${JSON.stringify(p.moodRect)} legend=${JSON.stringify(p.legendRect)}`);
  await page.screenshot({ path: path.join(OUT, slug + '-mood-top.png') });
  // 2) comment -> walker armed/badged, hat clear of name, mascot nod
  await emit(page, { type: 'comment', viewer: V('ArmKid'), text: 'hello pass22' });
  await page.waitForTimeout(400);
  p = await probe(page);
  check(p.walkersArmed >= 1 && p.walkersBadged >= 1 &&
    p.armBg && p.armBg !== 'rgba(0, 0, 0, 0)' && p.armAnim.includes('armswing'),
    `${slug} walker arms wrong: armed=${p.walkersArmed} badged=${p.walkersBadged} bg=${p.armBg} anim=${p.armAnim}`);
  check(p.hatNameOverlap === 0 && p.hatNameGap >= 2,
    `${slug} hat/name overlap=${p.hatNameOverlap} gap=${p.hatNameGap}`);
  check(p.mascotReaction === 'comment' && p.mascotReactionClass === 'tl-fu-mascot-nod',
    `${slug} comment reaction wrong: ${p.mascotReaction}/${p.mascotReactionClass}`);
  // 3) join -> wave; like -> wiggle
  await emit(page, { type: 'join', viewer: V('WaveKid') });
  await page.waitForTimeout(250);
  p = await probe(page);
  check(p.mascotReaction === 'join' && p.mascotReactionClass === 'tl-fu-mascot-wave',
    `${slug} join reaction wrong: ${p.mascotReaction}/${p.mascotReactionClass}`);
  await emit(page, { type: 'like', viewer: V('WiggleFan'), count: 10 });
  await page.waitForTimeout(250);
  p = await probe(page);
  check(p.mascotReaction === 'like' && p.mascotReactionClass === 'tl-fu-mascot-wiggle',
    `${slug} like reaction wrong: ${p.mascotReaction}/${p.mascotReactionClass}`);
  // 4) first large gift -> BESPOKE line (not shadowed), locked speech,
  //    skip walker hat clear of tag+name, mood drops below MVP
  await emit(page, { type: 'gift', viewer: V('BespokeWhale'), coins: 999, giftName: 'Lion' });
  await page.waitForTimeout(500);
  p = await probe(page);
  check(p.lastGiftSpeechKind === 'bespoke' && p.speechVisible &&
    p.speechText === p.lastGiftSpeechLine && !p.speechText.includes('SKIP THE LINE'),
    `${slug} bespoke gift speech wrong: kind=${p.lastGiftSpeechKind} text=${p.speechText}`);
  check(p.speechLocked && p.speechLockMsLeft > 0 && p.speechLockMsLeft <= 2600,
    `${slug} speech lock wrong: locked=${p.speechLocked} left=${p.speechLockMsLeft}`);
  check(p.skipWalkers >= 1 && p.skipHatOverlap === 0 && p.skipHatNameOverlap === 0,
    `${slug} skip hat overlap tag=${p.skipHatOverlap} name=${p.skipHatNameOverlap}`);
  check(p.mascotReaction === 'gift' && p.mascotReactionClass === 'tl-fu-mascot-hop',
    `${slug} gift reaction wrong: ${p.mascotReaction}/${p.mascotReactionClass}`);
  const lockedText = p.speechText;
  await emit(page, { type: 'comment', viewer: V('Chatter'), text: 'overwrite?' });
  await page.waitForTimeout(300);
  p = await probe(page);
  check(p.speechText === lockedText,
    `${slug} locked speech overwritten: ${p.speechText} != ${lockedText}`);
  // MVP now exists (gift tally): mood must sit below it, still no chat
  await page.waitForTimeout(1100); // 1s refresh re-places under MVP
  p = await probe(page);
  check(!p.moodInChatZone && p.moodRect.bottom <= 1400 &&
    (!p.mvpRect || p.moodRect.y >= p.mvpRect.bottom - 2),
    `${slug} mood under MVP wrong: mood=${JSON.stringify(p.moodRect)} mvp=${JSON.stringify(p.mvpRect)}`);
  // 5) second large gift -> SKIP callout; flood dim engaged
  await emit(page, { type: 'gift', viewer: V('SkipWhale22'), coins: 999, giftName: 'Lion' });
  await emit(page, { type: 'gift', viewer: V('FloodWhale'), coins: 999, giftName: 'Lion' });
  await page.waitForTimeout(500);
  p = await probe(page);
  // third gift flips back to bespoke; assert alternation via kind cycle
  check(p.lastGiftSpeechKind === 'bespoke',
    `${slug} gift speech alternation wrong after 3rd: ${p.lastGiftSpeechKind}`);
  check(p.flood && p.floodDim, `${slug} flood dim wrong: flood=${p.flood} dim=${p.floodDim}`);
  await page.screenshot({ path: path.join(OUT, slug + '-flood-dim.png') });
  // 6) mood high -> celebrate + locked MOOD HIGH speech, pill still clear
  await emit(page, { type: 'like', viewer: V('MoodFan22'), count: 400 });
  await page.waitForTimeout(400);
  p = await probe(page);
  check(p.moodHigh && p.speechText.includes('MOOD HIGH') && p.speechLocked,
    `${slug} mood high wrong: high=${p.moodHigh} text=${p.speechText}`);
  check(p.mascotReaction === 'mood' && p.mascotReactionClass === 'tl-fu-mascot-celebrate',
    `${slug} mood reaction wrong: ${p.mascotReaction}/${p.mascotReactionClass}`);
  check(p.moodFits, `${slug} mood label clipped at 240px wide`);
  check(!p.moodInChatZone && p.moodRect.bottom <= 1400 && p.moodText.includes('MOOD HIGH'),
    `${slug} mood high placement wrong: ${JSON.stringify(p.moodRect)} ${p.moodText}`);
  await page.screenshot({ path: path.join(OUT, slug + '-mood-high-top.png') });
  check(errors.length === 0, `${slug} pageerrors: ${errors.join(' | ')}`);
  console.log(slug, JSON.stringify({ moodRect: p.moodRect, moodTop: p.moodTop,
    giftKind: p.lastGiftSpeechKind, armed: p.walkersArmed,
    hatGap: Math.round(p.hatNameGap), floodDim: p.floodDim,
    reaction: p.mascotReaction, errors: errors.length }));
  await page.close();
}

// Explicit two-gift alternation on a fresh page (bespoke -> skip).
{
  const { page, errors } = await open('119-myas-ice-cream-cart');
  await emit(page, { type: 'gift', viewer: V('FirstWhale'), coins: 999, giftName: 'Lion' });
  await page.waitForTimeout(450);
  let p = await probe(page);
  check(p.lastGiftSpeechKind === 'bespoke' && p.speechText === p.lastGiftSpeechLine,
    `119 first gift not bespoke: ${p.lastGiftSpeechKind} ${p.speechText}`);
  const bespoke = p.speechText;
  await emit(page, { type: 'gift', viewer: V('SecondWhale'), coins: 999, giftName: 'Lion' });
  await page.waitForTimeout(450);
  p = await probe(page);
  check(p.lastGiftSpeechKind === 'skip' && p.speechText.includes('SKIP THE LINE') &&
    p.speechText.includes('SecondWhale') && p.speechText !== bespoke,
    `119 second gift not skip: ${p.lastGiftSpeechKind} ${p.speechText}`);
  check(!p.moodInChatZone && p.moodRect.bottom <= 1400,
    `119 mood placement wrong: ${JSON.stringify(p.moodRect)}`);
  check(errors.length === 0, `119 pageerrors: ${errors.join(' | ')}`);
  console.log('119-myas-ice-cream-cart', JSON.stringify({ bespoke,
    skip: p.speechText, moodRect: p.moodRect, errors: errors.length }));
  await page.screenshot({ path: path.join(OUT, '119-myas-ice-cream-cart-skip.png') });
  await page.close();
}

// 121 Pebbleton: layer suppressed, mood hidden (never in chat zone).
{
  const { page, errors } = await open('121-pebbleton');
  await emit(page, { type: 'like', viewer: V('PbFan'), count: 400 });
  await emit(page, { type: 'gift', viewer: V('PbWhale'), coins: 999, giftName: 'Lion' });
  await page.waitForTimeout(600);
  const p = await probe(page);
  check(p.suppressed && !p.moodVisible && !p.moodInChatZone && p.skipWalkers === 0,
    `121 suppressed wrong: ${JSON.stringify({ s: p.suppressed, mv: p.moodVisible, chat: p.moodInChatZone })}`);
  check(errors.length === 0, `121 pageerrors: ${errors.join(' | ')}`);
  console.log('121-pebbleton', JSON.stringify({ suppressed: p.suppressed,
    moodVisible: p.moodVisible, errors: errors.length }));
  await page.close();
}

await browser.close(); server.close();
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('pass22-engine: ALL PASS');
