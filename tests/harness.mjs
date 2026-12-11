// TikLive test harness — loads each game headless at 1080x1920, fails on ANY
// console error or page error, injects a scripted event sequence, asserts the
// game state actually changed, screenshots the result, then runs the pass-11
// engine feature checks (legend, tally/config/host/tts/drawAvatar presence,
// profanity mask, duplicate + emoji-spam suppression, gift v2 fields + tally
// + MVP strip, preset round-trip, priority queue order) in the page.
// Pass-12 adds: prompt/CTA bottom edge above the TikTok chat inset
// (stage y<=1400), legend/MVP stack clear of header-stat elements,
// config.roundSeconds round-trip + TikLive.roundSeconds helper, and the
// per-viewer like-cooldown gate (default off, suppress, pass after).
// Pass-16 adds: PFP-head bodies, numbered ceremony card, collection
// bar, queue walk-in, mascot speech, ambient strip (army-live study).
// Pass-14 adds: footer/status/moment clearance (layoutProbe footersClear,
// like promptsClear), prompt-band presence iff a cluster is lifted,
// config.goalTarget round-trip + TikLive.goalTarget helper + preset
// round-trip, and a synthetic *-moment line that must cluster-lift and
// separate from the prompt instead of overlapping it.
// Usage: node tests/harness.mjs [game-slug ...]
//   no args  -> every folder under games/
//   one slug -> just that game (e.g. node tests/harness.mjs 001-team-clash)
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  // Fallbacks for environments where Playwright is installed outside this
  // repository: PLAYWRIGHT_MODULE, then the maintainer's local tools folder.
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href,
  ].filter(Boolean);
  let lastError;
  for (const candidate of candidates) {
    try {
      ({ chromium } = await import(candidate));
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (!chromium) {
    throw new Error('Playwright not found. Install it or set PLAYWRIGHT_MODULE. ' + (lastError?.message || ''));
  }
}
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAMES_DIR = path.join(ROOT, 'games');
const SEQ_DIR = path.join(ROOT, 'tests', 'sequences');
const SHOT_DIR = path.join(ROOT, 'tests', 'screenshots');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
      fs.readFile(filePath, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function genericSequence() {
  // Fallback when a game ships no tests/sequences/<slug>.json.
  // Covers every event type; per-game files should be more specific.
  const v = (name) => ({ name, photoUrl: '' });
  return [
    { event: { type: 'join', viewer: v('Ava') }, delayMs: 200 },
    { event: { type: 'comment', viewer: v('Ava'), text: 'A' }, delayMs: 200 },
    { event: { type: 'comment', viewer: v('Liam'), text: 'B' }, delayMs: 200 },
    { event: { type: 'like', viewer: v('Maya'), count: 50 }, delayMs: 200 },
    { event: { type: 'gift', viewer: v('Noah'), coins: 10 }, delayMs: 300 },
    { event: { type: 'gift', viewer: v('Zoe'), coins: 199 }, delayMs: 300 },
    { event: { type: 'gift', viewer: v('Ethan'), coins: 999 }, delayMs: 300 },
    { event: { type: 'share', viewer: v('Luna') }, delayMs: 200 },
    { event: { type: 'follow', viewer: v('Omar') }, delayMs: 200 },
    { event: { type: 'comment', viewer: v('Ivy'), text: 'hello' }, delayMs: 200 },
  ];
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// Pass-11 engine feature checks, run in-page after the mechanics sequence
// and screenshot (so probe events cannot disturb either). Returns a list of
// failure strings; empty = all checks passed. Every probe uses a unique
// viewer/text so game state from the sequence cannot satisfy an assert by
// accident, and config is reset to defaults before returning.
async function engineChecks(page) {
  const failures = [];
  // Legend: features-ui loads async and polls, so wait for it to render.
  try {
    await page.waitForFunction(() => {
      const el = document.getElementById('tl-fu-legend');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 40 && r.height > 10 && cs.display !== 'none' &&
        cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 &&
        el.textContent.includes('🌹') && el.textContent.includes('🎁') &&
        el.textContent.includes('🦁');
    }, null, { timeout: 6000 });
  } catch {
    const legendText = await page.evaluate(() => {
      const el = document.getElementById('tl-fu-legend');
      return el ? JSON.stringify(el.textContent) : '(no #tl-fu-legend element)';
    }).catch(() => '(evaluate failed)');
    failures.push('engine: legend not visible with gift tiers 🌹/🎁/🦁, text=' + legendText);
  }

  // Pass-12: every visible prompt/CTA/join element must sit above the
  // TikTok chat inset (stage bottom <=1400) or clear of chat+rail
  // horizontally. Independent DOM probe (not the engine's own report);
  // layout arbitration is async, so wait for it to settle.
  const promptProbe = () => {
    const stage = document.getElementById('stage');
    if (!stage) return ['(no #stage)'];
    const sr = stage.getBoundingClientRect();
    const scale = sr.width / stage.offsetWidth || 1;
    const root = document.getElementById('tl-fu-root');
    const els = [...stage.querySelectorAll(
      '[class*="-prompt"],[class*="-cta"],[class*="-join"],[id$="-cta"],[id$="-prompt"],[id$="-join"],#prompt')]
      .filter((el) => !(root && root.contains(el)) && (el.textContent || '').trim());
    const outer = els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
    const bad = [];
    for (const el of outer) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' ||
          parseFloat(cs.opacity) < 0.05 || el.classList.contains('tl-card-yielded')) continue;
      const x = (r.left - sr.left) / scale, w = r.width / scale;
      const h = r.height / scale, bottom = (r.bottom - sr.top) / scale;
      if (w < 80 || h < 18 || h > 640) continue;
      if (bottom > 1402 && (x < 760 || x + w > 910)) {
        bad.push((el.id ? '#' + el.id : '') + '.' + String(el.className).trim().split(/\s+/).join('.') +
          ' bottom=' + Math.round(bottom) + ' x=' + Math.round(x) + ' w=' + Math.round(w));
      }
    }
    return bad;
  };
  try {
    await page.waitForFunction((probeSrc) => {
      const probe = eval('(' + probeSrc + ')');
      return probe().length === 0;
    }, promptProbe.toString(), { timeout: 4000 });
  } catch {
    const bad = await page.evaluate(promptProbe).catch(() => ['(evaluate failed)']);
    failures.push('engine: prompt/CTA inside TikTok chat inset (bottom>1400 stage): ' + bad.join('; '));
  }

  // Pass-14: every collected footer/status/moment element must clear
  // the chat inset + rail (engine layoutProbe footersClear, same rule
  // as promptsClear), counts must match the lists, and the prompt band
  // must be visible exactly when a cluster is lifted. Transient moment
  // lines settle via the layout observer/poll, so wait like prompts.
  const footerProbe = () => {
    const ui = window.TikLive && window.TikLive.featuresUI;
    if (!ui || typeof ui.layoutProbe !== 'function') return ['(no featuresUI.layoutProbe)'];
    const p = ui.layoutProbe();
    const bad = [];
    if (!p.footersClear) {
      bad.push('footersClear=false dropped=' + JSON.stringify(p.dropped) + ' ' +
        p.footers.filter((f) => f.bottom > 1402 || (f.bottom > p.railTop && f.right > p.railX - 10))
          .map((f) => f.el + '(' + f.kind + ') bottom=' + f.bottom + ' x=' + f.x + ' right=' + f.right)
          .join('; '));
    }
    if (!p.counts || p.counts.prompts !== p.prompts.length ||
        p.counts.status !== p.status.length ||
        p.counts.footers + p.counts.status !== p.footers.length) {
      bad.push('layoutProbe counts mismatch: ' + JSON.stringify(p.counts) +
        ' prompts=' + p.prompts.length + ' footers=' + p.footers.length);
    }
    const lifted = [...document.querySelectorAll('[data-tl-safe-lift]')]
      .filter((el) => Number(el.dataset.tlSafeLift) > 0);
    const bands = [...document.querySelectorAll('.tl-fu-band')]
      .filter((el) => el.style.display !== 'none' &&
        el.getBoundingClientRect().width > 40 && el.getBoundingClientRect().height > 20);
    if (lifted.length && !bands.length) bad.push('lifted cluster without prompt band');
    if (!lifted.length && bands.length) bad.push('prompt band visible with nothing lifted');
    if (!p.band || p.band.count !== bands.length || p.band.visible !== (bands.length > 0)) {
      bad.push('layoutProbe band mismatch: probe=' + JSON.stringify(p.band) +
        ' domBands=' + bands.length);
    }
    return bad;
  };
  try {
    await page.waitForFunction((probeSrc) => {
      const probe = eval('(' + probeSrc + ')');
      return probe().length === 0;
    }, footerProbe.toString(), { timeout: 4000 });
  } catch {
    const bad = await page.evaluate(footerProbe).catch(() => ['(evaluate failed)']);
    failures.push('engine: footer/status in TikTok chat/rail zone or band wrong: ' + bad.join('; '));
  }

  const inPage = await page.evaluate(async () => {
    const fails = [];
    const check = (cond, msg) => { if (!cond) fails.push('engine: ' + msg); };
    const TL = window.TikLive;
    const api = window.__tiklive;
    check(!!TL, 'window.TikLive missing');
    if (!TL) return fails;
    // API surface (worker A engine + worker B UI hooks).
    check(typeof TL.tally === 'function', 'TikLive.tally missing');
    check(!!TL.config && typeof TL.config.get === 'function' &&
      typeof TL.config.set === 'function' &&
      typeof TL.config.savePreset === 'function' &&
      typeof TL.config.applyPreset === 'function' &&
      typeof TL.config.listPresets === 'function' &&
      typeof TL.config.deletePreset === 'function', 'TikLive.config incomplete');
    check(!!TL.host && typeof TL.host.pause === 'function' &&
      typeof TL.host.resume === 'function' &&
      typeof TL.host.multiplier === 'function' &&
      typeof TL.host.trigger === 'function' &&
      typeof TL.host.isPaused === 'function', 'TikLive.host incomplete');
    check(!!TL.tts && typeof TL.tts.say === 'function' &&
      typeof TL.tts.setEnabled === 'function' &&
      typeof TL.tts.isEnabled === 'function', 'TikLive.tts incomplete');
    check(typeof TL.drawAvatar === 'function', 'TikLive.drawAvatar missing');
    check(typeof TL.createQueue === 'function', 'TikLive.createQueue missing');
    check(typeof TL.emit === 'function' && typeof TL.gateStats === 'function',
      'TikLive.emit/gateStats missing');
    check(!!api && typeof api.tally === 'function' && !!api.config && !!api.host,
      '__tiklive tally/config/host missing');
    if (fails.length) return fails;
    // TTS is opt-in: off by default, say() refuses while off.
    check(TL.tts.isEnabled() === false, 'tts not off by default');
    check(TL.tts.say('harness probe') === false, 'tts.say spoke while disabled');
    // drawAvatar callable on a scratch canvas; no photo -> initials fallback.
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = 64;
    check(TL.drawAvatar(scratch.getContext('2d'), { name: 'HarnessProbe' }, 32, 32, 20) === false,
      'drawAvatar without photo should draw initials fallback (return false)');

    const v = (name) => ({ name, photoUrl: '' });
    // Profanity: masked before handlers/log/feed; raw word nowhere visible.
    let stats = TL.gateStats();
    const profaneOk = TL.emit({ type: 'comment', viewer: v('HarnessProfane'), text: 'fuck this harnessprobe' });
    check(profaneOk === true, 'profanity comment rejected instead of masked');
    check(TL.gateStats().masked > stats.masked, 'gateStats.masked did not increase');
    const logged = (api.events || []).filter((e) => e.viewer && e.viewer.name === 'HarnessProfane');
    check(logged.length === 1 && !/fuck/i.test(logged[0].text),
      'event log contains raw profanity: ' + JSON.stringify(logged.map((e) => e.text)));
    check(!/fuck/i.test(JSON.stringify(api.state())),
      'game state contains raw profanity');
    check(!/fuck/i.test(document.body.innerText || ''),
      'page text/feed contains raw profanity');
    // Duplicate comment: same viewer + text inside the dedupe window drops.
    stats = TL.gateStats();
    check(TL.emit({ type: 'comment', viewer: v('HarnessDup'), text: 'harnessdupprobe' }) === true,
      'first duplicate-probe comment rejected');
    check(TL.emit({ type: 'comment', viewer: v('HarnessDup'), text: 'harnessdupprobe' }) === false,
      'duplicate comment not suppressed');
    check(TL.gateStats().duplicate === stats.duplicate + 1,
      'gateStats.duplicate did not increase by 1');
    // Emoji spam: long emoji-only wall drops.
    stats = TL.gateStats();
    check(TL.emit({ type: 'comment', viewer: v('HarnessEmoji'), text: '🔥🔥🔥🔥🔥🔥🔥🔥' }) === false,
      'emoji-spam comment not dropped');
    check(TL.gateStats().emojiSpam === stats.emojiSpam + 1,
      'gateStats.emojiSpam did not increase by 1');
    // Host pause holds events; resume replays them.
    stats = TL.gateStats();
    try {
      TL.host.pause();
      check(TL.host.isPaused() === true, 'host.pause did not pause');
      check(TL.emit({ type: 'comment', viewer: v('HarnessPause'), text: 'harnesspauseprobe' }) === false,
        'event not held while paused');
      check(TL.gateStats().held === stats.held + 1, 'gateStats.held did not increase by 1');
    } finally {
      TL.host.resume();
    }
    check(TL.host.isPaused() === false, 'host.resume did not resume');
    check((api.events || []).some((e) => e.text === 'harnesspauseprobe'),
      'held event not replayed on resume');
    // Gift v2: giftName/platform accepted, tally updates, MVP is the probe.
    const tallyBefore = TL.tally();
    const giftOk = TL.emit({
      type: 'gift', viewer: { name: 'HarnessMVP', photoUrl: '', platform: 'youtube' },
      coins: 99999, giftName: 'Lion', platform: 'youtube',
    });
    check(giftOk === true, 'gift with giftName/platform rejected');
    const tallyAfter = TL.tally();
    check(tallyAfter.totalCoins === tallyBefore.totalCoins + 99999,
      'tally totalCoins delta wrong: ' + tallyBefore.totalCoins + ' -> ' + tallyAfter.totalCoins);
    check(tallyAfter.totalGifts === tallyBefore.totalGifts + 1,
      'tally totalGifts delta wrong: ' + tallyBefore.totalGifts + ' -> ' + tallyAfter.totalGifts);
    check(!!tallyAfter.mvp && tallyAfter.mvp.name === 'HarnessMVP' &&
      tallyAfter.mvp.coins >= 99999,
      'tally mvp is not HarnessMVP: ' + JSON.stringify(tallyAfter.mvp));
    const giftEv = (api.events || []).filter((e) => e.type === 'gift' &&
      e.viewer && e.viewer.name === 'HarnessMVP').pop();
    check(!!giftEv && giftEv.giftName === 'Lion' && giftEv.platform === 'youtube' &&
      giftEv.tier === 'large',
      'gift event v2 fields wrong: ' + JSON.stringify(giftEv && {
        giftName: giftEv.giftName, platform: giftEv.platform, tier: giftEv.tier }));
    // Pass-16 army-live layer: PFP-head helper draws a body; the large
    // gift above enrols the viewer (numbered ceremony + collection bar
    // + queue walker + ambient strip), persisted per game.
    check(typeof TL.drawAvatarHead === 'function', 'TikLive.drawAvatarHead missing');
    {
      const c2 = document.createElement('canvas'); c2.width = c2.height = 200;
      const drewHead = TL.drawAvatarHead(c2.getContext('2d'),
        { name: 'HarnessHead' }, 100, 190, 170, { label: 'HarnessHead', walk: 1 });
      check(drewHead === false, 'drawAvatarHead without photo should return false');
      const px = c2.getContext('2d').getImageData(0, 0, 200, 200).data;
      let painted = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) painted++;
      check(painted > 2500, 'drawAvatarHead painted too little: ' + painted);
    }
    {
      const ui16 = TL.featuresUI;
      check(!!ui16 && typeof ui16.pass16Probe === 'function',
        'featuresUI.pass16Probe missing');
      const probe16 = ui16 && ui16.pass16Probe();
      check(!!probe16 && probe16.rolesTotal === 12 &&
        (probe16.suppressed || (probe16.no >= 1 && probe16.rolesSeen >= 1)),
        'pass16 enrolment wrong: ' + JSON.stringify(probe16));
      // Pass-17: themed ceremony/collection; 121 suppressed (own ID).
      if (probe16 && probe16.suppressed) {
        check(probe16.ceremonyVisible === false && probe16.collectVisible === false,
          'pass17 121 layer not suppressed: ' + JSON.stringify(probe16));
      } else {
        check(!!probe16 && probe16.ceremonyVisible === true,
          'pass16 ceremony card not visible after large gift');
        check(!!probe16 && probe16.stripFigures >= 5 && probe16.collectVisible,
          'pass16 strip/collection missing: ' + JSON.stringify(probe16));
        check(!!probe16 && !!probe16.theme && probe16.theme !== 'military' &&
          probe16.ceremonyText.includes(probe16.themeTitle),
          'pass17 ceremony not themed: ' + JSON.stringify(probe16));
        // Pass-18: bespoke per-game title/collect/stamp, no bucket reuse.
        // Pass-19: bespoke speech all games + ceremony queue probe.
        check(!!probe16 && probe16.speechBespoke === true &&
          typeof probe16.cerQueued === 'number',
          'pass19 speech/queue missing: ' + JSON.stringify(probe16));
        check(!!probe16 && probe16.bespoke === true &&
          !/CITY PASS|BATTLE HONOUR|ENLISTMENT/.test(probe16.themeTitle) &&
          probe16.collectText.includes(probe16.collectLabel.replace('★ ', '')),
          'pass18 bespoke ceremony missing: ' + JSON.stringify(probe16));
        const col = document.getElementById('tl-fu-collect');
        const stageEl = document.getElementById('stage');
        if (col && stageEl) {
          const sr = stageEl.getBoundingClientRect();
          const cr = col.getBoundingClientRect();
          const scale = sr.width / stageEl.offsetWidth || 1;
          const right = (cr.right - sr.left) / scale;
          check(right <= 915, 'pass17 collection bar past rail: right=' + Math.round(right));
        }
      }
      const saved16 = JSON.parse(localStorage.getItem('tl16:' + location.pathname) || 'null');
      check((probe16 && probe16.suppressed) ||
        (!!saved16 && saved16.no === probe16.no &&
        Array.isArray(saved16.roles) && saved16.roles.length === probe16.rolesSeen),
        'pass16 state not persisted: ' + JSON.stringify(saved16));
      const cer = document.getElementById('tl-fu-ceremony');
      if (!(probe16 && probe16.suppressed)) {
        check(!!cer && /No\. \d{3}/.test(cer.textContent) &&
          !/ENLISTMENT ORDER/.test(cer.textContent),
          'pass17 ceremony text wrong: ' + (cer && cer.textContent));
      }
    }
    // Pass-12 round-length knob: default 0 = game default, host override
    // round-trips through config + tiklive:config event + helper.
    check(typeof TL.roundSeconds === 'function', 'TikLive.roundSeconds helper missing');
    check(!!document.getElementById('tl-fu-roundsecs'), 'host panel round-secs field missing');
    try {
      TL.config.set('roundSeconds', 0);
      check(TL.config.get('roundSeconds') === 0, 'roundSeconds default not 0');
      check(TL.roundSeconds(180) === 180, 'roundSeconds(180) should return game default when 0');
      let evKey = null;
      const onCfg = (e) => { evKey = e.detail && e.detail.key; };
      document.addEventListener('tiklive:config', onCfg);
      TL.config.set('roundSeconds', 90);
      document.removeEventListener('tiklive:config', onCfg);
      check(TL.config.get('roundSeconds') === 90, 'roundSeconds not stored: ' + TL.config.get('roundSeconds'));
      check(TL.roundSeconds(180) === 90, 'roundSeconds(180) should return host override 90');
      check(!!evKey && String(evKey).includes('roundSeconds'),
        'tiklive:config event not fired for roundSeconds, key=' + evKey);
    } finally {
      TL.config.set('roundSeconds', 0);
    }
    check(TL.roundSeconds(180) === 180, 'roundSeconds not restored to game default');
    // Pass-14 goal-target knob: default 0 = game default, host override
    // round-trips through config + helper + preset snapshot.
    check(typeof TL.goalTarget === 'function', 'TikLive.goalTarget helper missing');
    check(!!document.getElementById('tl-fu-goaltarget'), 'host panel goal-target field missing');
    try {
      TL.config.set('goalTarget', 0);
      check(TL.config.get('goalTarget') === 0, 'goalTarget default not 0');
      check(TL.goalTarget(100) === 100, 'goalTarget(100) should return game default when 0');
      let evKey = null;
      const onCfg = (e) => { evKey = e.detail && e.detail.key; };
      document.addEventListener('tiklive:config', onCfg);
      TL.config.set('goalTarget', 250);
      document.removeEventListener('tiklive:config', onCfg);
      check(TL.config.get('goalTarget') === 250, 'goalTarget not stored: ' + TL.config.get('goalTarget'));
      check(TL.goalTarget(100) === 250, 'goalTarget(100) should return host override 250');
      check(!!evKey && String(evKey).includes('goalTarget'),
        'tiklive:config event not fired for goalTarget, key=' + evKey);
      TL.config.savePreset('harness-goal');
      TL.config.set('goalTarget', 0);
      check(TL.goalTarget(100) === 100, 'goalTarget not cleared before preset load');
      check(TL.config.applyPreset('harness-goal') === true, 'applyPreset(harness-goal) returned false');
      check(TL.config.get('goalTarget') === 250 && TL.goalTarget(100) === 250,
        'preset goalTarget not restored: ' + TL.config.get('goalTarget'));
    } finally {
      TL.config.deletePreset('harness-goal');
      TL.config.set('goalTarget', 0);
    }
    check(TL.goalTarget(100) === 100, 'goalTarget not restored to game default');
    // Pass-14 synthetic moment line: a *-moment element overlapping the
    // prompt (or sitting in the chat zone when the prompt is top-anchored)
    // must cluster-lift with the prompt and end up separated from it,
    // with the prompt band behind the lifted cluster. Removed after.
    try {
      const stage = document.getElementById('stage');
      const sr = stage.getBoundingClientRect();
      const scale = sr.width / stage.offsetWidth || 1;
      const toStage = (el) => {
        const r = el.getBoundingClientRect();
        return { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale,
          right: (r.right - sr.left) / scale, bottom: (r.bottom - sr.top) / scale };
      };
      const promptEl = [...stage.querySelectorAll(
        '[class*="-prompt"],[class*="-cta"],[id$="-cta"],[id$="-prompt"],#prompt')]
        .filter((el) => !el.closest('#tl-fu-root') && (el.textContent || '').trim())
        .map((el) => ({ el, r: toStage(el) }))
        .filter(({ r }) => r.bottom - r.y >= 18 && r.bottom - r.y <= 640 && r.right - r.x >= 80)
        .sort((a, b) => b.r.bottom - a.r.bottom)[0];
      const synth = document.createElement('div');
      // id avoids [id$="-moment"] ceremony-yield CSS in some games
      // (opacity:0 while a ceremony is up would hide the probe itself);
      // the class still matches the engine's *-moment collection.
      synth.id = 'harnessMomentProbe';
      synth.className = 'harness-moment';
      synth.textContent = 'harness moment probe';
      // Ceremony-yield CSS can hide the prompt (opacity:0, 086/089/094):
      // engine correctly does not collect a status line touching an
      // invisible prompt, so fall back to the chat-zone placement.
      const promptVisible = promptEl &&
        parseFloat(getComputedStyle(promptEl.el).opacity) >= 0.05 &&
        getComputedStyle(promptEl.el).visibility !== 'hidden';
      const nearPrompt = promptVisible && promptEl.r.bottom > 1150;
      // Place against the prompt's NATURAL position (lifted rect + its
      // lift): real moment lines overlap the CTA in natural layout, and
      // layout arbitration re-measures natural rects after restoring lifts.
      const promptLift = nearPrompt ? Number(promptEl.el.dataset.tlSafeLift) || 0 : 0;
      const top = nearPrompt ? Math.max(1000, promptEl.r.y + promptLift - 30) : 1500;
      synth.style.cssText = 'position:absolute;left:40px;top:' + top + 'px;width:700px;' +
        'height:60px;z-index:6;font-size:30px;color:#fff;background:rgba(0,0,0,.6)';
      // scene-like wrapper: a bare stage child would collect as footer
      // kind; status/moment bars in the wild sit inside scene containers
      const wrap = document.createElement('div');
      wrap.id = 'harness-scene-wrap';
      wrap.style.cssText = 'position:absolute;inset:0;pointer-events:none';
      wrap.appendChild(synth);
      stage.appendChild(wrap);
      try {
        if (TL.featuresUI && typeof TL.featuresUI.layout === 'function') TL.featuresUI.layout();
        const sr2 = toStage(synth);
        check(Number(synth.dataset.tlSafeLift) > 0,
          'synthetic *-moment not cluster-lifted (lift=' + synth.dataset.tlSafeLift + ')');
        check(sr2.bottom <= 1402,
          'synthetic *-moment bottom in chat zone: ' + Math.round(sr2.bottom));
        if (nearPrompt) {
          const pr = toStage(promptEl.el);
          const separated = sr2.bottom <= pr.y + 2 || sr2.y >= pr.bottom - 2;
          check(separated, 'synthetic *-moment still overlaps prompt: moment y=' +
            Math.round(sr2.y) + '..' + Math.round(sr2.bottom) +
            ' prompt y=' + Math.round(pr.y) + '..' + Math.round(pr.bottom));
        }
        const probe = TL.featuresUI.layoutProbe();
        check(probe.band.visible && probe.band.count >= 1,
          'prompt band not visible behind lifted synthetic cluster');
        check(probe.status.some((f) => f.el.includes('harness-moment')),
          'layoutProbe status missing synthetic moment: ' + JSON.stringify(probe.status));
      } finally {
        wrap.remove();
        if (TL.featuresUI && typeof TL.featuresUI.layout === 'function') TL.featuresUI.layout();
      }
    } catch (e) {
      check(false, 'synthetic moment probe threw: ' + e.message);
    }
    // Pass-12 like-cooldown gate: default off (repeat likes pass), inside
    // the window a second like from the same viewer drops, another viewer
    // passes, and after the window the same viewer passes again.
    try {
      TL.config.set({ cooldowns: { likeMs: 0 } });
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeOff'), count: 1 }) === true,
        'like rejected with cooldown off (first)');
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeOff'), count: 1 }) === true,
        'like rejected with cooldown off (second)');
      TL.config.set({ cooldowns: { likeMs: 60000 } });
      check(TL.config.get('cooldowns.likeMs') === 60000,
        'cooldowns.likeMs not stored: ' + TL.config.get('cooldowns.likeMs'));
      stats = TL.gateStats();
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeGate'), count: 1 }) === true,
        'first like inside gate rejected');
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeGate'), count: 1 }) === false,
        'second like inside cooldown window not suppressed');
      check(TL.gateStats().likeCooldown === stats.likeCooldown + 1,
        'gateStats.likeCooldown did not increase by 1');
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeOther'), count: 1 }) === true,
        'like from another viewer suppressed by per-viewer gate');
      TL.config.set({ cooldowns: { likeMs: 40 } });
      await new Promise((r) => setTimeout(r, 160));
      check(TL.emit({ type: 'like', viewer: v('HarnessLikeGate'), count: 1 }) === true,
        'like after cooldown window still suppressed');
    } finally {
      TL.config.set({ cooldowns: { likeMs: 0 } });
    }
    // Preset save/load round-trip, then restore defaults.
    try {
      TL.config.set('keyword', 'HARNESSKW');
      TL.config.set('multiplier', 2);
      TL.config.savePreset('harness-preset');
      check(TL.config.listPresets().includes('harness-preset'),
        'saved preset not listed');
      TL.config.set('keyword', 'CHANGED');
      TL.config.set('multiplier', 1);
      check(TL.config.applyPreset('harness-preset') === true,
        'applyPreset returned false');
      check(TL.config.get('keyword') === 'HARNESSKW',
        'preset keyword not restored: ' + TL.config.get('keyword'));
      check(TL.config.get('multiplier') === 2 && TL.host.multiplier() === 2,
        'preset multiplier not restored: ' + TL.config.get('multiplier'));
    } finally {
      TL.config.deletePreset('harness-preset');
      TL.config.reset();
    }
    check(!TL.config.listPresets().includes('harness-preset'),
      'preset not deleted');
    check(TL.config.get('multiplier') === 1 && TL.config.get('keyword') === '',
      'config not reset to defaults after preset probe');
    // Priority queue: first push runs at once (busy), then low queued
    // before high must still drain after high.
    const order = [];
    const q = TL.createQueue({ minGapMs: 30 });
    q.push(() => order.push('blocker'));
    q.push(() => order.push('low'), 'low');
    q.push(() => order.push('high'), 'large');
    // Poll for drain (busy game loops can starve timers well past minGap).
    const deadline = Date.now() + 4000;
    while (order.length < 3 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
    }
    check(order.join(',') === 'blocker,high,low',
      'priority queue order wrong: ' + order.join(','));
    // Photo registry: a viewer seen with a photoUrl resolves by bare name,
    // so name-only entity tags wired to drawAvatar show the real PFP.
    check(typeof TL.viewerPhoto === 'function', 'TikLive.viewerPhoto missing');
    const png1px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
    TL.emit({ type: 'comment', viewer: { name: 'HarnessPhoto', photoUrl: png1px }, text: 'harnessphotoprobe' });
    check(TL.viewerPhoto('HarnessPhoto') === png1px,
      'viewerPhoto registry did not remember emitted photoUrl');
    let drewPhoto = false;
    const photoDeadline = Date.now() + 3000;
    while (!drewPhoto && Date.now() < photoDeadline) {
      drewPhoto = TL.drawAvatar(scratch.getContext('2d'), { name: 'HarnessPhoto' }, 32, 32, 20);
      if (!drewPhoto) await new Promise((r) => setTimeout(r, 50));
    }
    check(drewPhoto === true, 'drawAvatar by bare name did not draw registered photo');
    if (TL.featuresUI && typeof TL.featuresUI.refresh === 'function') TL.featuresUI.refresh();
    return fails;
  });
  failures.push(...inPage);

  // MVP strip appears with the probe gifter (features-ui polls at 1s).
  try {
    await page.waitForFunction(() => {
      const el = document.getElementById('tl-fu-mvp');
      if (!el || el.hidden) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 40 && r.height > 10 && cs.display !== 'none' &&
        cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05 &&
        el.textContent.includes('HarnessMVP');
    }, null, { timeout: 4000 });
  } catch {
    const mvpText = await page.evaluate(() => {
      const el = document.getElementById('tl-fu-mvp');
      return el ? 'hidden=' + el.hidden + ' text=' + JSON.stringify(el.textContent) : '(no #tl-fu-mvp element)';
    }).catch(() => '(evaluate failed)');
    failures.push('engine: MVP strip not visible with HarnessMVP after gift, ' + mvpText);
  }
  // Pass-12: legend/MVP stack must not sit over a header-stat element.
  // Independent probe: stat/hud/score/timer/meter/bar elements in the
  // header region intersecting the actual legend or MVP rect.
  const statProbe = () => {
    const stage = document.getElementById('stage');
    if (!stage) return ['(no #stage)'];
    const sr = stage.getBoundingClientRect();
    const scale = sr.width / stage.offsetWidth || 1;
    const root = document.getElementById('tl-fu-root');
    const toStage = (el) => {
      const r = el.getBoundingClientRect();
      return { x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale,
        w: r.width / scale, h: r.height / scale,
        right: (r.right - sr.left) / scale, bottom: (r.bottom - sr.top) / scale };
    };
    const stack = ['tl-fu-legend', 'tl-fu-mvp']
      .map((id) => document.getElementById(id))
      .filter((el) => el && !el.hidden)
      .map(toStage);
    if (!stack.length) return ['(no legend/MVP stack)'];
    const els = [...stage.querySelectorAll(
      '[class*="-stat"],[id*="-stat"],[class*="stat-"],[class*="-hud"],[id*="-hud"],' +
      '[class*="-score"],[id*="-score"],[class*="-timer"],[id*="-timer"],' +
      '[class*="-count"],[id*="-count"],[class*="-meter"],[id*="-meter"],' +
      '[class*="-bar"],[id*="-bar"],header [class*="-chip"],header [class*="-pill"]')]
      .filter((el) => !(root && root.contains(el)));
    const hits = [];
    for (const el of els) {
      if (els.some((o) => o !== el && el.contains(o))) continue; // innermost only
      const r = toStage(el);
      if (r.w < 56 || r.h < 8 || r.h > 340 || r.y > 760) continue;
      if (r.h < 24 && r.w < 200) continue;
      if (!stack.some((k) => r.x < k.right && r.right > k.x && r.y < k.bottom && r.bottom > k.y)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' ||
          parseFloat(cs.opacity) < 0.05 || el.classList.contains('tl-card-yielded')) continue;
      hits.push((el.id ? '#' + el.id : '') + '.' + String(el.className).trim().split(/\s+/).join('.') +
        ' y=' + Math.round(r.y) + '..' + Math.round(r.bottom) +
        ' stackY=' + Math.round(stack[0].y) + '..' + Math.round(stack[stack.length - 1].bottom));
    }
    return hits;
  };
  try {
    await page.waitForFunction((probeSrc) => {
      const probe = eval('(' + probeSrc + ')');
      return probe().length === 0;
    }, statProbe.toString(), { timeout: 4000 });
  } catch {
    const hits = await page.evaluate(statProbe).catch(() => ['(evaluate failed)']);
    failures.push('engine: legend/MVP overlaps header stat: ' + hits.join('; '));
  }
  return failures;
}

