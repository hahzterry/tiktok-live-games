// Pass-21 engine proof: flood-compact ceremony, mood meter, skip-line
// walker, family costumes, speech. node tests/pass21-engine.mjs
// Games 001/040/119 full flow + 121 suppressed + fresh-page normal card.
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
const OUT = path.join(ROOT, 'tests', 'screenshots', 'pass21');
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
  const cer = document.getElementById('tl-fu-ceremony');
  const skip = document.querySelector('.tl-fu-w-skipw');
  const hat = document.querySelector('.tl-fu-w-hat');
  const prop = document.querySelector('.tl-fu-w-prop');
  return { ...p, cerW: cer.offsetWidth, cerTop: cer.offsetTop,
    skipTag: skip ? skip.querySelector('.tl-fu-w-skiptag')?.textContent : '',
    skipDomSlot: skip ? Number(skip.dataset.slot) : -1,
    hatText: hat ? hat.textContent : '', propText: prop ? prop.textContent : '',
    speechBottom: parseInt(document.getElementById('tl-fu-speech').style.bottom) || 0 };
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

for (const slug of ['001-team-clash', '040-love-stage', '119-myas-ice-cream-cart']) {
  const { page, errors } = await open(slug);
  // 1) likes fill mood (100 likes * 0.35 = 35%)
  await page.evaluate(() => window.TikLive.emit(
    { type: 'like', viewer: { name: 'MoodFan', photoUrl: '' }, count: 100 }));
  await page.waitForTimeout(350);
  let p = await probe(page);
  check(p.moodVisible && p.mood >= 30 && p.mood <= 36 && !p.moodHigh,
    `${slug} mood fill wrong: ${JSON.stringify(p)}`);
  await page.screenshot({ path: path.join(OUT, slug + '-mood-fill.png') });
  // 2) fill to full -> 25s MOOD HIGH + speech line
  await page.evaluate(() => window.TikLive.emit(
    { type: 'like', viewer: { name: 'MoodFan2', photoUrl: '' }, count: 220 }));
  await page.waitForTimeout(350);
  p = await probe(page);
  check(p.moodHigh && p.mood === 100 && p.moodSecsLeft >= 18 && p.moodSecsLeft <= 25,
    `${slug} mood high wrong: ${JSON.stringify(p)}`);
  check(p.speechVisible && p.speechText.includes('MOOD HIGH') && p.speechBottom >= 156,
    `${slug} mood speech wrong: ${p.speechText}`);
  check(p.moodText.includes('MOOD HIGH'), `${slug} mood pill wrong: ${p.moodText}`);
  await page.screenshot({ path: path.join(OUT, slug + '-mood-high.png') });
  // 3) normal walker wears family costume
  await page.evaluate(() => window.TikLive.emit(
    { type: 'comment', viewer: { name: 'CostumeKid', photoUrl: '' }, text: 'hello pass21' }));
  await page.waitForTimeout(700);
  p = await probe(page);
  check(p.walkersCostumed >= 1 && p.hatText === p.costumeHat && p.propText === p.costumeProp,
    `${slug} costume wrong: ${JSON.stringify(p)}`);
  // 4) large gift -> skip walker front slot + callout + ceremony;
  //    second large gift queues -> compact card (540 wide, top 300, 1.6s)
  await page.evaluate(() => {
    const v = n => ({ name: n, photoUrl: '' });
    window.TikLive.emit({ type: 'gift', viewer: v('SkipWhale'), coins: 999, giftName: 'Lion' });
    window.TikLive.emit({ type: 'gift', viewer: v('QueueWhale'), coins: 999, giftName: 'Lion' });
  });
  await page.waitForTimeout(1100);
  p = await probe(page);
  // First skip takes front slot 7; second skip queues behind it at 6.
  check(p.skipWalkers === 2 && p.skipDomSlot === 7 && p.skipSlot === 6 &&
    p.lastSkipName === 'QueueWhale' && p.skipTag.includes('SKIP'),
    `${slug} skip walker wrong: ${JSON.stringify(p)}`);
  check(p.speechText.includes('SKIP THE LINE'),
    `${slug} skip speech wrong: ${p.speechText}`);
  check(p.ceremonyVisible && p.cerQueued >= 1 && p.ceremonyCompact &&
    p.ceremonyDwell === 1600 && p.cerW === 540 && p.cerTop === 300,
    `${slug} compact ceremony wrong: ${JSON.stringify(p)}`);
  // Re-emit fresh so the (slow headless) screenshot still catches
  // live skip/costume walkers + compact card, not expired ones.
  await page.evaluate(() => {
    const v = n => ({ name: n, photoUrl: '' });
    window.TikLive.emit({ type: 'comment', viewer: v('ShotKid'), text: 'shot pass21' });
    window.TikLive.emit({ type: 'gift', viewer: v('ShotWhale'), coins: 999, giftName: 'Lion' });
    window.TikLive.emit({ type: 'gift', viewer: v('ShotWhale2'), coins: 999, giftName: 'Lion' });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, slug + '-flood-compact-skip.png') });
  check(errors.length === 0, `${slug} pageerrors: ${errors.join(' | ')}`);
  console.log(slug, JSON.stringify({ family: p.costumeFamily, hat: p.costumeHat,
    prop: p.costumeProp, mood: p.mood, moodSecs: p.moodSecsLeft,
    skipSlot: p.skipSlot, cerQueued: p.cerQueued, compact: p.ceremonyCompact,
    cerW: p.cerW, cerTop: p.cerTop, dwell: p.ceremonyDwell, errors: errors.length }));
  await page.close();
}

