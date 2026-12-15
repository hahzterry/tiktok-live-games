// United panel test (pass 22): catalogue drift, load, search/filter
// counts, switch 001/040/111/119/121, sim gift reaches game, global
// persist+apply, per-game override isolation, favorites/recent,
// keyboard next, OBS link, shuffle button + r, preset load scope
// (global vs this-game), event-log filter + clear, stage fit/actual,
// copy OBS+sim, compact status strip, screenshots desktop + 390x844.
// Usage: node tests/panel.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const candidates = [process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href].filter(Boolean);
  for (const c of candidates) {
    try { ({ chromium } = await import(c)); break; } catch { /* next */ }
  }
  if (!chromium) throw new Error('Playwright not found');
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screenshots/panel');
fs.mkdirSync(SHOTS, { recursive: true });
execFileSync('node', [path.join(ROOT, 'tools/build-catalogue.mjs'), '--check'], { stdio: 'inherit' });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let fp = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const ok = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails.push(name);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base }).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(base + '/panel.html#001-team-clash');
await page.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const catLen = await page.evaluate(() => window.__tlPanel.catalogue.length);
ok('catalogue enumerated', catLen === 122, String(catLen));
const countText = await page.textContent('#count');
ok('browser count', countText.includes('122 of 122'), countText.trim());
const rows = await page.locator('#gameList .game').count();
ok('122 rows rendered', rows === 122, String(rows));

// search + family filter counts
await page.fill('#q', 'pebbleton');
await page.waitForFunction(() => document.querySelectorAll('#gameList .game').length === 1);
ok('search pebbleton = 1', true);
await page.fill('#q', '');
await page.selectOption('#familySel', 'battle');
const battleRows = await page.locator('#gameList .game').count();
const battleExpected = await page.evaluate(() =>
  window.__tlPanel.catalogue.filter((g) => g.family === 'battle').length);
ok('family filter battle', battleRows === battleExpected, battleRows + '/' + battleExpected);
await page.selectOption('#familySel', 'all');

// switch sample games through the UI list
for (const slug of ['040-love-stage', '111-aquarium', '119-myas-ice-cream-cart', '121-pebbleton', '122-starlight-cafe', '001-team-clash']) {
  const exists = await page.evaluate((s) => window.__tlPanel.catalogue.some((g) => g.slug === s), slug);
  if (!exists) { ok('switch ' + slug, false, 'not in catalogue'); continue; }
  await page.evaluate((s) => {
    document.querySelector(`#gameList .game[data-slug="${s}"]`).scrollIntoView();
    document.querySelector(`#gameList .game[data-slug="${s}"]`).click();
  }, slug);
  await page.waitForFunction((s) => window.__tlPanel.current().slug === s && window.__tlPanel.bridgeReady(),
    slug, { timeout: 15000 });
  const title = await page.textContent('#nowTitle');
  ok('switch ' + slug, title.length > 3, title.trim());
}

// sim gift reaches game (event log + tally)
if (await page.isVisible('[data-tab="manage"]')) await page.click('[data-tab="manage"]');
await page.evaluate(() => document.querySelector('[data-sim="gift-large"]').click());
await page.waitForFunction(() => document.querySelectorAll('#eventLog li').length >= 1, null, { timeout: 8000 });
const logText = await page.textContent('#eventLog');
ok('sim gift in event log', /gift/.test(logText), logText.trim().slice(0, 80));
await page.waitForFunction(() => /Gifts/.test(document.querySelector('#statusList').textContent) &&
  /[1-9]\d* ·/.test(document.querySelector('#statusList').textContent), null, { timeout: 8000 })
  .then(() => ok('tally shows gift', true)).catch(() => ok('tally shows gift', false));