async function testGame(browser, base, slug) {
  const dir = path.join(GAMES_DIR, slug);
  const result = { slug, pass: false, errors: [], detail: '' };
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    result.errors.push('missing index.html');
    return result;
  }
  const seqPath = path.join(SEQ_DIR, slug + '.json');
  let sequence = genericSequence();
  let seqSource = 'generic';
  if (fs.existsSync(seqPath)) {
    try { sequence = JSON.parse(fs.readFileSync(seqPath, 'utf8')); seqSource = 'per-game'; }
    catch (e) { result.errors.push('bad sequence json: ' + e.message); return result; }
  }

  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon')) consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push('pageerror: ' + err.message));

  try {
    await page.goto(base + '/games/' + slug + '/', { waitUntil: 'load', timeout: 15000 });
    await sleep(1200);
    const boot = await page.evaluate(() => ({
      hasApi: !!window.__tiklive,
      gameId: window.__tiklive ? window.__tiklive.gameId : null,
      state: window.__tiklive ? window.__tiklive.state() : null,
    }));
    if (!boot.hasApi) { result.errors.push('window.__tiklive missing — engine not loaded or game not registered'); return result; }
    if (!boot.gameId) { result.errors.push('game did not register an id (TikLive.registerGame not called)'); return result; }
    const before = JSON.stringify(boot.state);

    await page.evaluate((seq) => window.__tiklive.runSequence(seq, 300), sequence);
    const totalDelay = sequence.reduce((s, it) => s + (it.delayMs != null ? it.delayMs : 300), 0);
    await sleep(totalDelay + 2500); // let like-buckets flush and animations settle

    const afterState = await page.evaluate(() => window.__tiklive.state());
    const after = JSON.stringify(afterState);
    if (before === after) result.errors.push('state did not change after event sequence (seq: ' + seqSource + ')');

    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SHOT_DIR, slug + '.png') });

    result.errors.push(...await engineChecks(page));

    if (consoleErrors.length) result.errors.push(...consoleErrors.map((e) => 'console: ' + e));
    result.detail = 'seq=' + seqSource + ' events=' + sequence.length + ' engine=checked';
    result.pass = result.errors.length === 0;
  } catch (e) {
    result.errors.push('harness exception: ' + e.message);
  } finally {
    await page.close();
  }
  return result;
}

async function main() {
  const wanted = process.argv.slice(2);
  let slugs = wanted.length ? wanted : fs.readdirSync(GAMES_DIR).filter((d) => fs.statSync(path.join(GAMES_DIR, d)).isDirectory()).sort();
  if (!slugs.length) { console.log('No games found under games/.'); process.exit(1); }
  const { server, port } = await serve();
  const base = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({ headless: true });
  let pass = 0, fail = 0;
  for (const slug of slugs) {
    const r = await testGame(browser, base, slug);
    if (r.pass) { pass++; console.log('PASS ' + slug + ' (' + r.detail + ')'); }
    else {
      fail++;
      console.log('FAIL ' + slug + ' (' + r.detail + ')');
      r.errors.forEach((e) => console.log('     - ' + e));
    }
  }
  await browser.close();
  server.close();
  console.log('---');
  console.log('TOTAL ' + (pass + fail) + '  PASS ' + pass + '  FAIL ' + fail);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