// Fresh page, single large gift, no flood -> full-size card stays.
{
  const { page, errors } = await open('001-team-clash');
  await page.evaluate(() => window.TikLive.emit(
    { type: 'gift', viewer: { name: 'SoloWhale', photoUrl: '' }, coins: 999, giftName: 'Lion' }));
  await page.waitForTimeout(600);
  const p = await probe(page);
  check(p.ceremonyVisible && !p.ceremonyCompact && p.ceremonyDwell === 2800 &&
    p.cerW === 672 && p.cerTop === 520,
    `001 normal ceremony wrong: ${JSON.stringify(p)}`);
  check(errors.length === 0, `001-normal pageerrors: ${errors.join(' | ')}`);
  console.log('001-normal', JSON.stringify({ compact: p.ceremonyCompact,
    cerW: p.cerW, cerTop: p.cerTop, dwell: p.ceremonyDwell, errors: errors.length }));
  await page.screenshot({ path: path.join(OUT, '001-team-clash-ceremony-normal.png') });
  await page.close();
}

// 121 Pebbleton: whole layer suppressed (own mood/ID), even flooded.
{
  const { page, errors } = await open('121-pebbleton');
  await page.evaluate(() => {
    const v = n => ({ name: n, photoUrl: '' });
    window.TikLive.emit({ type: 'like', viewer: v('PbFan'), count: 400 });
    window.TikLive.emit({ type: 'gift', viewer: v('PbWhale'), coins: 999, giftName: 'Lion' });
  });
  await page.waitForTimeout(700);
  const p = await probe(page);
  check(p.suppressed && !p.moodVisible && !p.moodHigh && !p.ceremonyVisible &&
    !p.collectVisible && p.skipWalkers === 0,
    `121 suppressed wrong: ${JSON.stringify(p)}`);
  check(errors.length === 0, `121 pageerrors: ${errors.join(' | ')}`);
  console.log('121-pebbleton', JSON.stringify({ suppressed: p.suppressed,
    moodVisible: p.moodVisible, ceremonyVisible: p.ceremonyVisible,
    skipWalkers: p.skipWalkers, errors: errors.length }));
  await page.screenshot({ path: path.join(OUT, '121-pebbleton-suppressed.png') });
  await page.close();
}

await browser.close(); server.close();
if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('pass21-engine: ALL PASS');