// global setting: roundSeconds 77 applies + persists across reload
await page.evaluate(() => {
  document.querySelector('#scopeGlobal').click();
  const el = document.querySelector('#f-roundSeconds');
  el.value = '77'; el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForFunction(async () => {
  const cfg = await window.__tlPanel.bridge('configGet', {});
  return cfg && cfg.roundSeconds === 77;
}, null, { timeout: 8000 }).then(() => ok('global roundSeconds applied to game', true))
  .catch(() => ok('global roundSeconds applied to game', false));
await page.reload();
await page.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const persisted = await page.evaluate(() => ({
  round: document.querySelector('#f-roundSeconds').value,
  last: window.__tlPanel.current().slug,
  recent: window.__tlPanel.store().recent,
}));
ok('global persists after reload', persisted.round === '77', JSON.stringify(persisted));
ok('last game restored', persisted.last === '001-team-clash', persisted.last);
ok('recent tracked', persisted.recent.includes('121-pebbleton'), persisted.recent.join(','));

// per-game override: keyword only on 001, not on 119
await page.evaluate(() => {
  document.querySelector('#scopeGame').click();
  const el = document.querySelector('#f-keyword');
  el.value = 'PANELTEST'; el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForFunction(async () => (await window.__tlPanel.bridge('configGet', {})).keyword === 'PANELTEST',
  null, { timeout: 8000 }).then(() => ok('per-game keyword applied', true))
  .catch(() => ok('per-game keyword applied', false));
await page.evaluate(() => window.__tlPanel.loadGame('119-myas-ice-cream-cart'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady() &&
  window.__tlPanel.current().slug === '119-myas-ice-cream-cart', null, { timeout: 15000 });
const kw119 = await page.evaluate(async () => (await window.__tlPanel.bridge('configGet', {})).keyword);
ok('override does not leak to 119', kw119 !== 'PANELTEST', 'keyword=' + JSON.stringify(kw119));
await page.evaluate(() => window.__tlPanel.loadGame('001-team-clash'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady() &&
  window.__tlPanel.current().slug === '001-team-clash', null, { timeout: 15000 });
const kw001 = await page.evaluate(async () => (await window.__tlPanel.bridge('configGet', {})).keyword);
ok('override returns on 001', kw001 === 'PANELTEST', kw001);

// favorite persists
await page.click('#btnFav');
const fav = await page.evaluate(() => window.__tlPanel.store().favorites);
ok('favorite saved', fav.includes('001-team-clash'), fav.join(','));

// keyboard next (focus body first)
await page.evaluate(() => document.body.focus());
await page.keyboard.press('ArrowRight');
await page.waitForFunction(() => window.__tlPanel.current().num === 2, null, { timeout: 8000 });
ok('keyboard ArrowRight switches', true);

// OBS link
await page.evaluate(() => window.__tlPanel.loadGame('121-pebbleton'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
await page.click('#btnObsCopy');
await page.waitForTimeout(400);
const clip = await page.evaluate(async () => {
  try { return await navigator.clipboard.readText(); } catch { return ''; }
});
const fallbackVal = await page.evaluate(() => document.querySelector('#copyFallback').value);
ok('OBS link correct', (clip || fallbackVal).endsWith('/games/121-pebbleton/'), clip || fallbackVal);

// ---- pass 21: shuffle button + keyboard r (always a different game)
await page.click('#btnShuffle');
await page.waitForFunction(() => window.__tlPanel.current().slug !== '121-pebbleton' &&
  window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const shuffled1 = await page.evaluate(() => window.__tlPanel.current().slug);
ok('shuffle button switches game', shuffled1 !== '121-pebbleton', shuffled1);
await page.evaluate(() => document.body.focus());
await page.keyboard.press('r');
await page.waitForFunction((prev) => window.__tlPanel.current().slug !== prev &&
  window.__tlPanel.bridgeReady(), shuffled1, { timeout: 15000 });
const shuffled2 = await page.evaluate(() => window.__tlPanel.current().slug);
ok('keyboard r shuffles again', shuffled2 !== shuffled1, shuffled1 + ' -> ' + shuffled2);
await page.evaluate(() => window.__tlPanel.loadGame('121-pebbleton'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady() &&
  window.__tlPanel.current().slug === '121-pebbleton', null, { timeout: 15000 });

// ---- pass 21: preset load scope (this-game vs global)
// Save a preset from the current effective set (global roundSeconds 77).
await page.evaluate(() => {
  document.querySelector('#scopeGlobal').click();
  document.querySelector('#presetName').value = 'pass21-test';
  document.querySelector('#btnPresetSave').click();
});
await page.waitForFunction(() =>
  /saved/.test(document.querySelector('#settingsMsg').textContent) &&
  [...document.querySelector('#presetSel').options].some((o) => o.value === 'pass21-test'),
  null, { timeout: 8000 }).then(() => ok('preset saved', true)).catch(() => ok('preset saved', false));
// Move global away from the preset, then load preset into THIS GAME only.
await page.evaluate(() => {
  document.querySelector('#presetSel').value = 'pass21-test';
  const el = document.querySelector('#f-roundSeconds');
  el.value = '33'; el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForFunction(async () =>
  (await window.__tlPanel.bridge('configGet', {})).roundSeconds === 33, null, { timeout: 8000 });
await page.evaluate(() => {
  const sel = document.querySelector('#presetScope');
  sel.value = 'game'; sel.dispatchEvent(new Event('change', { bubbles: true }));
});
const loadLabel = await page.textContent('#btnPresetLoad');
ok('preset load scope label = this game', /this game/.test(loadLabel), loadLabel.trim());
await page.evaluate(() => document.querySelector('#btnPresetLoad').click());
await page.waitForFunction(() => {
  const st = window.__tlPanel.store();
  return st.perGame['121-pebbleton'] && st.perGame['121-pebbleton'].roundSeconds === 77 &&
    /loaded into this game/.test(document.querySelector('#settingsMsg').textContent);
}, null, { timeout: 8000 }).catch(() => {});
const presetGame = await page.evaluate(async () => {
  const st = window.__tlPanel.store();
  const cfg = await window.__tlPanel.bridge('configGet', {});
  return { global: st.global.roundSeconds,
    override: st.perGame['121-pebbleton'] && st.perGame['121-pebbleton'].roundSeconds,
    applied: cfg.roundSeconds,
    msg: document.querySelector('#settingsMsg').textContent };
});
ok('preset load this-game: override set, global untouched, applied',
  presetGame.override === 77 && presetGame.global === 33 && presetGame.applied === 77 &&
  /loaded into this game/.test(presetGame.msg),
  JSON.stringify(presetGame));
// Now load the same preset into GLOBAL.
await page.evaluate(() => {
  const sel = document.querySelector('#presetScope');
  sel.value = 'global'; sel.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#presetSel').value = 'pass21-test';
  document.querySelector('#btnPresetLoad').click();
});
await page.waitForFunction(() => window.__tlPanel.store().global.roundSeconds === 77,
  null, { timeout: 8000 }).then(() => ok('preset load global: global updated', true))
  .catch(() => ok('preset load global: global updated', false));
// Clean up: delete preset, clear 121 overrides, back to global scope.
await page.evaluate(() => {
  document.querySelector('#presetSel').value = 'pass21-test';
  document.querySelector('#btnPresetDelete').click();
  document.querySelector('#scopeGame').click();
  const clear = document.querySelector('#btnClearOverrides');
  if (!clear.hidden) clear.click();
  document.querySelector('#scopeGlobal').click();
});
await page.waitForTimeout(600);

// ---- pass 21: event log filter + clear (comment / gift / system)
await page.evaluate(() => {
  document.querySelector('[data-sim="comment"]').click();
  document.querySelector('[data-sim="gift-small"]').click();
  document.querySelector('[data-sim="follow"]').click();
});
await page.waitForFunction(() => {
  const cats = [...document.querySelectorAll('#eventLog li')].map((li) => li.dataset.cat);
  return cats.includes('comment') && cats.includes('gift') && cats.includes('system');
}, null, { timeout: 8000 }).catch(() => {});
for (const f of ['gift', 'comment', 'system']) {
  await page.evaluate((name) =>
    document.querySelector(`[data-logfilter="${name}"]`).click(), f);
  const vis = await page.evaluate(() =>
    [...document.querySelectorAll('#eventLog li')].filter((li) => !li.hidden)
      .map((li) => li.dataset.cat));
  ok('log filter ' + f + ' only', vis.length >= 1 && vis.every((c) => c === f), vis.join(','));
}
await page.evaluate(() => document.querySelector('[data-logfilter="all"]').click());
const allVis = await page.evaluate(() => {
  const items = [...document.querySelectorAll('#eventLog li')];
  return { total: items.length, shown: items.filter((li) => !li.hidden).length,
    count: document.querySelector('#logCount').textContent };
});
ok('log filter all shows everything', allVis.total >= 3 && allVis.shown === allVis.total,
  JSON.stringify(allVis));

// ---- pass 21: compact status strip under stage
await page.waitForFunction(() =>
  /[1-9]\d* gifts?/.test(document.querySelector('#stripTally').textContent),
  null, { timeout: 8000 }).catch(() => {});
const strip = await page.evaluate(() => {
  const r = document.querySelector('#statusStrip').getBoundingClientRect();
  const stage = document.querySelector('#stageWrap').getBoundingClientRect();
  return { visible: r.height > 0 && r.width > 0, underStage: r.top >= stage.bottom - 2,
    bridge: document.querySelector('#stripBridge').textContent,
    paused: document.querySelector('#stripPaused').textContent,
    tally: document.querySelector('#stripTally').textContent };
});
ok('status strip visible under stage w/ bridge+paused+tally',
  strip.visible && strip.underStage && /bridge/.test(strip.bridge) &&
  /paused (yes|no)/.test(strip.paused) && /gifts?/.test(strip.tally), JSON.stringify(strip));

await page.evaluate(() => document.querySelector('#btnClearLog').click());
const cleared = await page.evaluate(() => ({
  items: document.querySelectorAll('#eventLog li').length,
  count: document.querySelector('#logCount').textContent }));
ok('log clear empties', cleared.items === 0, JSON.stringify(cleared));

// ---- pass 21: stage fit toggle fit <-> actual (scrolls inside wrap)
await page.click('#btnStageFit');
const actual = await page.evaluate(() => {
  const wrap = document.querySelector('#stageWrap');
  return { mode: window.__tlPanel.stageMode(),
    boxW: document.querySelector('#stageScale').getBoundingClientRect().width,
    scrollable: wrap.scrollWidth > wrap.clientWidth,
    label: document.querySelector('#btnStageFit').textContent };
});
ok('stage actual = 1080 wide + scrollable', actual.mode === 'actual' &&
  Math.round(actual.boxW) === 1080 && actual.scrollable, JSON.stringify(actual));
await page.click('#btnStageFit');
const fit = await page.evaluate(() => ({
  mode: window.__tlPanel.stageMode(),
  boxW: document.querySelector('#stageScale').getBoundingClientRect().width }));
ok('stage fit restored (scaled down)', fit.mode === 'fit' && fit.boxW < 1080, JSON.stringify(fit));

// ---- pass 21: copy OBS+sim link
await page.click('#btnObsSimCopy');
await page.waitForTimeout(400);
const simClip = await page.evaluate(async () => {
  try { return await navigator.clipboard.readText(); } catch { return ''; }
});
const simFallback = await page.evaluate(() => document.querySelector('#copyFallback').value);
ok('copy OBS+sim link', (simClip || simFallback).endsWith('/games/121-pebbleton/?sim=1'),
  simClip || simFallback);
await page.waitForTimeout(800);

// ---- pass 22: shuffle respects the current filter (family subset)
// Current game is 121-pebbleton (town), outside the arcade subset.
await page.selectOption('#familySel', 'arcade');
const subset = await page.evaluate(() => window.__tlPanel.filtered());
ok('arcade subset enumerated', subset.length >= 2 && subset.length < 20, subset.join(','));
const shuffleAria = await page.getAttribute('#btnShuffle', 'aria-label');
ok('shuffle aria names shown count', shuffleAria.includes(subset.length + ' shown'), shuffleAria);
const picks = [];
let prevPick = await page.evaluate(() => window.__tlPanel.current().slug);
for (let i = 0; i < 8; i++) {
  if (i % 2 === 0) await page.click('#btnShuffle');
  else { await page.evaluate(() => document.body.focus()); await page.keyboard.press('r'); }
  const slug = await page.evaluate(() => window.__tlPanel.current().slug);
  picks.push(slug);
  if (slug === prevPick) picks.push('REPEAT');
  prevPick = slug;
  await page.waitForTimeout(350); // human pace; 8 instant iframe swaps starve the bridge
}
ok('shuffle x8 (button+r) stays in family subset, never repeats',
  picks.every((s) => subset.includes(s)), picks.join(' -> '));
// No bridgeReady wait on the random subset pick: games boot slowly
// under parallel test load and the next shuffle supersedes it anyway;
// bridge readiness is asserted on 121 right below.

// search subset of 1: shuffle lands on it, then current-only = no-op
// (family back to all first — 121 is town, arcade+pebbleton = empty)
await page.selectOption('#familySel', 'all');
await page.fill('#q', 'pebbleton');
await page.click('#btnShuffle');
await page.waitForFunction(() => window.__tlPanel.current().slug === '121-pebbleton' &&
  window.__tlPanel.bridgeReady(), null, { timeout: 30000 });
ok('shuffle search subset of 1 lands on it', true);
await page.click('#btnShuffle');
const onlyMsg = await page.evaluate(() => ({
  slug: window.__tlPanel.current().slug,
  msg: document.querySelector('#copyMsg').textContent }));
ok('shuffle current-only filter = no-op + status msg',
  onlyMsg.slug === '121-pebbleton' && /only the current game/.test(onlyMsg.msg),
  JSON.stringify(onlyMsg));

// empty filter: empty-state + clear button; shuffle no-op there too
await page.fill('#q', 'zzzz-no-match');
await page.waitForFunction(() => !document.querySelector('#emptyState').hidden);
await page.click('#btnShuffle');
const emptyMsg = await page.evaluate(() => ({
  slug: window.__tlPanel.current().slug,
  msg: document.querySelector('#copyMsg').textContent,
  rows: document.querySelectorAll('#gameList .game').length }));
ok('empty filter: shuffle no-op + status msg',
  emptyMsg.slug === '121-pebbleton' && /no games match/.test(emptyMsg.msg) && emptyMsg.rows === 0,
  JSON.stringify(emptyMsg));
await page.click('#btnClearFilters');
const clearedFilter = await page.evaluate(() => ({
  q: document.querySelector('#q').value,
  fam: document.querySelector('#familySel').value,
  rows: document.querySelectorAll('#gameList .game').length,
  emptyHidden: document.querySelector('#emptyState').hidden }));
ok('clear filters restores 122 rows',
  clearedFilter.q === '' && clearedFilter.fam === 'all' && clearedFilter.rows === 122 &&
  clearedFilter.emptyHidden, JSON.stringify(clearedFilter));

// keyboard ? help overlay, Esc closes (blur first: clear-filters left
// focus in #q, where '?' correctly types into search instead)
await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
await page.keyboard.press('?');
const helpOpen = await page.evaluate(() => ({
  hidden: document.querySelector('#helpOverlay').hidden,
  expanded: document.querySelector('#btnHelp').getAttribute('aria-expanded'),
  text: document.querySelector('#helpOverlay').textContent }));
ok('? opens shortcuts help', !helpOpen.hidden && helpOpen.expanded === 'true' &&
  /Shuffle within/.test(helpOpen.text), helpOpen.text.trim().slice(0, 60));
await page.keyboard.press('Escape');
const helpClosed = await page.evaluate(() => document.querySelector('#helpOverlay').hidden);
ok('Esc closes help', helpClosed === true);

// favorites + recent survive a reload (persistence check)
await page.addInitScript(() => {
  window.readyGames = [];
  window.addEventListener('message', e => {
    if (e.data?.tlPanel === 1 && e.data.event === 'ready') window.readyGames.push(e.data.payload.gameId);
  });
});
await page.reload();
await page.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const persisted2 = await page.evaluate(() => ({
  fav: window.__tlPanel.store().favorites,
  recent: window.__tlPanel.store().recent,
  current: window.__tlPanel.current().slug,
  favPressed: document.querySelector('#btnFav').getAttribute('aria-pressed') }));
ok('fav+recent persist after reload',
  persisted2.fav.includes('001-team-clash') && persisted2.recent.includes('121-pebbleton') &&
  persisted2.current === '121-pebbleton', JSON.stringify(persisted2));
await page.waitForTimeout(800);
const readyGames = await page.evaluate(() => window.readyGames);
ok('one ready message after game registration',
  readyGames.length === 1 && readyGames[0] === '121-pebbleton', JSON.stringify(readyGames));

// screenshots desktop + phone
await page.screenshot({ path: path.join(SHOTS, 'panel-desktop.png') });
const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pp = await phone.newPage();
pp.on('pageerror', (e) => errors.push('phone: ' + e));
await pp.goto(base + '/panel.html#121-pebbleton');
await pp.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
await pp.waitForTimeout(1200);
const stageBox = await pp.evaluate(() => {
  const r = document.querySelector('#stageWrap').getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, h: r.height };
});
ok('phone stage in first screen', stageBox.top < 844 && stageBox.h > 300, JSON.stringify(stageBox));
const phoneStrip = await pp.evaluate(() => {
  const r = document.querySelector('#statusStrip').getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, text: document.querySelector('#statusStrip').textContent.trim() };
});
ok('phone status strip in first screen', phoneStrip.bottom < 844 && /bridge/.test(phoneStrip.text),
  JSON.stringify(phoneStrip));
// pass 22: strip is ONE line at 390px — every visible segment (incl.
// '1×') shares the same top, nothing overflows the strip box.
const stripLine = await pp.evaluate(() => {
  const strip = document.querySelector('#statusStrip');
  const sr = strip.getBoundingClientRect();
  const segs = [...strip.children]
    .filter((el) => getComputedStyle(el).display !== 'none')
    .map((el) => { const r = el.getBoundingClientRect();
      return { id: el.id, top: r.top, left: r.left, right: r.right, text: el.textContent }; });
  return { segs, stripH: sr.height, stripRight: sr.right,
    scrollH: strip.scrollHeight, clientH: strip.clientHeight,
    pausedHidden: getComputedStyle(document.querySelector('#stripPaused')).display === 'none' };
});
const segTops = stripLine.segs.map((s) => s.top);
ok('phone strip one line, 1x inline, no overflow',
  stripLine.segs.length >= 3 &&
  Math.max(...segTops) - Math.min(...segTops) <= 2 &&
  stripLine.segs.every((s) => s.right <= stripLine.stripRight + 1) &&
  stripLine.segs.some((s) => s.id === 'stripMult' && /×/.test(s.text)) &&
  stripLine.scrollH <= stripLine.clientH + 1 && stripLine.stripH < 40,
  JSON.stringify(stripLine));
await pp.screenshot({ path: path.join(SHOTS, 'panel-phone.png') });

ok('zero console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.close();
console.log(fails.length ? `\nPANEL TEST FAIL (${fails.length}): ${fails.join(', ')}` : '\nPANEL TEST PASS');
process.exit(fails.length ? 1 : 0);
