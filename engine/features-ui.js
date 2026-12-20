/* LiveMini.games Features UI v23 — host workflow, accurate settings,
   practice collection isolation and safer HUD updates. Preserves original
   game-specific themes, CSS hooks, layout arbitration and bridge probes. */
/* Pass-11 features UI (Worker B): action legend, MVP strip, safe-zone
   guide, host panel. Pass-12 adds layout arbitration: bottom prompt/CTA
   lifted clear of the TikTok chat inset, legend/MVP stack shifted below
   header stats + transient titles, host round-length field.
   Pass-13: lifted prompts/footers also constrained clear of the TikTok
   action rail (right edge <= railX-12 via max-width + shift), and
   footer bars in the chat zone lift with the prompt cluster where the
   combined stack stays <=600 stage px tall.
   Pass-14: status/moment/stat/footer-ish elements anywhere in the stage
   (incl. inside scene containers) join the lift; intra-cluster overlaps
   resolve upward; each lifted cluster gets a designed backdrop band
   behind it (stage child, z4 — below prompt z80 / status z6-8, above
   scene art; NOT inside #tl-fu-root, whose z9990 would cover prompts)
   plus --tl-prompt-band-top on the stage; host goal-target field.
   Loaded by tiklive.js boot; styles in features-ui.css.
   Consumes Worker A's engine APIs, all defensively (typeof + poll, so
   this file also works standalone / before those APIs land):
     TikLive.tally()                       -> top gifters (array or map)
     TikLive.config {get,set,presets{save,load,list,delete}}
     TikLive.host   {pause,resume,multiplier,trigger}
     TikLive.gameSettings()                -> the game's SETTINGS
     TikLive.tts.setEnabled(bool)
   Fallbacks: __tiklive.settings for legend labels, TikLive.emit /
   __tiklive.inject for manual triggers, setTierThresholds for tiers.
   Everything renders inside #stage (1080x1920 stage px, engine-scaled),
   pointer-events:none except the host panel. Class names avoid pass4
   hide selectors and card/float arbitration selectors (see CSS header). */
(function (global) {
  'use strict';
  if (global.__tlFeaturesUI) return;
  global.__tlFeaturesUI = true;

  var params = new URLSearchParams(global.location.search);
  // The gallery opens its demos in a clean iframe. Do not mix that
  // collection with a standalone stream or an explicit studio room.
  var practice = params.get('practice') === '1' || params.get('sim') === '1' ||
    (params.get('clean') === '1' && global.parent !== global && !params.has('studioRoom'));
  var pendingHost = null, pendingSafe = null, hostReturnFocus = null;
  var TIERS = ['small', 'medium', 'large'];
  var TIER_ICON = { small: '🌹', medium: '🎁', large: '🦁' };
  var TIER_WORD = { small: 'Small', medium: 'Medium', large: 'Large' };

  var root, legendEl, mvpEl, safeEl, hostEl, statusEl;
  var legendSig = '', mvpSig = '', presetSig = '';
  var obstacleIds = {}, obstacleTried = {};
  var pausedLocal = false, multLocal = 1, ttsLocal = null;
  var fields = {};

  // ------------------------------------------------------------ helpers
  function TL() { return global.TikLive || null; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function num(v) {
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    if (typeof v === 'string' && !v.trim()) return null;
    var n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function whole(v, lo, hi) {
    var n = num(v);
    return n !== null && Number.isSafeInteger(n) && n >= lo && n <= hi ? n : null;
  }
  function optionalWhole(v, hi) {
    return String(v == null ? '' : v).trim() === '' ? 0 : whole(v, 0, hi);
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function esc(s) {
    var tl = TL();
    if (tl && typeof tl.escapeHtml === 'function') return tl.escapeHtml(s);
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function fmt(n) {
    var tl = TL();
    if (tl && typeof tl.fmtNum === 'function') return tl.fmtNum(n);
    return (Number(n) || 0).toLocaleString('en-US');
  }
  function trunc(s, n) {
    s = String(s == null ? '' : s).trim();
    return s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
  }
  function mk(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }
  function safeVar(name, fallback) {
    try {
      var v = parseFloat(getComputedStyle(document.documentElement)
        .getPropertyValue(name));
      return isFinite(v) && v > 0 ? v : fallback;
    } catch (e) { return fallback; }
  }

  // ------------------------------------------------------------ config
  function cfg() {
    var tl = TL();
    return tl && isObj(tl.config) ? tl.config : null;
  }
  function cfgAll() {
    var c = cfg(); if (!c) return null;
    try {
      if (typeof c.get === 'function') {
        var all = c.get();
        if (isObj(all)) return all;
      }
    } catch (e) { /* get(key) form only */ }
    if (isObj(c.values)) return c.values;
    if (isObj(c.current)) return c.current;
    if (isObj(c.state)) return c.state;
    return null;
  }
  function cfgGet(key) {
    var all = cfgAll();
    if (all && all[key] !== undefined) return all[key];
    var c = cfg();
    if (c && typeof c.get === 'function') {
      try { return c.get(key); } catch (e) { return undefined; }
    }
    return undefined;
  }
  function cfgSet(key, value) {
    var c = cfg();
    if (!c || typeof c.set !== 'function') return false;
    try {
      if (c.set(key, value) !== false) return true;
    } catch (e) { /* try object form below */ }
    try {
      var o = {}; o[key] = value;
      return c.set(o) !== false;
    } catch (e) { return false; }
  }
  function cfgSetMany(obj) {
    var c = cfg();
    if (c && typeof c.set === 'function') {
      try { if (c.set(obj) !== false) return true; } catch (e) { /* per-key */ }
    }
    // Partial application is not a successful multi-setting update.
    var keys = Object.keys(obj);
    var results = keys.map(function (k) { return cfgSet(k, obj[k]); });
    return results.length > 0 && results.every(Boolean);
  }
  function presetsApi() {
    var c = cfg(); if (!c) return null;
    if (isObj(c.presets)) return c.presets;
    return null;
  }
  function presetList() {
    var p = presetsApi(), c = cfg(), raw = null;
    try {
      if (p && typeof p.list === 'function') raw = p.list();
      else if (c && typeof c.listPresets === 'function') raw = c.listPresets();
      else if (p && Array.isArray(p)) raw = p;
    } catch (e) { raw = null; }
    if (isObj(raw)) raw = Object.keys(raw);
    if (!Array.isArray(raw)) return [];
    return raw.map(function (r) {
      return typeof r === 'string' ? r : String((r && (r.name || r.id)) || '');
    }).filter(Boolean).filter(function (name, i, all) { return all.indexOf(name) === i; });
  }
  function presetCall(verb, name) {
    var p = presetsApi(), c = cfg();
    var fns = [];
    if (p) {
      if (typeof p[verb] === 'function') fns.push(p[verb].bind(p));
      if (verb === 'delete') {
        ['remove', 'del', 'destroy'].forEach(function (v) {
          if (typeof p[v] === 'function') fns.push(p[v].bind(p));
        });
      }
      if (verb === 'load' && typeof p.apply === 'function') fns.push(p.apply.bind(p));
    }
    if (c) {
      var names = { save: ['savePreset'], load: ['applyPreset', 'loadPreset'],
        delete: ['deletePreset', 'removePreset'] }[verb] || [];
      names.forEach(function (n) {
        if (typeof c[n] === 'function') fns.push(c[n].bind(c));
      });
    }
    if (!fns.length) return false;
    try { return fns[0](name) !== false; } catch (e) { return false; }
  }

  // ------------------------------------------------------------ settings
  function gameSettings() {
    var tl = TL(), s = null;
    try {
      if (tl && typeof tl.gameSettings === 'function') s = tl.gameSettings();
    } catch (e) { s = null; }
    if (!isObj(s) && global.__tiklive && isObj(global.__tiklive.settings)) {
      s = global.__tiklive.settings;
    }
    if (isObj(s) && isObj(s.settings)) s = s.settings;
    if (isObj(s) && isObj(s.SETTINGS)) s = s.SETTINGS;
    return isObj(s) ? s : {};
  }
  function labelOf(v) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (isObj(v)) {
      var keys = ['label', 'name', 'title', 'text', 'action'];
      for (var i = 0; i < keys.length; i++) {
        if (typeof v[keys[i]] === 'string' && v[keys[i]].trim()) {
          return v[keys[i]].trim();
        }
      }
    }
    return null;
  }
  function tierLabels(s) {
    var out = {}, i, t;
    // 1) explicit legend declaration
    if (isObj(s.legend)) {
      TIERS.forEach(function (tier) {
        var l = labelOf(s.legend[tier]);
        if (l) out[tier] = l;
      });
      if (Object.keys(out).length) return out;
    }
    // 2) nested {small,medium,large} label objects (001 giftAttacks …)
    var named = ['giftAttacks', 'giftActions', 'giftTiers', 'gifts',
      'tiers', 'actions', 'effects', 'rewards', 'giftEffects'];
    var bags = named.filter(function (k) { return isObj(s[k]); })
      .map(function (k) { return s[k]; });
    Object.keys(s).forEach(function (k) {
      var v = s[k];
      if (isObj(v) && v.small !== undefined && v.medium !== undefined &&
          v.large !== undefined && bags.indexOf(v) === -1) bags.push(v);
    });
    for (i = 0; i < bags.length; i++) {
      var got = {};
      TIERS.forEach(function (tier) {
        var l = labelOf(bags[i][tier]);
        if (l) got[tier] = l;
      });
      if (Object.keys(got).length >= 2) return got;
    }
    // 3) flat label keys
    TIERS.forEach(function (tier) {
      var cap = tier.charAt(0).toUpperCase() + tier.slice(1);
      var keys = [tier + 'GiftLabel', 'gift' + cap + 'Label', tier + 'Label'];
      for (var j = 0; j < keys.length; j++) {
        if (typeof s[keys[j]] === 'string' && s[keys[j]].trim()) {
          out[tier] = s[keys[j]].trim(); break;
        }
      }
    });
    if (Object.keys(out).length) return out;
    // 4) flat numeric gift amounts, same suffix all tiers (045 chests)
    var suffixes = {};
    Object.keys(s).forEach(function (k) {
      var m = /^(small|medium|large)Gift([A-Z]\w*)$/.exec(k);
      if (!m || num(s[k]) === null) return;
      if (/Ms|Cooldown|Threshold|Chance|Pct|Percent|Multiplier|Duration/.test(m[2])) return;
      (suffixes[m[2]] = suffixes[m[2]] || {})[m[1]] = s[k];
    });
    var names = Object.keys(suffixes);
    for (i = 0; i < names.length; i++) {
      var bag = suffixes[names[i]];
      if (TIERS.every(function (tier) { return bag[tier] !== undefined; })) {
        TIERS.forEach(function (tier) { out[tier] = '+' + fmt(bag[tier]); });
        return out;
      }
    }
    return out;
  }
  function likesText(s) {
    if (isObj(s.legend)) {
      var l = labelOf(s.legend.likes) ||
        (num(s.legend.likes) ? fmt(s.legend.likes) + ' likes' : null);
      if (l) return l;
    }
    var keys = Object.keys(s).filter(function (k) {
      return /^likesPer[A-Z]/.test(k) && num(s[k]) > 0;
    });
    if (keys.length) return fmt(s[keys[0]]) + ' likes';
    if (num(s.likeThreshold) > 0) return fmt(s.likeThreshold) + ' likes';
    return 'Likes';
  }
  function keywordOf(s) {
    var cand = [cfgGet('keyword'), cfgGet('joinKeyword')];
    if (isObj(s.legend)) cand.push(s.legend.keyword, s.legend.comment);
    cand.push(s.keyword, s.joinKeyword, s.commentKeyword);
    ['joinKeywords', 'keywords'].forEach(function (k) {
      if (Array.isArray(s[k]) && s[k].length) cand.push(s[k][0]);
    });
    for (var i = 0; i < cand.length; i++) {
      if (typeof cand[i] === 'string') {
        var kw = cand[i].trim();
        if (kw && kw.length <= 24 && kw.split(/\s+/).length <= 2) {
          return kw.split(/\s+/).length === 1 ? kw.toUpperCase() : kw;
        }
      }
    }
    return null;
  }
  function remapOf() {
    var r = cfgGet('giftRemap') || cfgGet('giftNames') || cfgGet('giftNameTiers');
    var out = {};
    if (isObj(r)) {
      TIERS.forEach(function (t) {
        if (typeof r[t] === 'string' && r[t].trim()) out[t] = r[t].trim();
      });
      if (!Object.keys(out).length) { // inverse {Rose:'small'}
        Object.keys(r).forEach(function (name) {
          if (TIERS.indexOf(r[name]) !== -1) out[r[name]] = name;
        });
      }
    }
    return out;
  }
  function thresholdsOf() {
    var t = cfgGet('tierThresholds') || cfgGet('tiers') || {};
    var small = num(isObj(t) ? (t.smallMax != null ? t.smallMax : t.small) : null);
    var medium = num(isObj(t) ? (t.mediumMax != null ? t.mediumMax : t.medium) : null);
    if (small === null) small = num(cfgGet('smallMax'));
    if (medium === null) medium = num(cfgGet('mediumMax'));
    small = whole(small, 1, Number.MAX_SAFE_INTEGER - 1) || 99;
    medium = whole(medium, 2, Number.MAX_SAFE_INTEGER) || 499;
    return { smallMax: small, mediumMax: Math.max(small, medium) };
  }

  // ------------------------------------------------------------ legend
  function promptText() {
    var stage = document.getElementById('stage') || document;
    var els = stage.querySelectorAll(
      '[class*="-prompt"],[class*="-cta"],[class*="-join"],[id$="-cta"],#prompt');
    var txt = '';
    els.forEach(function (el) {
      if (root && root.contains(el)) return;
      var r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 18) txt += ' ' + (el.textContent || '');
    });
    return txt.toLowerCase();
  }
  function legendSegments() {
    var s = gameSettings();
    var labels = tierLabels(s);
    var remap = remapOf();
    var prompt = promptText();
    var segs = TIERS.map(function (tier) {
      var label = labels[tier] || remap[tier] || TIER_WORD[tier];
      // never echo the game's own prompt wording back at the viewer
      if (label.length >= 4 && prompt.indexOf(label.toLowerCase()) !== -1) {
        label = TIER_WORD[tier];
      }
      return { icon: TIER_ICON[tier], text: trunc(label, 16) };
    });
    segs.push({ icon: '❤️', text: trunc(likesText(s), 16) });
    var kw = keywordOf(s);
    if (kw) segs.push({ icon: '💬', text: trunc(kw, 18), kw: true });
    return segs;
  }
  function shrinkToFit(el, base, min) {
    var size = base;
    el.style.fontSize = size + 'px';
    while (size > min && el.scrollWidth > el.clientWidth + 2) {
      size -= 1;
      el.style.fontSize = size + 'px';
    }
  }
  function renderLegend() {
    var segs = legendSegments();
    var sig = JSON.stringify(segs);
    if (sig === legendSig) return;
    legendSig = sig;
    legendEl.innerHTML = '';
    segs.forEach(function (seg, i) {
      if (i) legendEl.appendChild(mk('span', 'tl-fu-dot', '·'));
      var span = mk('span', 'tl-fu-seg');
      span.appendChild(mk('span', null, esc(seg.icon)));
      span.appendChild(mk('span', seg.kw ? 'tl-fu-kw' : null, esc(seg.text)));
      legendEl.appendChild(span);
    });
    shrinkToFit(legendEl, 29, 20);
  }

  // ------------------------------------------------------------ MVP strip
  function tallyRows() {
    var tl = TL(), raw = null;
    try {
      if (tl && typeof tl.tally === 'function') raw = tl.tally();
    } catch (e) { raw = null; }
    if (!raw) return [];
    var streakInfo = isObj(raw) && 'streak' in raw ? raw.streak : undefined;
    var list = null;
    if (Array.isArray(raw)) list = raw;
    else if (isObj(raw)) {
      var keys = ['top', 'rows', 'entries', 'list', 'mvp', 'leaders', 'gifters'];
      for (var i = 0; i < keys.length && !list; i++) {
        if (Array.isArray(raw[keys[i]])) list = raw[keys[i]];
      }
      if (!list && isObj(raw.byViewer)) raw = raw.byViewer;
      if (!list && isObj(raw)) {
        list = Object.keys(raw).filter(function (k) { return isObj(raw[k]); })
          .map(function (k) {
            var r = {}; Object.keys(raw[k]).forEach(function (f) { r[f] = raw[k][f]; });
            if (!r.name) r.name = k;
            return r;
          });
      }
    }
    if (!Array.isArray(list)) return [];
    return list.map(function (r) {
      if (!isObj(r)) return null;
      var v = isObj(r.viewer) ? r.viewer : {};
      var coins = num(r.coins != null ? r.coins :
        r.totalCoins != null ? r.totalCoins :
        r.giftCoins != null ? r.giftCoins :
        r.total != null ? r.total :
        r.value != null ? r.value : r.amount);
      var streak = num(r.streak != null ? r.streak :
        r.combo != null ? r.combo :
        r.giftStreak != null ? r.giftStreak : r.streakCount);
      return {
        name: String(r.name || v.name || r.handle || r.user || 'Viewer'),
        photoUrl: r.photoUrl || v.photoUrl || r.avatar || '',
        color: r.color || v.color || '',
        platform: r.platform || v.platform || '',
        coins: coins || 0,
        streak: streak || 0
      };
    }).map(function (r) {
      if (r && streakInfo !== undefined) {
        r.streak = streakInfo && r.name === streakInfo.name
          ? (num(streakInfo.count) || num(streakInfo.streak) || 0) : 0;
      }
      return r;
    }).filter(function (r) { return r && r.coins > 0; })
      .sort(function (a, b) { return b.coins - a.coins; })
      .slice(0, 3);
  }
  function renderMvp() {
    var rows = tallyRows();
    var sig = JSON.stringify(rows);
    if (sig === mvpSig) return;
    mvpSig = sig;
    if (!rows.length) { mvpEl.hidden = true; mvpEl.innerHTML = '';
      p22PlaceMood(); return; }
    var tl = TL();
    mvpEl.innerHTML = '';
    var heading = mk('span', 'tl-fu-mvp-h', practice ? '👑 TEST MVP' : '👑 MVP');
    heading.title = 'Game score, not verified revenue. May include test events and multipliers.';
    mvpEl.setAttribute('aria-label', practice
      ? 'Practice top game scores' : 'Top game scores, not verified gift revenue');
    mvpEl.appendChild(heading);
    rows.forEach(function (r) {
      var row = mk('span', 'tl-fu-mvp-row');
      if (tl && typeof tl.avatarHTML === 'function') {
        row.innerHTML = tl.avatarHTML(
          { name: r.name, photoUrl: r.photoUrl, color: r.color, platform: r.platform }, 40);
      }
      row.appendChild(mk('span', 'tl-fu-mvp-name', esc(trunc(r.name, 13))));
      row.appendChild(mk('span', 'tl-fu-mvp-coins', '🪙' + esc(fmt(r.coins))));
      if (r.streak > 1) {
        row.appendChild(mk('span', 'tl-fu-mvp-streak', '🔥×' + esc(fmt(r.streak))));
      }
      mvpEl.appendChild(row);
    });
    mvpEl.hidden = false;
    shrinkToFit(mvpEl, 28, 20);
    p22PlaceMood(); // MVP appeared: mood drops below it (pass-22)
  }

  // ------------------------------------------------------------ placement
  function rectToStage(el) {
    var r = el.getBoundingClientRect();
    var tl = TL();
    if (tl && tl.floats && typeof tl.floats.fromClientRect === 'function') {
      try { return tl.floats.fromClientRect(r); } catch (e) { /* manual */ }
    }
    var stage = document.getElementById('stage');
    if (!stage) return { x: r.left, y: r.top, w: r.width, h: r.height };
    var sr = stage.getBoundingClientRect();
    var scale = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
    if (!scale) scale = 1;
    return {
      x: (r.left - sr.left) / scale, y: (r.top - sr.top) / scale,
      w: r.width / scale, h: r.height / scale
    };
  }
  function headerBottom() {
    var stage = document.getElementById('stage');
    if (!stage) return safeVar('--tl-safe-top', 150);
    var best = 0;
    var els = stage.querySelectorAll(
      ':scope > header, :scope > [id$="-header"], :scope > [class*="-header"],' +
      ' :scope > [class*="-top"], :scope > [id$="-hud"], :scope > [class*="-hud"]');
    els.forEach(function (el) {
      if (root && root.contains(el)) return;
      var r = rectToStage(el);
      if (r.y < 200 && r.h >= 40 && r.h <= 720 && r.w > 300) {
        best = Math.max(best, r.y + r.h);
      }
    });
    return best;
  }
  function registerObstacle(key, el, visible) {
    var tl = TL();
    if (!tl || !tl.floats) return;
    var f = tl.floats;
    // Preferred: a dedicated obstacle API if Worker A exposes one.
    if (!obstacleTried[key]) {
      obstacleTried[key] = true;
      var fn = f.addObstacle || f.registerObstacle || f.obstacle;
      if (typeof fn === 'function') {
        try { fn.call(f, el); obstacleIds[key] = 'api'; return; }
        catch (e) { /* fall through to rect registry */ }
      }
    }
    if (obstacleIds[key] === 'api') return;
    try {
      if (!visible) {
        if (obstacleIds[key] && typeof f.release === 'function') {
          f.release(obstacleIds[key]);
        }
        obstacleIds[key] = null;
        return;
      }
      var r = rectToStage(el);
      if (r.w < 10 || r.h < 10) return;
      if (obstacleIds[key] && typeof f.update === 'function') {
        f.update(obstacleIds[key], r);
      } else if (typeof f.register === 'function') {
        obstacleIds[key] = f.register(r, { ttl: 1600, source: 'features-ui' });
      }
    } catch (e) { /* registry must never break the UI */ }
  }
  // ------------------------------------------------ pass-12 layout arbitration
  // Two jobs, both measured in stage px (1080x1920) from live rects:
  //  A) Bottom prompt/CTA/join elements whose bottom edge falls inside
  //     the TikTok chat zone (y>1400, x overlapping chat w760 or the
  //     action rail x>910) are lifted with the independent CSS
  //     `translate` property (composes with game transform centering,
  //     no flex/footer reflow) so the bottom edge sits at y<=1400.
  //     Stacked prompt+CTA clusters lift together by the cluster max,
  //     preserving their relative gap instead of collapsing onto one
  //     line. Natural rects are re-measured each run (our translate is
  //     restored first), so round/resize/text changes re-anchor.
  //     Pass-13: any lifted prompt/footer whose right edge enters the
  //     action rail (x>910, rail top y=1020) is max-width constrained
  //     to railX-36 and shifted left so right<=railX-12; footer bars
  //     (stage/bottom-container children in the chat zone, h<=320, no
  //     canvas/feed/overlay) join the same cluster lift, dropped if
  //     the cluster stack would exceed 600px (layout-break guard).
  //  B) Legend/MVP stack: starts below the header (pass-11), then if a
  //     header stat element or a transient title/banner/ceremony title
  //     intersects the stack rect, the whole stack shifts below it
  //     (iterated, capped) — legend + MVP stay visible, never yielded.
  var PROMPT_SEL = '[class*="-prompt"],[class*="-cta"],[class*="-join"],' +
    '[id$="-cta"],[id$="-prompt"],[id$="-join"],#prompt';
  var STAT_SEL = '[class*="-stat"],[id*="-stat"],[class*="stat-"],' +
    '[class*="-hud"],[id*="-hud"],[class*="-score"],[id*="-score"],' +
    '[class*="-timer"],[id*="-timer"],[class*="-count"],[id*="-count"],' +
    '[class*="-meter"],[id*="-meter"],[class*="-bar"],[id*="-bar"],' +
    'header [class*="-chip"],header [class*="-pill"]';
  var TITLE_SEL = '[class*="-title"],[id*="-title"],[class*="-banner"],' +
    '[id*="-banner"],#banner,[class*="-ceremony"],[id*="-ceremony"],' +
    '[class*="-crisis"],[class*="-announce"],[class*="-callout"],' +
    '[id*="-callout"],.p2-pill,.p2-toast,.p2-tension,[class*="-tension"],' +
    '[class*="-showcase"],[class*="-verdict"],[id$="-vote"],[class$="-vote"]';
  var CHAT_TOP = 1400; // 1920 - --tl-safe-chat-h 520
  var lifted = []; // [{el, base, applied}] prompt lifts currently in force
  var bandEls = []; // pooled .tl-fu-band backdrop elements (stage children)
  var lastBandRects = []; // band rects from the latest layoutPrompts()
  var lastDropped = []; // elNames dropped by the 600px stack guard, latest layout
  var layoutQueued = false, lastLayoutAt = 0, layoutTimer = null;

  function stageRect(el) {
    var r = rectToStage(el);
    r.right = r.x + r.w; r.bottom = r.y + r.h;
    return r;
  }
  function elName(el) {
    var cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    return (el.id ? '#' + el.id : '') + cls;
  }
  function rectsHit(a, b, pad) {
    pad = pad || 0;
    return a.x - pad < b.right && a.right + pad > b.x &&
           a.y - pad < b.bottom && a.bottom + pad > b.y;
  }
  function visibleEl(el, minW, minH) {
    if (!el || !el.isConnected || el.hidden) return false;
    if (root && root.contains(el)) return false;
    if (el.classList && el.classList.contains('tl-card-yielded')) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity) < 0.05) return false;
    if (typeof el.checkVisibility === 'function') {
      try {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      } catch (e) { /* older engine: computed style above already ran */ }
    }
    var r = el.getBoundingClientRect();
    return r.width >= (minW || 8) && r.height >= (minH || 8);
  }
  function innermost(list) {
    return list.filter(function (c) {
      return !list.some(function (o) { return o !== c && c.el.contains(o.el); });
    });
  }
  function outermost(list) {
    return list.filter(function (c) {
      return !list.some(function (o) { return o !== c && o.el.contains(c.el); });
    });
  }
  // Combine a game's own `translate` value with our lift + rail shift.
  function liftTranslate(base, lift, shiftX) {
    shiftX = shiftX || 0;
    if (!base || base === 'none') return shiftX + 'px ' + (-lift) + 'px';
    var parts = base.trim().split(/\s+/);
    var bx = parts[0] || '0px', by = parts[1] || '0px';
    return 'calc(' + bx + ' + ' + shiftX + 'px) calc(' + by + ' - ' + lift + 'px)';
  }
  function restoreLifts() {
    lifted.forEach(function (rec) {
      if (rec.el.isConnected) {
        rec.el.style.translate = rec.base || '';
        rec.el.style.maxWidth = rec.baseMaxWidth || '';
        rec.el.style.width = rec.baseWidth || '';
        rec.el.style.minWidth = rec.baseMinWidth || '';
        // !important pins (below) need explicit removal to restore
        if (!rec.baseWidth) rec.el.style.removeProperty('width');
        if (!rec.baseMaxWidth) rec.el.style.removeProperty('max-width');
        if (!rec.baseMinWidth) rec.el.style.removeProperty('min-width');
        if (rec.inlineFix) rec.el.style.display = '';
        delete rec.el.dataset.tlSafeLift;
        delete rec.el.dataset.tlSafeShift;
        rec.el.classList.remove('tl-safe-lifted');
      }
    });
    lifted = [];
  }
  var FOOTER_SKIP = /feed|donor|leaderboard|overlay|result|ceremony|sim|mascot|modal|banner|recap|roster|queue|canvas|scene|header|legend|momentum/i;
  // Pass-14 status pass: status/moment/stat/footer-ish elements ANYWHERE
  // in the stage (footer stat boxes inside scene containers, *-status /
  // *-moment bars inside *-scene) join the same cluster lift. Guards:
  // visible, text-bearing, w>=100, h 24..320, y>=1200 + bottom in the
  // chat zone, no canvas inside, own name + ancestors clear of
  // overlay/ceremony/recap/feed/sim/mascot/header/modal/leaderboard.
  // `momentum` is excluded explicitly: *-moment would match tc-momentum
  // (a damage meter inside the arena, not a moment line). A status line
  // that merely overlaps/touches a prompt (081-090 moment lines sitting
  // on the CTA, bottom already <=1400) is also collected so the cluster
  // lift + overlap resolution can separate them.
  var STATUS_SEL = '[class*="-status"],[id*="-status"],[class*="status-"],[id*="status-"],' +
    '[class*="-moment"],[id*="-moment"],[class*="moment-"],[id*="moment-"],' +
    '[class*="-footer"],[id*="-footer"],[class*="footer-"],[id*="footer-"],' +
    '[class*="-stat"],[id*="-stat"],.stat';
  var STATUS_SKIP = /momentum|statue|overlay|ceremony|recap|feed|sim|mascot|header|modal|result|leaderboard|roster|queue|donor|banner|legend|float|card|toast|combo|tension|callout|announce|showcase|verdict|podium|finale|winner|vote/i;
  var BAD_ANCESTOR_SEL = '[class*="-overlay"],[id*="-overlay"],[class*="-ceremony"],' +
    '[id*="-ceremony"],[class*="-recap"],[id*="-recap"],[class*="-feed"],[id*="-feed"],' +
    '[class*="-sim"],[id*="sim-"],.tl-mascot3d,header,[class*="-header"],[id*="-header"],' +
    '[class*="-modal"],[id*="-modal"],[class*="-leaderboard"],[id*="-leaderboard"]';
  var BAD_CHILD_SEL = 'canvas,[class*="-feed"],[id*="-feed"],[class*="-leaderboard"],' +
    '[id*="-leaderboard"],[class*="-roster"],[id*="-roster"]';
  function collectLiftables(chatTop) {
    var stage = document.getElementById('stage') || document;
    var out = [];
    stage.querySelectorAll(PROMPT_SEL).forEach(function (el) {
      if (el.classList && el.classList.contains('tl-fu-band')) return;
      if (!(el.textContent || '').trim()) return;
      if (!visibleEl(el, 40, 14)) return;
      var r = stageRect(el);
      if (r.w < 80 || r.h < 18 || r.h > 640) return; // line/pill, not overlay
      out.push({ el: el, r: r, kind: 'prompt' });
    });
    var promptRects = out.map(function (it) { return it.r; });
    // Pass-13 footer bars: direct stage children (or *-bottom* children,
    // incl. #bottom-row) sitting in the chat zone. Scene containers
    // (canvas inside, tall), feeds/overlays/recaps and the *-bottom
    // wrapper itself are skipped; the wrapper's visible non-prompt
    // children are the footer bars. Game *-legend bars are skipped: the
    // engine legend already carries that line at the top.
    if (stage.querySelectorAll) {
      stage.querySelectorAll(':scope > *, [id*="bottom"] > *, [class*="bottom"] > *')
        .forEach(function (el) {
          if (root && root.contains(el)) return;
          if (el.classList && (el.classList.contains('tl-mascot3d') ||
              el.classList.contains('tl-fu-band'))) return;
          var tag = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
          if (FOOTER_SKIP.test(tag)) return;
          if (/(^|[-_\s])bottom\b/.test(tag)) return; // wrapper, not a bar
          if (el.querySelector && el.querySelector(BAD_CHILD_SEL)) return;
          if (!(el.textContent || '').trim()) return;
          if (!visibleEl(el, 40, 14)) return;
          var r = stageRect(el);
          if (r.w < 240 || r.h < 24 || r.h > 320) return;
          var alreadyLifted = el.dataset && el.dataset.tlSafeLift;
          if (!alreadyLifted && (r.y < 1200 || r.bottom <= chatTop + 2)) return;
          out.push({ el: el, r: r, kind: 'footer' });
        });
      // Pass-14 status/moment/stat/footer-ish anywhere in the stage.
      stage.querySelectorAll(STATUS_SEL).forEach(function (el) {
        if (root && root.contains(el)) return;
        if (el.classList && el.classList.contains('tl-fu-band')) return;
        var tag = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
        if (STATUS_SKIP.test(tag)) return;
        // ancestor walk stops at the stage: body.tl-recap-up (card
        // arbitration) contains "-recap" and must not poison collection
        var badAncestor = false;
        for (var anc = el; anc && anc.id !== 'stage'; anc = anc.parentElement) {
          if (anc.matches && anc.matches(BAD_ANCESTOR_SEL)) { badAncestor = true; break; }
        }
        if (badAncestor) return;
        if (el.querySelector && el.querySelector(BAD_CHILD_SEL)) return;
        if (!(el.textContent || '').trim()) return;
        if (!visibleEl(el, 40, 14)) return;
        var r = stageRect(el);
        if (r.w < 100 || r.h < 24 || r.h > 320) return;
        var alreadyLifted = el.dataset && el.dataset.tlSafeLift;
        var inZone = r.y >= 1200 && r.bottom > chatTop + 2;
        var touchesPrompt = r.y >= 1000 && r.bottom > 1100 && promptRects.some(function (pr) {
          var hOv = Math.min(r.right, pr.right) - Math.max(r.x, pr.x) > 40;
          var vGap = Math.max(r.y, pr.y) - Math.min(r.bottom, pr.bottom);
          return hOv && vGap <= 40;
        });
        if (!alreadyLifted && !inZone && !touchesPrompt) return;
        out.push({ el: el, r: r, kind: 'status' });
      });
    }
    // Dedupe by element (a prompt inside *-bottom matches both passes;
    // outermost() would drop both copies). Prompt kind wins, then footer
    // over status (same element, one lift either way). outermost() then
    // drops anything nested inside a collected ancestor (stat boxes
    // inside a collected stat row, status inside a footer bar, moment
    // inside a status container) so nothing double-lifts: children ride
    // their ancestor's translate.
    var rank = { prompt: 3, footer: 2, status: 1 };
    var byEl = new Map();
    out.forEach(function (it) {
      var prev = byEl.get(it.el);
      if (!prev || rank[it.kind] > rank[prev.kind]) byEl.set(it.el, it);
    });
    var items = outermost(Array.from(byEl.values()));
    // Pass-15 inline lift: CSS `translate` does not apply to inline
    // boxes, so a collected inline span (027 #sr-boost-state, matched
    // by [id*="-stat"] via "-state") silently stayed in the chat zone
    // while layoutProbe reported it lifted. Lift its block parent
    // instead when the parent is a sane bar (not stage/body, h<=640,
    // contains no prompt — lifting a *-bottom wrapper would double-
    // lift the CTA inside it); otherwise flag inlineFix so apply
    // makes the element inline-block for the lift's duration.
    items.forEach(function (it) {
      if (getComputedStyle(it.el).display !== 'inline') return;
      var par = it.el.parentElement;
      var stageEl = document.getElementById('stage');
      if (par && par !== stageEl && par !== document.body &&
          !(root && root.contains(par)) &&
          !par.querySelector(PROMPT_SEL)) {
        var pr = stageRect(par);
        if (pr.h >= 18 && pr.h <= 640 && pr.w >= 80) {
          it.el = par; it.r = pr; return;
        }
      }
      it.inlineFix = true;
    });
    // parent substitution can duplicate an already-collected element
    var seen = new Map();
    items.forEach(function (it) {
      var prev = seen.get(it.el);
      if (!prev || rank[it.kind] > rank[prev.kind]) seen.set(it.el, it);
    });
    return outermost(Array.from(seen.values()));
  }
  function collectPrompts() {
    return collectLiftables(CHAT_TOP).filter(function (it) { return it.kind === 'prompt'; });
  }
  function layoutPrompts() {
    restoreLifts();
    var chatW = safeVar('--tl-safe-chat-w', 760);
    var railX = 1080 - safeVar('--tl-safe-rail-w', 170);
    var chatTop = 1920 - safeVar('--tl-safe-chat-h', 520);
    var railTop = 1920 - safeVar('--tl-safe-rail-h', 900);
    var items = collectLiftables(chatTop);
    // Pass-13 rail clearance: constrain width, then shift left so the
    // right edge clears the action rail. Re-measure after max-width
    // (text may wrap taller) before computing the lift.
    items.forEach(function (it) {
      it.shiftX = 0; it.maxWidth = '';
      if (it.r.bottom <= railTop || it.r.right <= railX - 12) return;
      it.baseMaxWidth = it.el.style.maxWidth || '';
      var cs = getComputedStyle(it.el);
      var extra = cs.boxSizing === 'border-box' ? 0 :
        (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) +
        (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      it.maxWidth = Math.max(320, railX - 52 - extra) + 'px';
      it.el.style.setProperty('max-width', it.maxWidth, 'important');
      // Left/right-stretched bars ignore max-width in some layouts;
      // pin width too (restored with the lift) so text wraps inside
      // the rail cap instead of shifting off the left edge.
      it.baseWidth = it.el.style.width || '';
      it.baseMinWidth = it.el.style.minWidth || '';
      it.el.style.setProperty('min-width', '0px', 'important');
      it.el.style.setProperty('width', it.maxWidth, 'important');
      it.r = stageRect(it.el);
      if (it.r.right > railX - 12) {
        // Shift left, but never off the left edge; shrink instead.
        it.shiftX = Math.max(Math.floor(railX - 12 - it.r.right), Math.ceil(8 - it.r.x));
        if (it.r.right + it.shiftX > railX - 12) {
          it.el.style.setProperty('width', Math.max(320, parseFloat(it.maxWidth) -
            (it.r.right + it.shiftX - (railX - 12))) + 'px', 'important');
          it.r = stageRect(it.el);
        }
      }
    });
    items.forEach(function (it) {
      var inChat = it.r.x < chatW && it.r.right > 0;
      var inRail = it.r.right > railX && it.r.x < 1080;
      it.need = (inChat || inRail) && it.r.bottom > chatTop + 2
        ? Math.ceil(it.r.bottom - chatTop) : 0;
      it.lift = it.need;
    });
    // Cluster stacked prompt+CTA (vertical gap <=40, horizontal overlap)
    // so the pair lifts together; then merge clusters whose lifted
    // rects would collide, until stable.
    var parent = items.map(function (_, i) { return i; });
    function find(i) { return parent[i] === i ? i : (parent[i] = find(parent[i])); }
    function union(i, j) { parent[find(i)] = find(j); }
    function hOverlap(a, b) {
      return Math.min(a.r.right, b.r.right) - Math.max(a.r.x, b.r.x) > 40;
    }
    for (var i = 0; i < items.length; i++) {
      for (var j = i + 1; j < items.length; j++) {
        var a = items[i], b = items[j];
        var vGap = Math.max(a.r.y, b.r.y) - Math.min(a.r.bottom, b.r.bottom);
        var hGap = Math.max(a.r.x, b.r.x) - Math.min(a.r.right, b.r.right);
        var vOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.y, b.r.y) > 40;
        // stacked (vertical neighbours) or side-by-side stat row
        if ((hOverlap(a, b) && vGap <= 40) || (vOverlap && hGap <= 40)) union(i, j);
      }
    }
    for (var pass = 0; pass < 4; pass++) {
      var liftOf = {};
      items.forEach(function (it, idx) {
        var k = find(idx);
        liftOf[k] = Math.max(liftOf[k] || 0, it.need);
      });
      items.forEach(function (it, idx) { it.lift = liftOf[find(idx)]; });
      var merged = false;
      for (i = 0; i < items.length; i++) {
        for (j = i + 1; j < items.length; j++) {
          if (find(i) === find(j) || !hOverlap(items[i], items[j])) continue;
          var ra = { x: items[i].r.x, right: items[i].r.right,
            y: items[i].r.y - items[i].lift, bottom: items[i].r.bottom - items[i].lift };
          var rb = { x: items[j].r.x, right: items[j].r.right,
            y: items[j].r.y - items[j].lift, bottom: items[j].r.bottom - items[j].lift };
          if (rectsHit(ra, rb, 4) && (items[i].lift || items[j].lift)) {
            union(i, j); merged = true;
          }
        }
      }
      if (!merged) break;
    }
    // Pass-13 layout-break guard, tiered in pass-14: a stack taller
    // than 600px would bury the scene. Footer bars drop first; status/
    // moment lines keep lifting with the prompt (they are the transient
    // overlap pass-14 exists to fix) unless prompt+status alone still
    // exceeds 600px, then status drops too. Prompts always keep the
    // lift they need on their own. Dropped items are reported via
    // layoutProbe counts.footersDropped and footersClear goes false —
    // the guard is a deliberate trade, not a silent pass.
    var clusters = {};
    items.forEach(function (it, idx) {
      var k = find(idx);
      (clusters[k] = clusters[k] || []).push(it);
    });
    lastDropped = [];
    function spanOf(grp) {
      if (!grp.length) return 0;
      var top = Math.min.apply(null, grp.map(function (it) { return it.r.y; }));
      var bot = Math.max.apply(null, grp.map(function (it) { return it.r.bottom; }));
      return bot - top;
    }
    Object.keys(clusters).forEach(function (k) {
      var grp = clusters[k];
      if (spanOf(grp) <= 600) return;
      var keep = grp.filter(function (it) { return it.kind !== 'footer'; });
      grp.forEach(function (it) {
        if (it.kind === 'footer') { it.lift = 0; it.dropped = true; }
      });
      if (spanOf(keep) > 600) {
        keep = keep.filter(function (it) { return it.kind === 'prompt'; });
        grp.forEach(function (it) {
          if (it.kind === 'status') { it.lift = 0; it.dropped = true; }
        });
      }
      var keepLift = 0;
      keep.forEach(function (it) { keepLift = Math.max(keepLift, it.need); });
      keep.forEach(function (it) { it.lift = keepLift; });
    });
    items.forEach(function (it) { if (it.dropped) lastDropped.push(elName(it.el)); });
    // Pass-14 intra-cluster overlap resolution: cluster lift preserves
    // relative positions, so a moment line naturally overlapping the
    // CTA (081-090) or status overlapping moment (102/114/118) would
    // still overlap after lifting. Push the UPPER item further up
    // until it clears the item below by 8px (extra capped at 160px so
    // a pathological stack cannot run into the header; the 600px guard
    // above already bounded the natural span).
    Object.keys(clusters).forEach(function (k) {
      var grp = clusters[k].filter(function (it) { return !it.dropped; })
        .sort(function (a, b) { return a.r.y - b.r.y; });
      for (var rep = 0; rep < 3; rep++) {
        var moved = false;
        for (var n = grp.length - 2; n >= 0; n--) {
          var upper = grp[n], lower = grp[n + 1];
          if (!hOverlap(upper, lower)) continue;
          // zero-need clusters only resolve when a status/moment line
          // is involved; designed footer/prompt overlaps stay put
          if (!upper.lift && !lower.lift &&
              upper.kind !== 'status' && lower.kind !== 'status') continue;
          var want = Math.ceil(upper.r.bottom - lower.r.y + lower.lift + 8);
          // Cap relative to cluster lift, not upper.need: a moment line
          // whose own need is small (bottom already near chatTop) still
          // needs lower.lift + overlap to clear a tall lifted prompt.
          var capped = Math.min(want,
            Math.max.apply(null, grp.map(function (it) { return it.need; })) + 240);
          if (capped > upper.lift) { upper.lift = capped; moved = true; }
        }
        if (!moved) break;
      }
    });
    items.forEach(function (it) {
      if (!it.lift && !it.shiftX && !it.maxWidth) return;
      if (it.inlineFix) it.el.style.display = 'inline-block';
      var base = it.el.style.translate || '';
      var applied = liftTranslate(base, it.lift, it.shiftX);
      it.el.style.translate = applied;
      it.el.dataset.tlSafeLift = String(it.lift);
      it.el.dataset.tlSafeShift = String(it.shiftX || 0);
      it.el.classList.add('tl-safe-lifted');
      lifted.push({ el: it.el, base: base, applied: applied, inlineFix: !!it.inlineFix,
        baseMaxWidth: it.baseMaxWidth || '', baseWidth: it.baseWidth || '', baseMinWidth: it.baseMinWidth || '' });
    });
    updateBands(clusters);
    return items;
  }
  // Pass-14 prompt band (pass-15: z4 -> z24, scene art z>=5 painted
  // over it): a subtle glass/dark backdrop behind each lifted cluster
  // so the prompt sits in designed space instead of floating over
  // scene art. Stage child (not #tl-fu-root: its z9990 stacking
  // context would paint the band OVER prompts), z-index 24 in CSS —
  // above scene art/overlays (z<=20), below juice roots (25), cards/
  // floats (30-61), mascot (70) and prompt/CTA (80). pointer-events
  // none, never registered as a
  // float obstacle (the prompt itself already is one). Hidden when
  // nothing lifted; repositioned on every layout. Also publishes
  // --tl-prompt-band-top on the stage for games that want to reserve
  // the band in their own layout (no scene reflow is forced here).
  function updateBands(clusters) {
    var stage = document.getElementById('stage');
    var rects = [];
    Object.keys(clusters || {}).forEach(function (k) {
      var grp = clusters[k].filter(function (it) { return it.lift > 0 || it.shiftX; });
      if (!grp.length) return;
      var x = Math.min.apply(null, grp.map(function (it) { return it.r.x + (it.shiftX || 0); }));
      var right = Math.max.apply(null, grp.map(function (it) { return it.r.right + (it.shiftX || 0); }));
      var y = Math.min.apply(null, grp.map(function (it) { return it.r.y - it.lift; }));
      var bottom = Math.max.apply(null, grp.map(function (it) { return it.r.bottom - it.lift; }));
      rects.push({
        x: Math.max(8, Math.round(x - 18)),
        y: Math.max(8, Math.round(y - 14)),
        right: Math.min(1072, Math.round(right + 18)),
        bottom: Math.min(1912, Math.round(bottom + 14))
      });
    });
    rects = rects.slice(0, 4);
    lastBandRects = rects;
    var host = stage || root;
    rects.forEach(function (r, idx) {
      var el = bandEls[idx];
      if (!el) {
        el = mk('div', 'tl-fu-band');
        el.dataset.tlFuBand = '1';
        el.setAttribute('aria-hidden', 'true');
        bandEls[idx] = el;
      }
      if (host && el.parentNode !== host) host.appendChild(el);
      el.style.display = '';
      el.style.left = r.x + 'px';
      el.style.top = r.y + 'px';
      el.style.width = (r.right - r.x) + 'px';
      el.style.height = (r.bottom - r.y) + 'px';
    });
    bandEls.forEach(function (el, idx) {
      if (idx >= rects.length && el) el.style.display = 'none';
    });
    if (stage) {
      if (rects.length) {
        var bandTop = Math.min.apply(null, rects.map(function (r) { return r.y; }));
        stage.style.setProperty('--tl-prompt-band-top', bandTop + 'px');
      } else {
        stage.style.removeProperty('--tl-prompt-band-top');
      }
    }
  }
  function stackRect(top) {
    var legendH = legendEl.offsetHeight || 66;
    var mvpH = mvpEl.hidden ? 0 : (mvpEl.offsetHeight || 59);
    var w = Math.max(legendEl.offsetWidth || 0, mvpEl.hidden ? 0 : (mvpEl.offsetWidth || 0), 320);
    return {
      x: 540 - w / 2, right: 540 + w / 2, y: top,
      bottom: top + legendH + (mvpH ? 10 + mvpH : 0),
      w: w, h: legendH + (mvpH ? 10 + mvpH : 0), legendH: legendH
    };
  }
  function blockersAt(rect, sel, kind) {
    var stage = document.getElementById('stage') || document;
    var out = [];
    stage.querySelectorAll(sel).forEach(function (el) {
      if (root && root.contains(el)) return;
      if (el.closest && el.closest('#tl-fu-root')) return;
      var r = stageRect(el);
      if (r.w < 56 || r.h < 8 || r.h > 340 || r.y > 1100) return;
      if (!rectsHit(r, rect, 2)) return;
      if (!visibleEl(el, 40, 8)) return;
      if (kind === 'stat' && r.h < 24 && r.w < 200) return; // thin sliver
      if (kind === 'title' && !(el.textContent || '').trim()) return;
      out.push({ el: el, r: r, kind: kind });
    });
    return innermost(out);
  }
  function position() {
    var safeTop = safeVar('--tl-safe-top', 150);
    var top = clamp(headerBottom() + 10, safeTop + 6, 560);
    var blockers = [];
    for (var iter = 0; iter < 6; iter++) {
      var rect = stackRect(top);
      blockers = blockersAt(rect, STAT_SEL, 'stat')
        .concat(blockersAt(rect, TITLE_SEL, 'title'))
        // top-anchored prompt pills (101-110 generation) are blockers
        // too; bottom prompts sit at y>1100 / lifted to 1400, out of reach
        .concat(blockersAt(rect, PROMPT_SEL, 'prompt'));
      if (!blockers.length) break;
      var next = Math.max.apply(null, blockers.map(function (b) { return b.r.bottom; })) + 10;
      if (next <= top + 2 || next + rect.h > 920) break; // cap: stay readable
      top = next;
    }
    legendEl.style.top = Math.round(top) + 'px';
    var legendH = legendEl.offsetHeight || 66;
    mvpEl.style.top = Math.round(top + legendH + 10) + 'px';
    p22PlaceMood(top); // pass-22: mood pill rides under legend/MVP
    registerObstacle('legend', legendEl, true);
    registerObstacle('mvp', mvpEl, !mvpEl.hidden);
    return top;
  }
  function layout() {
    if (!root || !legendEl || !mvpEl) return;
    lastLayoutAt = Date.now();
    position();
    layoutPrompts();
  }
  function queueLayout() {
    if (!root || layoutQueued) return;
    // pass-15: 150 -> 60ms; a re-shown footer (019 vote) sat unlifted
    // in the chat zone for the throttle window at flood peak
    var wait = 60 - (Date.now() - lastLayoutAt);
    if (wait > 0) {
      if (!layoutTimer) {
        layoutTimer = setTimeout(function () { layoutTimer = null; queueLayout(); }, wait);
      }
      return;
    }
    layoutQueued = true;
    var frame = global.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    frame.call(global, function () {
      layoutQueued = false;
      try { layout(); } catch (e) { /* layout must never break a game */ }
    });
  }
  function layoutProbe() {
    if (!root || !legendEl || !mvpEl) return null;
    var top = parseFloat(legendEl.style.top) || 0;
    var rect = stackRect(top);
    var liftables = collectLiftables(CHAT_TOP);
    function fmtLift(it) {
      return { el: elName(it.el), kind: it.kind, x: Math.round(it.r.x),
        y: Math.round(it.r.y), w: Math.round(it.r.w), h: Math.round(it.r.h),
        right: Math.round(it.r.right), bottom: Math.round(it.r.bottom),
        lift: Number(it.el.dataset.tlSafeLift) || 0,
        shift: Number(it.el.dataset.tlSafeShift) || 0 };
    }
    var prompts = liftables.filter(function (it) { return it.kind === 'prompt'; }).map(fmtLift);
    // footers = footer bars + status/moment/stat lines (kind distinguishes);
    // status is the pass-14 subset on its own.
    var footers = liftables.filter(function (it) { return it.kind !== 'prompt'; }).map(fmtLift);
    var status = footers.filter(function (f) { return f.kind === 'status'; });
    function fmtBlockers(list) {
      return list.map(function (b) {
        return { el: elName(b.el), kind: b.kind, x: Math.round(b.r.x),
          y: Math.round(b.r.y), w: Math.round(b.r.w), h: Math.round(b.r.h),
          bottom: Math.round(b.r.bottom),
          text: (b.el.textContent || '').trim().slice(0, 40) };
      });
    }
    var railX = 1080 - safeVar('--tl-safe-rail-w', 170);
    var railTop = 1920 - safeVar('--tl-safe-rail-h', 900);
    return {
      chatTop: CHAT_TOP,
      railX: railX,
      railTop: railTop,
      prompts: prompts,
      footers: footers,
      status: status,
      counts: {
        prompts: prompts.length,
        footers: footers.filter(function (f) { return f.kind === 'footer'; }).length,
        status: status.length,
        footersDropped: lastDropped.length,
        bands: lastBandRects.length
      },
      dropped: lastDropped.slice(),
      band: {
        visible: lastBandRects.length > 0,
        count: lastBandRects.length,
        rects: lastBandRects.map(function (r) {
          return { x: r.x, y: r.y, right: r.right, bottom: r.bottom,
            w: r.right - r.x, h: r.bottom - r.y };
        })
      },
      // Pass-14: every collected footer/status bottom above the chat
      // inset, or horizontally clear of chat + rail (same rule as
      // promptsClear). Guard-dropped items fail this on purpose.
      footersClear: footers.every(function (pr) {
        var chatOk = pr.bottom <= CHAT_TOP + 2 || (pr.x >= 760 && pr.x + pr.w <= 910);
        var railOk = pr.bottom <= railTop || pr.right <= railX - 10;
        return chatOk && railOk;
      }),
      promptsClear: prompts.every(function (pr) {
        var chatOk = pr.bottom <= CHAT_TOP + 2 || (pr.x >= 760 && pr.x + pr.w <= 910);
        var railOk = pr.bottom <= railTop || pr.right <= railX - 10;
        return chatOk && railOk;
      }),
      legend: { y: Math.round(rect.y), h: legendEl.offsetHeight || 0 },
      mvp: mvpEl.hidden ? null
        : { y: Math.round(top + rect.legendH + 10), h: mvpEl.offsetHeight || 0 },
      statHits: fmtBlockers(blockersAt(rect, STAT_SEL, 'stat')),
      titleHits: fmtBlockers(blockersAt(rect, TITLE_SEL, 'title')
        .concat(blockersAt(rect, PROMPT_SEL, 'prompt')))
    };
  }

  // ------------------------------------------------------------ host panel
  function status(msg, isErr) {
    if (!statusEl) return;
    statusEl.textContent = msg || '';
    statusEl.className = 'tl-fu-status' + (isErr ? ' tl-fu-err' : '');
  }
  function hostApi() {
    var tl = TL();
    return tl && isObj(tl.host) ? tl.host : null;
  }
  function cooldownsOf() {
    var c = cfgGet('cooldowns');
    // Explicit *Ms keys are always milliseconds, even 1-60ms.
    // Only the old unit-less aliases are treated as seconds.
    function pick(msKeys, secondsKey, flatKey) {
      var i, v;
      if (isObj(c)) {
        for (i = 0; i < msKeys.length; i++) {
          v = num(c[msKeys[i]]);
          if (v !== null) return Math.max(0, v);
        }
      }
      v = num(cfgGet(flatKey));
      if (v !== null) return Math.max(0, v);
      v = isObj(c) ? num(c[secondsKey]) : null;
      return v === null ? null : Math.max(0, v * 1000);
    }
    return {
      commentMs: pick(['commentDedupeMs', 'commentMs'], 'comment', 'commentCooldownMs'),
      giftMs: pick(['giftMs'], 'gift', 'giftCooldownMs'),
      likeMs: pick(['likeMs'], 'like', 'likeCooldownMs')
    };
  }
  function setField(input, value) {
    if (input && document.activeElement !== input) {
      input.value = value == null ? '' : String(value);
    }
  }
  function fillHost(forcePresets) {
    var th = thresholdsOf(), remap = remapOf(), cd = cooldownsOf();
    setField(fields.smallMax, th.smallMax);
    setField(fields.mediumMax, th.mediumMax);
    TIERS.forEach(function (t) { setField(fields['remap_' + t], remap[t] || ''); });
    var kw = cfgGet('keyword') || cfgGet('joinKeyword') || '';
    setField(fields.keyword, typeof kw === 'string' ? kw : '');
    setField(fields.cdComment, cd.commentMs == null ? '' : cd.commentMs / 1000);
    setField(fields.cdGift, cd.giftMs == null ? '' : cd.giftMs / 1000);
    setField(fields.cdLike, cd.likeMs == null ? '' : cd.likeMs / 1000);
    var rs = num(cfgGet('roundSeconds'));
    setField(fields.roundSecs, rs > 0 ? rs : '');
    var gt = num(cfgGet('goalTarget'));
    var gts = cfgGet('goalTargets');
    setField(fields.goalTarget,
      Array.isArray(gts) && gts.length ? gts.join(',') : (gt > 0 ? gt : ''));
    var ttsCfg = cfgGet('ttsEnabled');
    if (typeof ttsCfg === 'boolean') ttsLocal = ttsCfg;
    var tl = TL();
    if (tl && tl.tts && typeof tl.tts.isEnabled === 'function') {
      try { ttsLocal = !!tl.tts.isEnabled(); } catch (e) { /* keep */ }
    } else if (tl && tl.tts && typeof tl.tts.enabled === 'boolean') {
      ttsLocal = tl.tts.enabled;
    }
    fields.tts.checked = !!ttsLocal;
    fields.safe.checked = !safeEl.hidden;
    var mult = num(cfgGet('multiplier'));
    if (mult > 0) multLocal = mult;
    syncHostButtons();
    refreshPresets(!!forcePresets);
  }
  function syncHostButtons() {
    var h = hostApi();
    if (h && typeof h.isPaused === 'function') {
      try { pausedLocal = !!h.isPaused(); } catch (e) { /* keep */ }
    } else if (h && typeof h.paused === 'boolean') pausedLocal = h.paused;
    var configuredMult = num(cfgGet('multiplier'));
    if (configuredMult > 0) multLocal = configuredMult;
    if (fields.pause) {
      var label = pausedLocal ? '▶ Resume' : '⏸ Pause';
      if (fields.pause.textContent !== label) fields.pause.textContent = label;
      fields.pause.classList.toggle('tl-fu-on', pausedLocal);
      fields.pause.setAttribute('aria-pressed', String(pausedLocal));
    }
    [1, 2, 3].forEach(function (m) {
      var b = fields['mult_' + m];
      if (b) {
        b.classList.toggle('tl-fu-on', multLocal === m);
        b.setAttribute('aria-pressed', String(multLocal === m));
      }
    });
  }
  function refreshPresets(force) {
    if (!fields.preset) return;
    var names = presetList();
    var sig = JSON.stringify(names);
    if (!force && sig === presetSig) return;
    presetSig = sig;
    var cur = fields.preset.value;
    fields.preset.innerHTML = '';
    if (!names.length) {
      var o = document.createElement('option');
      o.value = ''; o.textContent = '(no presets)';
      fields.preset.appendChild(o);
    }
    names.forEach(function (n) {
      var o = document.createElement('option');
      o.value = n; o.textContent = n;
      fields.preset.appendChild(o);
    });
    if (names.indexOf(cur) !== -1) fields.preset.value = cur;
  }

  function applyThresholds() {
    var small = whole(fields.smallMax.value, 1, 1000000000);
    var medium = whole(fields.mediumMax.value, 2, 1000000000);
    if (small === null || medium === null || medium <= small) {
      status('Gift thresholds need whole coins: 0 < small < medium (max 1 billion).', true); return;
    }
    var ok = cfgSetMany({
      tierThresholds: { smallMax: small, mediumMax: medium },
      smallMax: small, mediumMax: medium
    });
    var tl = TL();
    if (!ok && tl && typeof tl.setTierThresholds === 'function') {
      try { ok = tl.setTierThresholds(small, medium) !== false; } catch (e) { /* cfg only */ }
    }
    status(ok ? 'Gift tiers: small ≤' + small + ', medium ≤' + medium + ', large above.'
              : 'TikLive.config not ready — thresholds not saved.', !ok);
  }
  function applyRemap() {
    var remap = Object.create(null), inverse = Object.create(null);
    var used = new Set();
    for (var i = 0; i < TIERS.length; i++) {
      var t = TIERS[i], name = fields['remap_' + t].value.trim();
      if (!name) continue;
      var normalized = name.toLowerCase();
      if (name.length > 100 || ['__proto__', 'prototype', 'constructor'].indexOf(normalized) !== -1) {
        status('Use a valid gift name (max 100 characters).', true); return;
      }
      if (used.has(normalized)) {
        status('Each gift name must map to only one tier.', true); return;
      }
      used.add(normalized); remap[t] = name; inverse[name] = t;
    }
    var ok = cfgSetMany({ giftRemap: remap, giftNameTiers: inverse });
    legendSig = ''; renderLegend();
    status(ok ? 'Gift-name mapping saved.' : 'Gift-name mapping could not be saved.', !ok);
  }
  function applyKeyword() {
    var kw = fields.keyword.value.trim();
    if (kw.length > 24 || (kw && kw.split(/\s+/).length > 2)) {
      status('Keyword: use up to 24 characters and two words.', true); return;
    }
    var ok = cfgSetMany({ keyword: kw, joinKeyword: kw });
    legendSig = ''; renderLegend();
    status(ok ? (kw ? 'Keyword: ' + kw.toUpperCase() : 'Keyword cleared.')
              : 'TikLive.config not ready — keyword not saved.', !ok);
  }
  function applyCooldowns() {
    function secs(input) {
      if (!String(input.value).trim()) return 0;
      var v = num(input.value);
      if (v === null || v < 0 || !Number.isSafeInteger(Math.round(v * 1000))) return null;
      return Math.round(v * 1000);
    }
    var comment = secs(fields.cdComment), gift = secs(fields.cdGift), like = secs(fields.cdLike);
    if (comment === null || gift === null || like === null) {
      status('Enter valid non-negative cooldowns in seconds (blank = off).', true); return;
    }
    var cd = {
      commentDedupeMs: comment, commentMs: comment,
      giftMs: gift, likeMs: like
    };
    var ok = cfgSetMany({
      cooldowns: cd, commentCooldownMs: comment,
      giftCooldownMs: gift, likeCooldownMs: like
    });
    status(ok ? 'Cooldowns saved.' : 'Cooldowns could not be saved.', !ok);
  }
  function applyRound() {
    var secs = optionalWhole(fields.roundSecs.value, 3600);
    if (secs === null) {
      status('Round length must be a whole number from 0 to 3600 seconds.', true); return;
    }
    var ok = cfgSet('roundSeconds', secs);
    status(ok ? (secs ? 'Round length: ' + secs + 's (supported games apply next round).'
                      : 'Round length: game default.')
              : 'Round length could not be saved.', !ok);
  }
  function applyGoal() {
    var raw = String(fields.goalTarget.value || '').trim();
    if (raw.indexOf(',') !== -1) {
      var list = raw.split(',').map(function (x) { return whole(x.trim(), 0, 1000000000); });
      var valid = list.length <= 32 && list.every(function (x, i) {
        return x !== null && (i === 0 || x > list[i - 1]);
      });
      if (!valid) {
        status('Use up to 32 strictly increasing whole goals, e.g. 100,300,600.', true); return;
      }
      var okList = cfgSetMany({ goalTargets: list, goalTarget: 0 });
      status(okList ? 'Goal list saved: ' + list.join(',') + ' (supported games apply at next goal reset).'
                    : 'Goal list could not be saved.', !okList);
      return;
    }
    var target = optionalWhole(raw, 1000000000);
    if (target === null) {
      status('Enter a whole-number goal from 0 to 1 billion, or a milestone list.', true); return;
    }
    var ok = cfgSetMany({ goalTarget: target, goalTargets: [] });
    status(ok ? (target ? 'Goal target: ' + target + ' (supported games apply at next goal reset).'
                        : 'Goal target: game default.')
              : 'Goal target could not be saved.', !ok);
  }
  function applyTts() {
    var on = fields.tts.checked;
    ttsLocal = on;
    var tl = TL(), ok = false;
    if (tl && tl.tts && typeof tl.tts.setEnabled === 'function') {
      try { tl.tts.setEnabled(on); ok = true; } catch (e) { /* cfg only */ }
    }
    if (cfgSet('ttsEnabled', on)) ok = true;
    status(ok ? 'TTS ' + (on ? 'on.' : 'off.')
              : 'TikLive.tts not ready — TTS unchanged.', !ok);
  }
  function applyPause() {
    var h = hostApi(), want = !pausedLocal, ok = false;
    if (h) {
      try {
        if (want && typeof h.pause === 'function') { h.pause(); ok = true; }
        else if (!want && typeof h.resume === 'function') { h.resume(); ok = true; }
        else if (typeof h.togglePause === 'function') { h.togglePause(); ok = true; }
      } catch (e) { ok = false; }
    }
    if (ok) pausedLocal = want;
    syncHostButtons();
    status(ok ? (pausedLocal ? 'Paused.' : 'Resumed.')
              : 'TikLive.host pause not ready.', !ok);
  }
  function applyMultiplier(m) {
    var h = hostApi(), ok = false;
    if (h) {
      try {
        if (typeof h.multiplier === 'function') { h.multiplier(m); ok = true; }
        else if (typeof h.setMultiplier === 'function') { h.setMultiplier(m); ok = true; }
        else if (typeof h.multiplier === 'number') { h.multiplier = m; ok = true; }
      } catch (e) { ok = false; }
    }
    if (cfgSet('multiplier', m)) ok = true;
    if (ok) multLocal = m;
    syncHostButtons();
    status(ok ? (m === 3 ? '⚡ Sudden death — 3× multiplier.' : 'Multiplier ' + m + '×.')
              : 'TikLive.host multiplier not ready.', !ok);
  }
  // Host trigger gift tiers must agree with the active engine multiplier.
  // A configured gift-name remap pins the tier regardless of the coin score.
  function testGift(tier) {
    var th = thresholdsOf(), mapped = remapOf()[tier] || '';
    var multiplier = num(cfgGet('multiplier')) || 1;
    if (!(multiplier > 0)) multiplier = 1;
    var lo = tier === 'small' ? 1 : tier === 'medium' ? th.smallMax + 1 : th.mediumMax + 1;
    var hi = tier === 'small' ? th.smallMax : tier === 'medium' ? th.mediumMax : Infinity;
    var target = tier === 'small' ? Math.min(10, hi)
      : tier === 'medium' ? Math.min(th.smallMax + 100, hi) : th.mediumMax + 500;
    var base = Math.max(1, Math.round(target / multiplier));
    if (!Number.isSafeInteger(base)) return null;
    if (!mapped) {
      var scaled = Math.round(base * multiplier);
      if (scaled < lo || scaled > hi) base = Math.max(1, Math.ceil((lo - 0.5) / multiplier));
      scaled = Math.round(base * multiplier);
      if (!Number.isSafeInteger(base) || scaled < lo || scaled > hi) return null;
    }
    return { coins: base, giftName: mapped };
  }
  function trigger(kind, tier, count) {
    if (['gift','like','comment','join','follow','share'].indexOf(kind) === -1) return;
    var gift = kind === 'gift' ? testGift(tier) : null;
    if (kind === 'gift' && (!gift || TIERS.indexOf(tier) === -1)) {
      status('This tier cannot be reached at the current multiplier. Adjust the thresholds or gift mapping.', true);
      return;
    }
    var kw = keywordOf(gameSettings()) || 'JOIN';
    var customText = fields.testText ? fields.testText.value.trim() : '';
    var customName = fields.testName ? fields.testName.value.trim() : '';
    var opts = {
      tier: tier || undefined,
      coins: gift ? gift.coins : 0,
      giftName: gift ? gift.giftName : '',
      count: kind === 'like' && count === 100 ? 100 : kind === 'like' ? 10 : 1,
      text: kind === 'comment' ? (customText || kw).slice(0, 100) : '',
      platform: 'host',
      viewer: { name: (customName || 'Host').slice(0, 32), photoUrl: '', platform: 'host' }
    };
    var h = hostApi(), ok = false, triedHost = false;
    if (h && typeof h.trigger === 'function') {
      triedHost = true;
      try { ok = h.trigger(kind, opts) !== false; } catch (e) { ok = false; }
    }
    if (!ok && !triedHost) {
      var ev = { type: kind, viewer: opts.viewer, platform: 'host', text: opts.text,
        coins: opts.coins, count: opts.count, giftName: opts.giftName, tier: tier };
      var tl = TL();
      try {
        if (tl && typeof tl.emit === 'function') ok = tl.emit(ev) !== false;
        else if (global.__tiklive && typeof global.__tiklive.inject === 'function') {
          ok = global.__tiklive.inject(ev) !== false;
        }
      } catch (e) { ok = false; }
    }
    status(ok ? 'Test event: ' + kind + (tier ? ' (' + tier + ')' : '') + '. No real gift sent.'
              : 'Test event not accepted (held, suppressed or engine unavailable).', !ok);
  }
  function presetName() {
    return (fields.presetName.value.trim() || fields.preset.value || '').trim();
  }
  function applyPreset(verb) {
    var name = presetName();
    if (!name) { status('Name the preset first.', true); return; }
    if (name.length > 64 || ['__proto__', 'constructor', 'prototype'].indexOf(name.toLowerCase()) !== -1) {
      status('Use a valid preset name of up to 64 characters.', true); return;
    }
    if (verb !== 'save' && presetList().indexOf(name) === -1) {
      status('Select an existing preset.', true); return;
    }
    var ok = presetCall(verb, name);
    if (ok && verb === 'load') {
      legendSig = ''; renderLegend(); fillHost();
    }
    if (ok && verb === 'save') fields.presetName.value = '';
    refreshPresets(true);
    if (ok && verb !== 'delete' && fields.preset) fields.preset.value = name;
    status(ok ? 'Preset "' + name + '" ' +
        { save: 'saved.', load: 'loaded.', delete: 'deleted.' }[verb]
      : 'Presets not ready (TikLive.config.presets).', !ok);
  }

  function buildHost() {
    hostEl = mk('section');
    hostEl.id = 'tl-fu-host';
    hostEl.setAttribute('role', 'region');
    hostEl.setAttribute('aria-label', 'LiveMini Creator Studio host controls');
    hostEl.hidden = true;
    hostEl.innerHTML =
      '<h2>CREATOR STUDIO <button type="button" class="tl-fu-x" data-fu="close" ' +
        'aria-label="Close host panel">✕</button></h2>' +
      '<div class="tl-fu-note">Host controls · H to toggle · Esc to close. Keep closed in your OBS output.</div>' +

      '<h3>ROUND</h3>' +
      '<div class="tl-fu-row"><button type="button" data-fu="pause">⏸ Pause</button></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-roundsecs">⏱ Round secs</label>' +
        '<input id="tl-fu-roundsecs" type="number" min="0" max="3600" step="1" ' +
        'placeholder="0 = game default"></div>' +
      '<div class="tl-fu-row"><label class="tl-fu-wide" for="tl-fu-goaltarget">' +
        '🎯 Goal target (0=game default)</label>' +
        '<input id="tl-fu-goaltarget" type="text" inputmode="numeric" ' +
        'placeholder="0 = game default, or 100,300,600"></div>' +
      '<div class="tl-fu-note">Goal target is a no-op in games that don\'t read ' +
        'TikLive.goalTarget()/goalScale(); a comma list sets explicit ' +
        'milestones for goal-array games. Wired games apply at next goal reset.</div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="mult" data-m="1">1×</button>' +
        '<button type="button" data-fu="mult" data-m="2">2×</button>' +
        '<button type="button" data-fu="mult" data-m="3">3× ⚡ sudden death</button></div>' +

      '<h3>PRACTICE EVENTS</h3>' +
      '<div class="tl-fu-note">Test events affect the game, not actual gifts or creator earnings.</div>' +
      '<div class="tl-fu-row"><label for="tl-fu-test-name">Test viewer</label>' +
        '<input id="tl-fu-test-name" type="text" maxlength="32" placeholder="Host"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-test-text">Test comment</label>' +
        '<input id="tl-fu-test-text" type="text" maxlength="100" placeholder="Game keyword"></div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="trig" data-k="like">❤️ Like ×10</button>' +
        '<button type="button" data-fu="trig" data-k="like" data-count="100">❤️ Like ×100</button></div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="trig" data-k="comment">💬 Comment</button>' +
        '<button type="button" data-fu="trig" data-k="join">Join</button></div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="trig" data-k="gift" data-t="small">🌹 Small</button>' +
        '<button type="button" data-fu="trig" data-k="gift" data-t="medium">🎁 Medium</button>' +
        '<button type="button" data-fu="trig" data-k="gift" data-t="large">🦁 Large</button></div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="trig" data-k="follow">➕ Follow</button>' +
        '<button type="button" data-fu="trig" data-k="share">🔁 Share</button></div>' +

      '<h3>GIFT TIERS (COINS)</h3>' +
      '<div class="tl-fu-row"><label for="tl-fu-smallmax">Small ≤</label>' +
        '<input id="tl-fu-smallmax" type="number" min="1" step="1"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-mediummax">Medium ≤</label>' +
        '<input id="tl-fu-mediummax" type="number" min="2" step="1"></div>' +

      '<h3>GIFT-NAME REMAP</h3>' +
      '<div class="tl-fu-row"><label for="tl-fu-remap-small">🌹 Small =</label>' +
        '<input id="tl-fu-remap-small" type="text" placeholder="Rose"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-remap-medium">🎁 Medium =</label>' +
        '<input id="tl-fu-remap-medium" type="text" placeholder="Galaxy"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-remap-large">🦁 Large =</label>' +
        '<input id="tl-fu-remap-large" type="text" placeholder="Lion"></div>' +

      '<h3>COMMENT KEYWORD</h3>' +
      '<div class="tl-fu-row"><label for="tl-fu-keyword">💬 Keyword</label>' +
        '<input id="tl-fu-keyword" type="text" placeholder="JOIN"></div>' +

      '<h3>COOLDOWNS (SECONDS)</h3>' +
      '<div class="tl-fu-row"><label for="tl-fu-cd-comment">💬 Comment</label>' +
        '<input id="tl-fu-cd-comment" type="number" min="0" step="0.001" placeholder="off"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-cd-gift">🎁 Gift</label>' +
        '<input id="tl-fu-cd-gift" type="number" min="0" step="0.001" placeholder="off"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-cd-like">❤️ Like</label>' +
        '<input id="tl-fu-cd-like" type="number" min="0" step="0.001" placeholder="off"></div>' +

      '<h3>PRESETS</h3>' +
      '<div class="tl-fu-row"><select id="tl-fu-preset" aria-label="Preset"></select></div>' +
      '<div class="tl-fu-row"><input id="tl-fu-preset-name" type="text" ' +
        'placeholder="new preset name"></div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="preset" data-v="save">Save</button>' +
        '<button type="button" data-fu="preset" data-v="load">Load</button>' +
        '<button type="button" class="tl-fu-danger" data-fu="preset" ' +
          'data-v="delete">Delete</button></div>' +

      '<h3>DISPLAY &amp; VOICE</h3>' +
      '<div class="tl-fu-row"><label for="tl-fu-tts">🔊 TTS</label>' +
        '<input id="tl-fu-tts" type="checkbox"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-safeguide">Safe-zone guide</label>' +
        '<input id="tl-fu-safeguide" type="checkbox"></div>' +
      '<div class="tl-fu-status" role="status"></div>';

    function q(id) { return hostEl.querySelector('#' + id); }
    fields = {
      smallMax: q('tl-fu-smallmax'), mediumMax: q('tl-fu-mediummax'),
      remap_small: q('tl-fu-remap-small'), remap_medium: q('tl-fu-remap-medium'),
      remap_large: q('tl-fu-remap-large'), keyword: q('tl-fu-keyword'),
      cdComment: q('tl-fu-cd-comment'), cdGift: q('tl-fu-cd-gift'),
      cdLike: q('tl-fu-cd-like'), roundSecs: q('tl-fu-roundsecs'),
      goalTarget: q('tl-fu-goaltarget'),
      preset: q('tl-fu-preset'),
      presetName: q('tl-fu-preset-name'),
      testName: q('tl-fu-test-name'), testText: q('tl-fu-test-text'), tts: q('tl-fu-tts'),
      safe: q('tl-fu-safeguide'),
      pause: hostEl.querySelector('[data-fu="pause"]')
    };
    [1, 2, 3].forEach(function (m) {
      fields['mult_' + m] =
        hostEl.querySelector('[data-fu="mult"][data-m="' + m + '"]');
    });
    statusEl = hostEl.querySelector('.tl-fu-status');

    hostEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-fu]') : null;
      if (!b) return;
      var act = b.getAttribute('data-fu');
      if (act === 'close') toggleHost(false);
      else if (act === 'pause') applyPause();
      else if (act === 'mult') applyMultiplier(num(b.getAttribute('data-m')) || 1);
      else if (act === 'trig') trigger(b.getAttribute('data-k'), b.getAttribute('data-t'), num(b.getAttribute('data-count')));
      else if (act === 'preset') applyPreset(b.getAttribute('data-v'));
    });
    fields.smallMax.addEventListener('change', applyThresholds);
    fields.mediumMax.addEventListener('change', applyThresholds);
    TIERS.forEach(function (t) {
      fields['remap_' + t].addEventListener('change', applyRemap);
    });
    fields.keyword.addEventListener('change', applyKeyword);
    [fields.cdComment, fields.cdGift, fields.cdLike].forEach(function (input) {
      input.addEventListener('change', applyCooldowns);
    });
    fields.roundSecs.addEventListener('change', applyRound);
    fields.goalTarget.addEventListener('change', applyGoal);
    fields.tts.addEventListener('change', applyTts);
    fields.safe.addEventListener('change', function () {
      api.showSafe(fields.safe.checked);
    });
    return hostEl;
  }
  function toggleHost(force) {
    if (!hostEl) {
      pendingHost = typeof force === 'boolean' ? force : !(pendingHost !== null ? pendingHost : params.get('host') === '1');
      return pendingHost;
    }
    var open = typeof force === 'boolean' ? force : hostEl.hidden;
    if (open && hostEl.hidden) hostReturnFocus = document.activeElement;
    var restore = !open && !hostEl.hidden && hostEl.contains(document.activeElement);
    hostEl.hidden = !open;
    if (open) fillHost(true);
    else if (restore && hostReturnFocus && hostReturnFocus.isConnected &&
             typeof hostReturnFocus.focus === 'function') hostReturnFocus.focus();
    if (!open) hostReturnFocus = null;
    return open;
  }

  // ------------------------------------------------ pass-16 army-live layer
  // Lessons from LIVE_STUDY_2026-12-11 (Army Recruit Office), engine-wide
  // so all 120 games get them with zero per-game wiring:
  //  (2) numbered ceremony card on big gifts — sequential No., viewer
  //      PFP/name, role by tier, stamp animation; card-arbitrated pri 2.
  //  (3) collection bar bottom — roles seen / 12 + sequential counter,
  //      persisted per game in localStorage (repeat-visit meta).
  //  (4) queue walk-in — spawned viewers walk in as PFP-head characters
  //      along a bottom path, queue briefly, then leave (cap + throttle).
  //  (5) mascot speech bubbles on events, throttled, generic line sets.
  //  (6) ambient bottom strip — themed silhouettes marching the frame
  //      edge so the bottom is never dead.
  // (1) PFP-head bodies for canvas games live in tiklive.js
  //     (TikLive.drawAvatarHead); the DOM walkers below mirror it.
  // Placement: everything sits in the bottom chat-zone band (stage
  // y>1400) that pass-12/14 lifted prompts/footers out of, clear of the
  // action rail (right 170px). Mechanics/scoring untouched: this layer
  // only listens via TikLive.on('*').
  // Pass-17 theming: ceremony/collection/speech per game family.
  // Family resolved from game number in path (121 suppressed: Pebbleton
  // has its own entry form / citizen ID / officer subtitles).
  function p17Theme(id, icon, title, collect, stamp, head, roles, lines) {
    return { id: id, icon: icon, title: title, collect: collect,
      stamp: stamp, head: head, roles: roles, lines: lines };
  }
  var P17_THEMES = {
    battle: p17Theme('battle','⚔️','BATTLE HONOUR','★ WAR RECORD','VICTORY','#7f1d1d',
      {small:['RECRUIT','SCOUT','SHIELD','RUNNER'],medium:['KNIGHT','RANGER','ENGINEER','MEDIC'],large:['COMMANDER','CHAMPION','LEGEND','WARLORD']},
      {gift:['For the team!','That turns the tide!','Hold the line!'],join:['Fall in!','Welcome to the ranks!'],comment:['Copy that!','Good call, soldier!'],like:['Morale rising!','Keep pushing!']}),
    sport: p17Theme('sport','🏆','CHAMPION CARD','★ TROPHY CASE','CHAMPION','#14532d',
      {small:['ROOKIE','SPRINTER','WINGER','KEEPER'],medium:['STRIKER','CAPTAIN','PLAYMAKER','ACE'],large:['MVP','CHAMPION','LEGEND','GOAT']},
      {gift:['What a play!','Crowd goes wild!','Top bins!'],join:['Welcome to the squad!','New signing!'],comment:['Called it!','Tactical genius!'],like:['Hear that crowd!','Keep chanting!']}),
    food: p17Theme('food','🍦','TASTY TICKET','★ RECIPE BOOK','DELICIOUS','#9d174d',
      {small:['TASTER','SPRINKLE','SCOOPER','SNACKER'],medium:['SOUS CHEF','BAKER','BARISTA','TASTE PRO'],large:['HEAD CHEF','MASTER BAKER','FLAVOUR KING','GOLDEN SPOON']},
      {gift:['Chef’s kiss! 👨‍🍳','That’s the secret ingredient!','Order up!'],join:['Grab a seat!','Fresh customer!'],comment:['Great taste!','Added to the menu!'],like:['Yum yum!','More sprinkles!']}),
    stage: p17Theme('stage','🎤','BACKSTAGE PASS','★ SETLIST','ENCORE!','#6d28d9',
      {small:['FAN','DANCER','BACKUP','ROADIE'],medium:['SOLOIST','DJ','CHOREOGRAPHER','STAR'],large:['HEADLINER','ICON','SUPERSTAR','LEGEND']},
      {gift:['Encore! Encore!','That hit the high note!','Spotlight on you!'],join:['Welcome to the show!','Take your seat!'],comment:['Sing it!','The crowd heard that!'],like:['Feel the beat!','Hands up!']}),
    nature: p17Theme('nature','🌿','TRAIL BADGE','★ FIELD GUIDE','WILD & FREE','#166534',
      {small:['SEEDLING','TRACKER','FORAGER','CUB'],medium:['RANGER','GARDENER','HERBALIST','ALPHA'],large:['GUARDIAN','ELDER','SPIRIT OF THE WILD','LEGEND']},
      {gift:['Nature thanks you!','That blooms bright!','Wild move!'],join:['Welcome to the trail!','New explorer!'],comment:['Spotted!','The forest heard you!'],like:['Sunshine incoming!','Grow, grow!']}),
    sea: p17Theme('sea','🌊','CAPTAIN’S LOG','★ TREASURE MAP','FULL SAIL','#155e75',
      {small:['DECKHAND','MINNOW','LOOKOUT','DIVER'],medium:['SAILOR','FISHER','NAVIGATOR','FIRST MATE'],large:['CAPTAIN','ADMIRAL','SEA LEGEND','KRAKEN TAMER']},
      {gift:['Full sail ahead!','What a catch!','Treasure spotted!'],join:['Welcome aboard!','All hands on deck!'],comment:['Aye aye!','Message received!'],like:['Waves rising!','Splash splash!']}),
    city: p17Theme('city','🏙️','CITY PASS','★ CITY KEYRING','APPROVED','#1e40af',
      {small:['PASSENGER','HELPER','COURIER','RESIDENT'],medium:['DRIVER','BUILDER','MANAGER','INSPECTOR'],large:['MAYOR','CITY HERO','MASTER BUILDER','LEGEND']},
      {gift:['City thanks you!','Right on schedule!','That keeps us moving!'],join:['Welcome to town!','Mind the doors!'],comment:['Noted, citizen!','Great directions!'],like:['Traffic flowing!','Honk honk!']}),
    fantasy: p17Theme('fantasy','👑','ROYAL DECREE','★ ROYAL SCROLL','BY ROYAL ORDER','#713f12',
      {small:['PAGE','SQUIRE','JESTER','VILLAGER'],medium:['KNIGHT','WIZARD','BARON','SEER'],large:['PRINCE','QUEEN','DRAGON TAMER','LEGEND']},
      {gift:['By royal decree!','The kingdom cheers!','Pure magic!'],join:['Welcome to the kingdom!','Bow to the new guest!'],comment:['The court has spoken!','Wise words!'],like:['Magic sparkles!','The bells ring!']}),
    art: p17Theme('art','🎨','ARTIST CARD','★ GALLERY WALL','MASTERPIECE','#be185d',
      {small:['DOODLER','MIXER','SKETCHER','MUSE'],medium:['PAINTER','SCULPTOR','DESIGNER','CURATOR'],large:['MASTER ARTIST','VISIONARY','ICON','LEGEND']},
      {gift:['Masterpiece!','Those colours pop!','Gallery-worthy!'],join:['Welcome to the studio!','Grab a brush!'],comment:['Bold choice!','That inspires me!'],like:['More colour!','Sparkle sparkle!']}),
    spooky: p17Theme('spooky','👻','HAUNTED PASS','★ GHOST LEDGER','SPOOKTACULAR','#312e81',
      {small:['VISITOR','WHISPER','SHADOW','PUMPKIN'],medium:['GHOST HUNTER','MEDIUM','WITCH','VAMPIRE'],large:['PHANTOM','DARK LORD','BOO MASTER','LEGEND']},
      {gift:['Boo-tiful!','The spirits approve!','Chilling move!'],join:['Enter if you dare…','A new soul arrives!'],comment:['The walls heard that…','Spooky wisdom!'],like:['Candles flicker!','Ooooh!']}),
    space: p17Theme('space','🚀','MISSION BADGE','★ STAR CHART','MISSION GO','#1e3a8a',
      {small:['CADET','ROVER','STOWAWAY','SPROUT'],medium:['PILOT','ENGINEER','ASTRONAUT','NAVIGATOR'],large:['COMMANDER','STAR CAPTAIN','GALAXY HERO','LEGEND']},
      {gift:['To the stars!','Mission boosted!','Houston is thrilled!'],join:['Welcome aboard, cadet!','New crew member!'],comment:['Copy, ground control!','Signal received!'],like:['Engines warming!','Starlight rising!']}),
    treasure: p17Theme('treasure','💎','TREASURE TAG','★ VAULT LEDGER','JACKPOT','#92400e',
      {small:['DIGER','PANNER','PICKER','SEEKER'],medium:['MINER','APPRAISER','VAULT KEEPER','PROSPECTOR'],large:['GOLD BARON','DIAMOND HANDS','TREASURE LORD','LEGEND']},
      {gift:['Jackpot!','That sparkles!','Vault unlocked!'],join:['Welcome, treasure hunter!','Grab a shovel!'],comment:['X marks the spot!','Good eye!'],like:['Coins clinking!','Shiny shiny!']}),
    romance: p17Theme('romance','💖','LOVE LETTER','★ HEART ALBUM','BE MINE','#be123c',
      {small:['CUPID','ADMIRER','POET','SWEETHEART'],medium:['MATCHMAKER','SERENADER','ROMANTIC','STAR CROSSED'],large:['SOULMATE','LOVE LEGEND','HEART THIEF','ETERNAL FLAME']},
      {gift:['My heart! 💖','Cupid approves!','Love is in the air!'],join:['Welcome, sweetheart!','A new heart arrives!'],comment:['Swoon!','Poetry!'],like:['Hearts everywhere!','Blush blush!']}),
    holiday: p17Theme('holiday','🎄','NICE LIST','★ GIFT LEDGER','VERY NICE','#991b1b',
      {small:['ELF','REINDEER','SNOWBALL','HELPER'],medium:['TOY MAKER','WRAPPER','CAROLLER','BAKER'],large:['SANTA’S BEST','NICE LIST MVP','HOLIDAY HERO','LEGEND']},
      {gift:['Ho ho ho!','Straight to the nice list!','Magical!'],join:['Welcome to the workshop!','New elf!'],comment:['Jingle bells!','Santa heard that!'],like:['Snow falling!','Twinkle twinkle!']}),
    arcade: p17Theme('arcade','⭐','STAR CARD','★ STAR ALBUM','SUPERSTAR','#374151',
      {small:['PLAYER','ROOKIE','HELPER','EXPLORER'],medium:['PRO','ACE','WIZARD','HERO'],large:['CHAMPION','SUPERSTAR','LEGEND','MVP']},
      {gift:['Big move!','That’s the spirit!','Star power!'],join:['Welcome in!','New player!'],comment:['Good call!','Heard you!'],like:['Keep it coming!','Energy up!']})
  };
  var P17_FAMILY = {};
  function p17Assign(fam, nums) { nums.forEach(function (n) { P17_FAMILY[n] = fam; }); }
  p17Assign('battle',[1,8,30,34,38,41,42,47,52,61,62,65,72,80,82,84,89,93,95,98,103,114,115,116]);
  p17Assign('sport',[3,5,13,29,31,48,69,92,96,99,101,102,108]);
  p17Assign('food',[21,58,68,85,105,117,119]);
  p17Assign('stage',[18,25,49,53,57,59,66,74,83,86,91,106,107]);
  p17Assign('nature',[9,10,36,51,97,118]);
  p17Assign('sea',[12,17,20,32,70,73,111]);
  p17Assign('city',[11,14,19,24,28,33,39,44,60,63,75,88,90,94,109,112,120]);
  p17Assign('fantasy',[50,76,79,110,113]);
  p17Assign('art',[6,23,54,64,67]);
  p17Assign('spooky',[46,78,100,104]);
  p17Assign('space',[37,71,77,81,87]);
  p17Assign('treasure',[2,4,7,15,16,45]);
  p17Assign('romance',[40,55,56]);
  p17Assign('holiday',[26,27]);
  function p17GameNo() {
    var m = /\/games\/(\d{3})-/.exec(global.location.pathname || '');
    return m ? Number(m[1]) : 0;
  }
  var P17_SUPPRESSED = p17GameNo() === 121 || p17GameNo() === 122; // 122: own VIP card/subtitles/star meter
  var P17 = P17_THEMES[P17_FAMILY[p17GameNo()] || 'arcade'];
  // Pass-18 bespoke per-game ceremony/collection (121 suppressed).
  // [icon,title,collect,stamp,roles12 small/med/large,speech?]
  var P18 = {
    1:["🏆","TEAM CLASH TROPHY","★ WINNER'S BELT","CHAMPION",["ROOKIE BRAWLER","CORNER KID","FIRST PUNCH","TEAM SPARK","RING RUNNER","CLASH CAPTAIN","COMBO CALLER","ARENA ACE","MAIN EVENT STAR","UNDISPUTED MVP","CLASH LEGEND","ETERNAL CHAMPION"],{"gift":["That gift just powered up the whole team, let's clash!","Huge gift, the arena is shaking, keep fighting!","Gift received, our fighters just levelled up!"],"join":["Welcome to the clash, pick your team and fight!","New fighter in the arena, welcome!"],"comment":["Comment your team, every shout counts!","Your comment just rallied the fighters!"],"like":["Likes are charging our combo meter!","Tap tap, push our team to victory!"]}],
    2:["💰","VAULT HEIST HAUL","★ GOLD BAR STACK","VAULT CRACKED",["LOOKOUT LAD","DUFFEL CARRIER","COIN SCOOPER","TUNNEL RAT","SAFE HANDS","CASH COURIER","LOCK PICKER","GOLD HAULER","VAULT RUNNER","HEIST MASTER","BULLION BARON","VAULT OVERLORD"],{"gift": ["That gift just cracked the vault door!", "Gold bars everywhere — thank you!"], "join": ["New lookout on the heist — welcome!", "Grab a duffel, we move fast!"], "comment": ["Comment VAULT to join the crew!", "Which tunnel do we take?"], "like": ["Likes spin the vault dial!", "Tap tap — nearly open!"]}],
    3:["📱","PHONE FLIP CROWN","★ FLIP STREAK BADGE","LANDED IT",["POCKET FLIPPER","SCREEN TAPPER","CASE COLLECTOR","BATTERY BUDDY","LEDGE HOPPER","FLIP SPECIALIST","ROOFTOP RUNNER","CHARGE MASTER","PARKOUR PHONE","FLIP VIRTUOSO","GRAVITY TAMER","FLIP IMMORTAL"],{"gift": ["That gift just flipped us to the next roof!", "Perfect landing energy — thank you!"], "join": ["New phone on the ledge — welcome!", "Mind the screen, mind the drop!"], "comment": ["Comment FLIP to jump!", "Left roof or right roof?"], "like": ["Likes charge the battery!", "Tap tap — bounce higher!"]}],
    4:["🎪","BALL VACUUM CUP","★ GOLDEN BALL","SUCKED CLEAN",["BALL BOUNCER","PIT PADDLE","ROUND CHASER","SUCTION STARTER","HOSE HANDLER","BALL WRANGLER","PIT CAPTAIN","VACUUM VETERAN","ORBIT MASTER","BALL PIT ROYAL","SUCTION SOVEREIGN","VACUUM LEGEND"],{"gift": ["That gift just sucked up a golden ball!", "The pit is swirling — thank you!"], "join": ["New ball in the pit — welcome!", "Grab a hose and vacuum!"], "comment": ["Comment SUCK to pull balls in!", "Which colour ball next?"], "like": ["Likes rev the vacuum!", "Tap tap — stronger suction!"]}],
    5:["⛽","HILL RUSH CHAMPION","★ SUMMIT FLAG","PEAK REACHED",["FUEL SIPPER","DUST KICKER","GEAR GRINDER","HILL HUGGER","PEDAL PUSHER","RIDGE RACER","CLIFF CLIMBER","TURBO TAMER","SUMMIT SPRINTER","MOUNTAIN MONARCH","HILL RUSH HERO","PEAK LEGEND"],{"gift": ["That gift just filled the fuel tank!", "Up the hill we go — thank you!"], "join": ["New driver on the ridge — welcome!", "Buckle up, steep climb ahead!"], "comment": ["Comment GO to hit the gas!", "Brake or boost on this slope?"], "like": ["Likes spin the wheels!", "Tap tap — reach the summit!"]}],
    6:["🖨️","LIVE PRINTER MEDAL","★ FRESH PRINT","HOT OFF PRESS",["INK SPOT","PAPER FEEDER","TRAY STACKER","PRINT ROOKIE","INK SLINGER","PAGE TURNER","PRESS OPERATOR","PRINT MASTER","INK TYCOON","PRESS BARON","PRINT LEGEND","GRAND PUBLISHER"],{"gift": ["That gift just printed in full colour!", "Hot off the press — thank you!"], "join": ["New page in the tray — welcome!", "Mind the ink, it's fresh!"], "comment": ["Comment PRINT to run a page!", "What should we print next?"], "like": ["Likes feed the paper!", "Tap tap — more pages!"]}],
    7:["🧲","GOLD MAGNET PRIZE","★ MAGNET HEART","COINS PULLED",["COIN PEEKER","PENNY PULLER","MAGNET ROOKIE","VAULT PEEPER","COIN SNATCHER","MAGNET HANDLER","GOLD GATHERER","VAULT DRAINER","MAGNET MASTER","COIN MAGNATE","GOLD SOVEREIGN","MAGNET LEGEND"],{"gift": ["That gift just pulled a pile of coins!", "The magnet is humming — thank you!"], "join": ["New coin in range — welcome!", "Stand clear, magnet on!"], "comment": ["Comment PULL to attract gold!", "Which vault do we drain?"], "like": ["Likes charge the magnet!", "Tap tap — coins incoming!"]}],
    8:["⚔️","FLAG WARS VICTORY","★ CAPTURED STANDARD","BORDER PUSHED",["FLAG WAVER","BORDER SCOUT","BANNER BEARER","DRUMMER BOY","ARMY RECRUIT","FRONTIER CAPTAIN","STANDARD GUARD","WAR CARTOGRAPHER","BORDER BREAKER","FLAG CONQUEROR","EMPIRE BUILDER","WORLD UNIFIER"],{"gift":["That gift just sent an army to the border!","Huge gift, our flag advances another province!","Gift received, reinforcements are marching!"],"join":["Welcome soldier, comment your country to join the war!","New recruit on the map, welcome!"],"comment":["Your country just gained ground, keep commenting!","That comment pushed the border forward!"],"like":["Likes push our borders, tap for your flag!","Every like is another step for your country!"]}],
    9:["✂️","MEADOW CLEARED CUP","★ GOLDEN SHEARS","FULLY TRIMMED",["SPROUT SNIPPER","WEED WHACKER","GRASS GRABBER","MEADOW MOWER","BLADE RUNNER","HEDGE HERO","FIELD TRIMMER","MEADOW MASTER","LAWN LEGEND","GREENKEEPER ROYAL","MEADOW MONARCH","ETERNAL GARDENER"],{"gift": ["That gift just trimmed a whole meadow!", "Golden shears energy — thank you!"], "join": ["New sprout in the field — welcome!", "Grab shears, grass is tall!"], "comment": ["Comment TRIM to cut the meadow!", "Which patch needs trimming?"], "like": ["Likes sharpen the blades!", "Tap tap — clear the field!"]}],
    10:["🐾","ANIMAL RUN MEDAL","★ PAW PRINT TROPHY","FASTEST PAWS",["CUB RUNNER","PAW PADDLER","TAIL CHASER","BURROW BUDDY","SAVANNA SPRINTER","JUNGLE JOGGER","HERD LEADER","APEX RACER","WILD CHAMPION","KING OF BEASTS","ANIMAL LEGEND","ETERNAL ALPHA"],{"gift": ["That gift just sent the herd sprinting!", "Fastest paws — thank you!"], "join": ["New cub at the start — welcome!", "On your marks, little runner!"], "comment": ["Comment RUN to join the race!", "Which animal wins today?"], "like": ["Likes drum the savanna!", "Tap tap — run faster!"]}],
    11:["🤖","SPOTLESS FLOOR CUP","★ GOLDEN DUSTPAN","FLOOR SPARKLES",["DUST BUNNY","CRUMB CHASER","MOP HELPER","FLOOR PEEPER","DIRT DETECTOR","BRUSH BUDDY","ROBOT OPERATOR","CLEAN SWEEP STAR","FLOOR POLISHER","SPOTLESS SOVEREIGN","CLEANING LEGEND","GRAND SANITIZER"],{"gift": ["That gift just polished the whole floor!", "Spotless shine — thank you!"], "join": ["New dust bunny spotted — welcome!", "Robot vacuum is coming!"], "comment": ["Comment CLEAN to start the robot!", "Which corner is dirtiest?"], "like": ["Likes spin the brushes!", "Tap tap — floor sparkles!"]}],
    12:["🌊","OCEAN PUMP PRIZE","★ TIDAL PEARL","COVE DRAINED",["PUDDLE PUMPER","BUCKET BRIGADE","TIDE WATCHER","SHELL SCOOPER","WAVE RIDER","COVE DRAINER","CURRENT CAPTAIN","TIDAL MASTER","OCEAN ENGINEER","SEA SOVEREIGN","PUMP LEGEND","LORD OF TIDES"],{"gift": ["That gift just pumped the cove dry!", "Tidal pearl energy — thank you!"], "join": ["New bucket on the beach — welcome!", "Tide is turning, grab a pump!"], "comment": ["Comment PUMP to drain the cove!", "What treasure is under the water?"], "like": ["Likes turn the pump crank!", "Tap tap — lower the tide!"]}],
    13:["🤫","QUIET RUN ESCAPE","★ SILENCE SEAL","SHE LOST YOU",["TIPTOE ROOKIE","HUSH HELPER","SOFT STEPPER","WHISPER WALKER","SHADOW SNEAKER","MUTE RUNNER","SILENCE KEEPER","GHOST SPRINTER","NOISE NINJA","QUIET CHAMPION","SILENT LEGEND","UNHEARD ONE"],{"gift": ["Shh… that gift just bought us silence.", "Quiet steps — thank you, softly!"], "join": ["New tiptoer joins — welcome, quietly!", "Don't wake her up!"], "comment": ["Comment QUIET to sneak past!", "Left door or right door?"], "like": ["Likes soften our footsteps!", "Tap gently — stay silent!"]}],
    14:["✈️","AIRPORT RUSH PASS","★ GOLDEN BOARDING","FLIGHT CAUGHT",["QUEUE JOINER","BAG DRAGGER","TICKET WAVER","GATE PEEKER","BOARDING BUDDY","RUNWAY RUNNER","LUGGAGE LIFTER","GATE SPRINT STAR","FIRST CLASS FLYER","SKY CAPTAIN","AIRPORT LEGEND","GRAND AVIATOR"],{"gift": ["That gift just fast-tracked us to the gate!", "Boarding now — thank you!"], "join": ["New passenger in line — welcome!", "Passport ready, flight is boarding!"], "comment": ["Comment BOARD to catch the flight!", "Window seat or aisle?"], "like": ["Likes roll the suitcases!", "Tap tap — gate closing!"]}],
    15:["💎","DIAMOND CAVE HAUL","★ HEART DIAMOND","CAVE EMPTIED",["PEBBLE PICKER","CAVE CRAWLER","GEM PEEPER","DUSTY DIGGER","CRYSTAL CHASER","MINE CART RIDER","DIAMOND DIVER","CAVE CONQUEROR","GEM MAGNATE","DIAMOND BARON","CAVE LEGEND","ETERNAL MINER"],{"gift": ["That gift just lit up the diamond cave!", "Heart diamond energy — thank you!"], "join": ["New miner in the cave — welcome!", "Grab a pick, gems below!"], "comment": ["Comment DIG to mine diamonds!", "Which tunnel sparkles most?"], "like": ["Likes swing the pickaxes!", "Tap tap — cave treasure!"]}],
    16:["🎁","PRESENT PILE PRIZE","★ TOP OF THE PILE","SLEIGH LOADED",["RIBBON TIER","BOX STACKER","BOW BUDDY","GIFT WRAPPER","PILE CLIMBER","SLEIGH LOADER","PRESENT PORTER","GIFT MOUNTAINEER","PILE ROYALTY","SANTA'S RIGHT HAND","PRESENT LEGEND","GRAND GIFT GIVER"],{"gift": ["That gift just topped the present pile!", "Sleigh loaded — thank you!"], "join": ["New ribbon tier joins — welcome!", "Grab a box and stack it!"], "comment": ["Comment STACK to pile presents!", "Biggest box on top?"], "like": ["Likes tie the bows!", "Tap tap — pile higher!"]}],
    17:["🐙","MONSTER CATCH CUP","★ KRAKEN TOOTH","BEAST LANDED",["BAIT BOY","HOOK HOLDER","LINE TANGLES","DECK HAND","REEL ROOKIE","NET CASTER","DEEP DIVER","MONSTER SPOTTER","KRAKEN WRESTLER","ABYSS HUNTER","LEVIATHAN LORD","DEEP SEA LEGEND"],{"gift":["That gift just hooked something massive down deep!","Huge gift, the monster is rising, reel it in!","Gift received, stronger line, bigger beast!"],"join":["Welcome aboard, grab a rod, the deep is hungry!","New puller on deck, welcome!"],"comment":["Chat, reel together, it's fighting back!","Your comment pulled the monster closer!"],"like":["Likes tighten the line, keep tapping!","Tap tap, don't let the beast escape!"]}],
    18:["💃","DANCE STAGE CROWN","★ GOLDEN SHOES","ENCORE EARNED",["WALLFLOWER","TOE TAPPER","BEAT BOUNCER","SPOTLIGHT PEEKER","RHYTHM ROOKIE","FLOOR FILLER","SPIN MASTER","STAGE STEALER","DANCE CAPTAIN","DISCO ROYALTY","STAGE LEGEND","ETERNAL DANCER"],{"gift":["That gift just sent them spinning, look at that dance!","Huge gift, spotlight on, full routine!","Gift received, the stage is on fire!"],"join":["Welcome to the dance floor, find your spot!","New dancer in the house, welcome!"],"comment":["Comment a move and they might do it live!","Your comment just queued a dance!"],"like":["Likes keep the beat going, tap tap!","Every like adds sparkle to the stage!"]}],
    19:["🚁","ROOFTOP EVAC MEDAL","★ RESCUE ROPE","EVERYONE OUT",["STAIR CLIMBER","DOOR HOLDER","ALARM RINGER","ROOF PEEKER","RESCUE RUNNER","LADDER LEADER","FLOOR SWEEPER","EVAC CAPTAIN","ROOFTOP HERO","SKY RESCUER","EVAC LEGEND","GUARDIAN ANGEL"],{"gift": ["That gift just sent the rescue rope down!", "Everyone out — thank you!"], "join": ["New evacuee on the roof — welcome!", "Stay calm, chopper incoming!"], "comment": ["Comment EVAC to climb to safety!", "Which floor do we clear next?"], "like": ["Likes spin the rotor!", "Tap tap — rescue faster!"]}],
    20:["🍾","BOTTLE MESSAGE CUP","★ GOLDEN BOTTLE","READ ALOUD",["SHORE WALKER","SHELL FINDER","NOTE SCRIBBLER","BOTTLE TOSSER","WAVE MAILMAN","TIDE POSTMAN","BOTTLE COLLECTOR","SEA SCRIBE","MESSAGE MASTER","OCEAN POET","BOTTLE LEGEND","VOICE OF THE SEA"],{"gift": ["That gift just washed a golden bottle ashore!", "Message received — thank you!"], "join": ["New shore walker joins — welcome!", "Watch the waves for bottles!"], "comment": ["Comment READ to open the bottle!", "Who wrote this message?"], "like": ["Likes push the tide in!", "Tap tap — bottle incoming!"]}],
    21:["🧈","BUTTER SLIDE CUP","★ GOLDEN PAN","ALL CORNERS",["PAN PEEKER","BUTTER NUDGER","MELT WATCHER","CORNER CHASER","PAN TILTER","SLIDE STARTER","BUTTER SURFER","PAN MASTER","CORNER CONQUEROR","BUTTER BARON","SLIDE LEGEND","GRAND SAUTEUR"],{"gift": ["That gift just melted butter to every corner!", "Golden pan energy — thank you!"], "join": ["New butter pat in the pan — welcome!", "Mind the sizzle!"], "comment": ["Comment TILT to slide the butter!", "Which corner is still dry?"], "like": ["Likes heat the pan!", "Tap tap — slide slide!"]}],
    22:["🩺","POP CLINIC CROWN","★ GOLDEN SQUEEZER","ALL POPPED",["SPOT SPOTTER","PORE PEEKER","CREAM DABBER","MIRROR HOLDER","POP ROOKIE","SQUEEZE STARTER","CLINIC NURSE","POP SURGEON","SPOT SLAYER","CLINIC CHIEF","POP LEGEND","GRAND DERMATOLOGIST"],{"gift": ["That gift just popped the biggest spot!", "All clear skin — thank you!"], "join": ["New patient in the clinic — welcome!", "Take a seat, mirror ready!"], "comment": ["Comment POP to squeeze!", "Which spot goes first?"], "like": ["Likes warm the compress!", "Tap tap — pop pop!"]}],
    23:["🎨","PAINT ME PORTRAIT","★ FRAMED MASTERPIECE","PEG UP HIGH",["DOODLE KID","PALETTE HOLDER","SKETCH SITTER","QUEUE WAITER","EASEL HELPER","COLOUR MIXER","PORTRAIT MODEL","STROKE MASTER","GALLERY STAR","MUSE OF MAYA","PORTRAIT LEGEND","ETERNAL MUSE"],{"gift":["That gift just added gold leaf to your portrait!","Huge gift, Maya is painting in full colour now!","Gift received, your portrait just got a fancy frame!"],"join":["Welcome, take a seat, Maya will paint you!","New muse in line, welcome!"],"comment":["Your comment just joined the portrait queue!","Maya saw that, brush is moving!"],"like":["Likes mix the colours, keep tapping!","Tap tap, help finish this masterpiece!"]}],
    24:["🚚","CLIFF HAULER MEDAL","★ GOLDEN TRAILER","DELIVERED SAFE",["LOAD LASHER","MIRROR CHECKER","FOG WATCHER","GEAR SHIFTER","CLIFF CRAWLER","TRAILER TAMER","CHECKPOINT CHAMP","HAUL MASTER","MOUNTAIN TRUCKER","CLIFF LEGEND","ROAD SOVEREIGN","GRAND HAULER"],{"gift": ["That gift just hauled us over the cliff!", "Delivered safe — thank you!"], "join": ["New load lasher joins — welcome!", "Check the mirrors, fog ahead!"], "comment": ["Comment HAUL to pull the trailer!", "Slow corner or send it?"], "like": ["Likes rev the truck!", "Tap tap — cliff road!"]}],
    25:["🎪","BIG TOP CLIMB CUP","★ GOLDEN DRUM","EXIT REACHED",["TENT PEEKER","DRUM BOUNCER","ROPE WALKER","CLOWN BUDDY","DRUM HOPPER","TRAPEZE ROOKIE","RING ASSISTANT","BIG TOP STAR","DRUM CONQUEROR","CIRCUS ROYALTY","BIG TOP LEGEND","ETERNAL SHOWMAN"],{"gift":["That gift just bounced us three drums higher!","Huge gift, the music sped up, jump jump!","Gift received, extra heart for the climb!"],"join":["Welcome to the big top, mind the drums!","New climber under the tent, welcome!"],"comment":["Comment left or right, guide the next jump!","Your comment steadied the drum!"],"like":["Likes keep the music playing, tap tap!","Every like is another bounce!"]}],
    26:["🎅","SANTA'S LAP PRIZE","★ WISH GRANTED","NICE LIST",["QUEUE KID","COOKIE LEAVER","WISH WHISPERER","LAP SITTER","ELF HELPER","REINDEER FEEDER","WISH MAKER","SANTA'S FAVOURITE","NICE LIST STAR","NORTH POLE ROYAL","WISH LEGEND","HONORARY SANTA"],{"gift": ["That gift just granted a wish!", "Nice list energy — thank you!"], "join": ["New kid in Santa's line — welcome!", "Whisper your wish!"], "comment": ["Comment WISH to tell Santa!", "What did you wish for?"], "like": ["Likes jingle the sleigh bells!", "Tap tap — cookies for Santa!"]}],
    27:["☕","SNOW RUSH COCOA CUP","★ GOLDEN MUG","FLEET GROWN",["SNOW SCOOPER","FLAKE CATCHER","COCOA SIPPER","MITTEN KID","SNOW VACUUMER","COCOA BREWER","FLEET DRIVER","SNOW MASTER","COCOA BARON","WINTER LEGEND","SNOW SOVEREIGN","GRAND BARISTA"],{"gift": ["That gift just brewed cocoa for the fleet!", "Golden mug energy — thank you!"], "join": ["New snow scooper joins — welcome!", "Mittens on, snow is deep!"], "comment": ["Comment SCOOP to clear snow!", "Cocoa with marshmallows?"], "like": ["Likes vacuum the snow!", "Tap tap — fleet grows!"]}],
    28:["🚗","CAR WASH SHINE CUP","★ MIRROR FINISH","SPOTLESS CAR",["MUD TOSSER","SPONGE SQUEEZER","BUBBLE BLOWER","HOSE HOLDER","FOAM FIGHTER","WHEEL SCRUBBER","SHINE STARTER","WASH CAPTAIN","MIRROR MASTER","CAR WASH ROYAL","SHINE LEGEND","GRAND DETAILER"],{"gift": ["That gift just gave a mirror finish!", "Spotless car — thank you!"], "join": ["New muddy car rolls in — welcome!", "Grab a sponge!"], "comment": ["Comment WASH to foam it up!", "Wheels or windows first?"], "like": ["Likes spray the hose!", "Tap tap — shine shine!"]}],
    29:["🪢","SKY ROPE CROSSING","★ BALANCE POLE","CROSSED ALIVE",["PIGEON FEEDER","WIND WATCHER","NET HOLDER","ROPE PEEKER","BALANCE BUDDY","GUST GUARDIAN","ROPE APPRENTICE","SKY STEPPER","CLOUD WALKER","ROPE LEGEND","SKY SOVEREIGN","ETERNAL BALANCER"],{"gift": ["That gift just steadied the sky rope!", "Crossed alive energy — thank you!"], "join": ["New balancer steps up — welcome!", "Don't look down!"], "comment": ["Comment STEP to cross the rope!", "Wind from left or right?"], "like": ["Likes calm the gusts!", "Tap gently — balance!"]}],
    30:["🌍","PIXEL WAR DAWN CUP","★ LIT COUNTRY","LIGHTS HELD",["PIXEL PEEPER","DOT PLACER","NIGHT WATCHER","MAP COLOURER","LIGHT KEEPER","BORDER PAINTER","DAWN GUARDIAN","PIXEL CAPTAIN","CONTINENT KEEPER","DAWN LEGEND","LIGHT SOVEREIGN","ETERNAL DAWN"],{"gift":["That gift just lit up a whole region!","Huge gift, your country is glowing till dawn!","Gift received, pixels are spreading fast!"],"join":["Welcome, write your country and light it up!","New citizen on the map, welcome!"],"comment":["Your country just got brighter!","That comment placed fresh pixels!"],"like":["Likes keep the lights on, tap for dawn!","Every like defends your borders!"]}],
    31:["📣","STADIUM CHANT CUP","★ GOLDEN MEGAPHONE","LOUDEST STAND",["SEAT WARMER","CLAP STARTER","SCARF WAVER","CHANT HUMMER","STAND SINGER","DRUM BEATER","CHANT LEADER","ROAR CAPTAIN","STADIUM VOICE","CHANT LEGEND","ROAR SOVEREIGN","ETERNAL ULTRA"],{"gift": ["That gift just made the whole stand roar!", "Loudest chant — thank you!"], "join": ["New voice in the stand — welcome!", "Scarves up, chant with us!"], "comment": ["Comment CHANT to join the roar!", "What are we singing?"], "like": ["Likes beat the stadium drum!", "Tap tap — louder!"]}],
    32:["🌴","SUNBREAK KINGPIN","★ BAY CROWN","BAY RICHEST",["BEACH BUM","BOARDWALK KID","PALM SHADE SITTER","COIN FLIPPER","STREET RUNNER","BAY HUSTLER","CREW CAPTAIN","CITY FIXER","BAY BOSS","BAY UNDERBOSS","BAY LEGEND","KINGPIN SUPREME"],{"gift": ["That gift just bought the whole bay block!", "Kingpin energy — thank you!"], "join": ["New face on the boardwalk — welcome!", "Sunbreak Bay is yours to take!"], "comment": ["Comment BAY to claim turf!", "Which street do we buy?"], "like": ["Likes flip the coins!", "Tap tap — bay richest!"]}],
    33:["🍟","COUNTER RUSH CUP","★ GOLDEN TICKET","SHIFT CLEARED",["MENU PEEKER","ORDER CALLER","FRIES SALTER","TRAY CARRIER","COUNTER COOK","ORDER RUNNER","GRILL MASTER","SHIFT CAPTAIN","KITCHEN STAR","COUNTER LEGEND","FLAVOUR BARON","GRAND CHEF"],{"gift": ["That gift just cleared the lunch rush!", "Golden ticket energy — thank you!"], "join": ["New order at the counter — welcome!", "Fries are salting!"], "comment": ["Comment ORDER to call your meal!", "Burger or fries first?"], "like": ["Likes ring the counter bell!", "Tap tap — shift cleared!"]}],
    34:["🎲","LUDO WAR CROWN","★ GOLDEN DICE","HOME FIRST",["PIN PUSHER","DICE SHAKER","SQUARE HOPPER","TEAM CHEERER","DICE ROLLER","PIN HUNTER","BOARD RUNNER","LUDO CAPTAIN","DICE MASTER","BOARD ROYALTY","LUDO LEGEND","ETERNAL ROLLER"],{"gift":["That gift just supercharged the dice!","Huge gift, your team leaps ahead!","Gift received, lucky roll incoming!"],"join":["Welcome to Ludo War, pick your colour!","New player on the board, welcome!"],"comment":["Vote one to four, which pin moves?","Your vote just moved the pin!"],"like":["Likes roll the dice, tap tap tap!","Every like shakes the golden dice!"]}],
    35:["⚖️","BLOCK JURY VERDICT","★ GOLDEN GAVEL","ONE CROWNED",["COURT PEEKER","VOTE CASTER","JURY SEAT WARMER","EVIDENCE HOLDER","JUROR ROOKIE","DEBATE STARTER","VERDICT CALLER","JURY FOREMAN","BLOCK JUDGE","COURT ROYALTY","JURY LEGEND","GRAND JUSTICE"],{"gift": ["That gift just swayed the whole jury!", "Golden gavel energy — thank you!"], "join": ["New juror takes a seat — welcome!", "Court is in session!"], "comment": ["Comment VOTE to judge the block!", "Guilty or innocent?"], "like": ["Likes polish the gavel!", "Tap tap — verdict soon!"]}],
    36:["🪷","LOY KRATHONG STAR","★ RIVER STAR","WISH AFLOAT",["PETAL PICKER","CANDLE LIGHTER","RIVER WATCHER","KRATHONG MAKER","FLOAT LAUNCHER","CURRENT RIDER","LANTERN KEEPER","RIVER LANTERN","MOONLIT SAILOR","KRATHONG ROYAL","RIVER LEGEND","ETERNAL WISH"],{"gift": ["That gift just floated a glowing krathong!", "River star energy — thank you!"], "join": ["New wish maker joins — welcome!", "Light your candle gently!"], "comment": ["Comment FLOAT to launch your krathong!", "What wish did you make?"], "like": ["Likes ripple the river!", "Tap tap — wish afloat!"]}],
    37:["💥","ERROR STORM CLEAR","★ ALL WINDOWS SHUT","DESKTOP SAVED",["POPUP PEEKER","ERROR CLICKER","WINDOW CHASER","BUG SPOTTER","POPUP POPPER","ERROR HUNTER","WINDOW WRANGLER","STORM CALMER","DESKTOP DEFENDER","ERROR LEGEND","SYSTEM SOVEREIGN","GRAND DEBUGGER"],{"gift": ["That gift just closed every error window!", "Desktop saved — thank you!"], "join": ["New popup appears — welcome!", "Click fast, they multiply!"], "comment": ["Comment CLOSE to shut the errors!", "Which window is the virus?"], "like": ["Likes pop the popups!", "Tap tap — storm clearing!"]}],
    38:["🏰","MISSILE WAR VICTORY","★ GOLDEN MISSILE","CASTLE FALLEN",["TAP GUNNER","WALL WATCHER","FUSE LIGHTER","TEAM RECRUIT","MISSILE LOADER","BATTERY CAPTAIN","SALVO CALLER","SIEGE GUNNER","CASTLE BREAKER","MISSILE LEGEND","WAR SOVEREIGN","GRAND ARTILLERIST"],{"gift": ["That gift just launched a golden missile!", "Castle fallen energy — thank you!"], "join": ["New gunner on the wall — welcome!", "Tap to fire!"], "comment": ["Comment FIRE to launch missiles!", "Aim for the gate or tower?"], "like": ["Likes load the batteries!", "Tap tap — salvo incoming!"]}],
    39:["🚋","CITY TRAM ROUTE CUP","★ GOLDEN TICKET STUB","ROUTE COMPLETE",["PLATFORM WAITER","TICKET PUNCHER","BELL RINGER","STOP CALLER","TRAM CONDUCTOR","ROUTE RUNNER","TRACK MASTER","TRAM CAPTAIN","CITY GLIDER","TRAM LEGEND","ROUTE SOVEREIGN","GRAND MOTORMAN"],{"gift": ["That gift just completed the tram route!", "Golden ticket stub — thank you!"], "join": ["New passenger at the stop — welcome!", "Mind the doors!"], "comment": ["Comment RIDE to board the tram!", "Which stop is yours?"], "like": ["Likes ring the tram bell!", "Tap tap — route complete!"]}],
    40:["💖","LOVE STAGE MATCH","★ GOLDEN HEART","PERFECT MATCH",["HEART PEEKER","BLUSH STARTER","CUPID HELPER","DATE WAITER","MATCH ASSISTANT","SPARK STARTER","ROMANCE RUNNER","LOVE CAPTAIN","MATCH MASTER","HEART ROYALTY","LOVE LEGEND","ETERNAL CUPID"],{"gift":["That gift just sent the match meter soaring!","Huge gift, sparks are flying on stage!","Gift received, Cupid is working overtime!"],"join":["Welcome to Love Stage, hearts are open!","New romantic in the audience, welcome!"],"comment":["Comment your best line, win their heart!","That comment made them blush!"],"like":["Likes raise the match meter, tap tap!","Every like is a little heartbeat!"]}],
    41:["⛰️","HILL CLASH CROWN","★ SUMMIT BANNER","HILL TAKEN",["SLOPE SCOUT","ROCK HOPPER","FLAG PLANTER","DUST DODGER","HILL CHARGER","RIDGE FIGHTER","SUMMIT GUARD","CLASH LIEUTENANT","HILL CONQUEROR","PEAK ROYALTY","HILL LEGEND","HILL SOVEREIGN"],{"gift": ["That gift just planted our banner on the summit!", "Hill taken — thank you!"], "join": ["New scout on the slope — welcome!", "Charge the hill!"], "comment": ["Comment CHARGE to take the hill!", "Left flank or right flank?"], "like": ["Likes drum the charge!", "Tap tap — summit ours!"]}],
    42:["🎈","BALLOON BATTLE CUP","★ GOLDEN BALLOON","LAST FLOATING",["BALLOON PEEKER","STRING HOLDER","POP DODGER","AIR PUMPER","BALLOON BOPPER","SKY DRIFTER","POP CAPTAIN","BALLOON ACE","SKY CONQUEROR","BALLOON ROYALTY","BATTLE LEGEND","ETERNAL FLOATER"],{"gift":["That gift just inflated a giant balloon!","Huge gift, you're floating above everyone!","Gift received, balloon armour activated!"],"join":["Welcome, grab a balloon and float up!","New balloon in the sky, welcome!"],"comment":["Comment to bop a rival balloon!","Your comment just dodged a pop!"],"like":["Likes pump more air, tap tap!","Every like lifts you higher!"]}],
    43:["🌌","WORD GALAXY CROWN","★ STAR WORD","GALAXY SPELLED",["LETTER PEEKER","WORD HUMMER","STAR SPELLER","CATEGORY KID","WORD FINDER","LETTER LAUNCHER","GALAXY READER","WORD CAPTAIN","COSMIC SPELLER","WORD ROYALTY","GALAXY LEGEND","GRAND LEXICOGRAPHER"],{"gift": ["That gift just spelled a star word!", "Galaxy energy — thank you!"], "join": ["New letter in orbit — welcome!", "Categories are open!"], "comment": ["Comment a word to light the galaxy!", "What letter starts your word?"], "like": ["Likes twinkle the stars!", "Tap tap — spell faster!"]}],
    44:["🧱","BRICK BOX COMPLETE","★ GOLDEN BRICK","BOX FILLED",["BRICK PEEKER","BLOCK STACKER","BOX OPENER","STUD COUNTER","BRICK BUILDER","BOX FILLER","WALL RAISER","BUILD CAPTAIN","BRICK MASTER","BOX ROYALTY","BUILD LEGEND","GRAND ARCHITECT"],{"gift": ["That gift just filled the brick box!", "Golden brick energy — thank you!"], "join": ["New builder opens a box — welcome!", "Sort the bricks!"], "comment": ["Comment BUILD to stack bricks!", "What are we building?"], "like": ["Likes click the bricks together!", "Tap tap — box complete!"]}],
    45:["🏝️","CHEST COVE TREASURE","★ TOKEN OF COVE","CHEST OPENED",["SAND DIGGER","SHELL COLLECTOR","MAP PEEKER","BEACH COMBER","CHEST SPOTTER","KEY FINDER","COVE EXPLORER","TREASURE HUNTER","CHEST OPENER","COVE ROYALTY","TREASURE LEGEND","PIRATE SOVEREIGN"],{"gift": ["That gift just opened the cove chest!", "Token of the cove — thank you!"], "join": ["New beach comber joins — welcome!", "X marks the spot!"], "comment": ["Comment DIG to find the chest!", "Where is the key buried?"], "like": ["Likes wash the sand away!", "Tap tap — treasure near!"]}],
    46:["🌙","MIDNIGHT MANOR KEY","★ ESCAPE KEY","DOOR UNLOCKED",["CANDLE HOLDER","HALL PEEKER","CREAK LISTENER","SHADOW HUGGER","KEY HUNTER","ROOM SEARCHER","MANOR SNEAKER","ESCAPE CAPTAIN","DOOR UNLOCKER","MANOR SURVIVOR","ESCAPE LEGEND","LORD OF MANOR"],{"gift":["That gift just found a clue in the manor!","Huge gift, a hidden door just creaked open!","Gift received, candlelight pushes back the dark!"],"join":["Welcome to Midnight Manor, stay close!","New survivor in the hall, welcome!"],"comment":["Comment where to search next!","Your comment rattled a locked door!"],"like":["Likes keep the candles lit, tap tap!","Every like scares off the shadows!"]}],
    47:["⚔️","GREAT SIEGE VICTORY","★ CITY BANNER","CITY TAKEN",["CAMP FOLLOWER","STONE CARRIER","LADDER HOLDER","MOAT PEEKER","SIEGE RECRUIT","RAM PUSHER","WALL SCALER","SIEGE CAPTAIN","CITY BREAKER","SIEGE LEGEND","CONQUEROR ROYAL","ETERNAL BESIEGER"],{"gift": ["That gift just breached the city wall!", "City taken — thank you!"], "join": ["New recruit at the siege camp — welcome!", "Push the ram!"], "comment": ["Comment SIEGE to storm the walls!", "Ladders or catapults?"], "like": ["Likes roll the siege towers!", "Tap tap — wall falling!"]}],
    48:["☁️","SKY HOP SAGA CROWN","★ CLOUD CROWN","ISLAND CLEARED",["CLOUD PEEKER","ISLAND HOPPER","BREEZE RIDER","STAR COLLECTOR","SKY BOUNCER","CLOUD SURFER","ISLAND MASTER","HOP CAPTAIN","CLOUD CONQUEROR","CLOUD ROYALTY","SAGA LEGEND","ETERNAL HOPPER"],{"gift": ["That gift just cleared the sky island!", "Cloud crown energy — thank you!"], "join": ["New hopper on a cloud — welcome!", "Bounce carefully!"], "comment": ["Comment HOP to jump islands!", "Which cloud is safe?"], "like": ["Likes puff the clouds!", "Tap tap — island cleared!"]}],
    49:["🎡","RAMWONG FAIR CROWN","★ TEMPLE FAIR STAR","FLOOR FULL",["FAIR WANDERER","SONG REQUESTER","HAND CLAPPER","DANCE PEEKER","RAMWONG ROOKIE","CIRCLE DANCER","FAIR STARTER","DANCE LEADER","TEMPLE FAIR STAR","RAMWONG ROYALTY","FAIR LEGEND","FAIR DANCER ROYAL"],{"gift": ["That gift just filled the Ramwong floor!", "Temple fair star — thank you!"], "join": ["New dancer joins the circle — welcome!", "Hands up, step in time!"], "comment": ["Comment DANCE to join the circle!", "Request your favourite song!"], "like": ["Likes clap the rhythm!", "Tap tap — floor full!"]}],
    50:["👑","CROWN KINGDOM CUP","★ ROYAL CROWN","VILLAGE GROWN",["PEASANT","VILLAGE HELPER","FIELD HAND","MARKET KID","VILLAGER","CRAFTSMAN","VILLAGE ELDER","KNIGHT OF REALM","ROYAL COURTIER","NOBLE OF REALM","KINGDOM LEGEND","ETERNAL SOVEREIGN"],{"gift":["That gift just built a new house in the village!","Huge gift, the kingdom grows richer!","Gift received, rise toward the Royal Court!"],"join":["Welcome villager, the kingdom needs you!","New citizen of the realm, welcome!"],"comment":["Your comment just laid a village stone!","The village heard you, keep building!"],"like":["Likes grow the village, tap tap!","Every like raises another roof!"]}],
    51:["🛡️","ESCORT CARAVAN CUP","★ TREASURE CART","GATE REACHED",["CART PUSHER","ROAD WATCHER","LANTERN BOY","DUST TRAILER","GUARD ROOKIE","BANDIT SPOTTER","CART DEFENDER","CARAVAN CAPTAIN","TREASURE GUARDIAN","ROAD LEGEND","CARAVAN ROYALTY","GRAND ESCORT"],{"gift": ["That gift just guarded the treasure cart!", "Gate reached energy — thank you!"], "join": ["New guard joins the caravan — welcome!", "Eyes on the road!"], "comment": ["Comment GUARD to escort the cart!", "Bandits left or right?"], "like": ["Likes roll the cart wheels!", "Tap tap — gate ahead!"]}],
    52:["🚩","FRONTLINE VICTORY","★ TOWN SQUARE FLAG","SQUARE TAKEN",["SQUARE PEEKER","COMMENT GUNNER","BARRICADE BUILDER","BANNER RUNNER","SOLDIER RECRUIT","FRONTLINE FIGHTER","SQUARE GUARD","LINE CAPTAIN","SQUARE CONQUEROR","FRONTLINE LEGEND","WAR ROYALTY","ETERNAL SOLDIER"],{"gift": ["That gift just took the town square!", "Frontline energy — thank you!"], "join": ["New soldier at the barricade — welcome!", "Hold the square!"], "comment": ["Comment PUSH to advance the line!", "Which street do we take?"], "like": ["Likes raise the flag!", "Tap tap — square ours!"]}],
    53:["💃","NOCHE LATINA CROWN","★ CLUB CROWN","ALL NIGHT LONG",["CLUB PEEKER","SONG VOTER","HIP SWAYER","NEON NIGHT DANCER","SALSA ROOKIE","FLOOR STARTER","SALSA CAPTAIN","CLUB STAR","NOCHE ROYALTY","LATINA LEGEND","DANCE SOVEREIGN","ETERNAL NOCHE"],{"gift": ["That gift just lit up Noche Latina!", "Club crown energy — thank you!"], "join": ["New dancer on the floor — welcome!", "Salsa steps ready!"], "comment": ["Comment SALSA to join the dance!", "Vote for the next song!"], "like": ["Likes shake the maracas!", "Tap tap — all night long!"]}],
    54:["🎨","PAINT WALL PIECE","★ BOLD NAME TAG","WALL CLAIMED",["WALL PEEKER","CAN SHAKER","TAG SCRIBBLER","DUSK WATCHER","SPRAY ROOKIE","NAME PAINTER","STYLE STARTER","WALL MASTER","BOLD TAGGER","GRAFFITI ROYALTY","WALL LEGEND","ETERNAL ARTIST"],{"gift": ["That gift just claimed the whole paint wall!", "Bold name energy — thank you!"], "join": ["New tagger at the wall — welcome!", "Shake that can!"], "comment": ["Comment PAINT to tag the wall!", "What colour is your name?"], "like": ["Likes spray the mist!", "Tap tap — wall claimed!"]}],
    55:["💒","WEDDING CONVOY CUP","★ PETAL SHOWER","AT RECEPTION",["PETAL TOSSER","HONK STARTER","RIBBON STYLIST","CAR DECORATOR","CONVOY JOINER","PETAL THROWER","HONK CAPTAIN","CONVOY LEADER","RECEPTION STAR","WEDDING ROYALTY","CONVOY LEGEND","GRAND CELEBRANT"],{"gift": ["That gift just showered the convoy in petals!", "Reception energy — thank you!"], "join": ["New car joins the convoy — welcome!", "Honk for the couple!"], "comment": ["Comment HONK to celebrate!", "Petals or confetti?"], "like": ["Likes toot the horns!", "Tap tap — convoy rolling!"]}],
    56:["🕊️","LAST FAREWELL DOVE","★ LIT CANDLE","DOVES RELEASED",["QUIET MOURNER","VIGIL KEEPER","FLOWER LAYER","DOVE WATCHER","VIGIL LIGHTER","TRIBUTE KEEPER","MEMORY GUARDIAN","FAREWELL GUIDE","DOVE RELEASER","TRIBUTE ROYALTY","FAREWELL LEGEND","ETERNAL REMEMBRANCE"],{"gift": ["That gift lit a candle for the farewell.", "Doves released — thank you, gently."], "join": ["You are welcome here, take your time.", "A quiet place to remember."], "comment": ["Comment a name to light a candle.", "Share a memory with us."], "like": ["Likes keep the candles glowing.", "Tap gently — we remember."]}],
    57:["🎸","LIVE CONCERT ENCORE","★ GOLDEN MIC","ENCORE WON",["CROWD PEEKER","HAND WAVER","CHORUS SINGER","LIGHT HOLDER","CROWD SINGER","HYPE STARTER","ENCORE CALLER","FRONT ROW STAR","CONCERT ROYALTY","ENCORE LEGEND","HYPE SOVEREIGN","ETERNAL HEADLINER"],{"gift":["That gift just cranked the hype to max!","Huge gift, encore energy is building!","Gift received, the band plays louder!"],"join":["Welcome to the concert, join the crowd!","New fan in the front row, welcome!"],"comment":["Comment your song request, sing along!","Your comment just raised the hype!"],"like":["Likes fuel the encore meter, tap tap!","Every like is a drumbeat!"]}],
    58:["🐱","POP-UP CAFE CUP","★ GOLDEN LATTE","CAFE GROWN",["DOOR PEEKER","MENU READER","CAT PETTER","TABLE SITTER","LATTE ORDERER","CAT FRIEND","CAFE HELPER","HEAD BARISTA","CAFE STAR","CAT ROYALTY","CAFE LEGEND","GRAND HEAD BARISTA"],{"gift":["That gift just bought lattes for the whole cafe!","Huge gift, a new cat just moved in!","Gift received, the cafe just grew bigger!"],"join":["Welcome in, take a seat, cats are waiting!","New guest at the cafe, welcome!"],"comment":["Comment your order, latte coming up!","Your comment just petted a cat!"],"like":["Likes warm the milk, tap tap!","Every like makes the cats purr!"]}],
    59:["🪕","SIRA GECESI CROWN","★ URFA TEA GLASS","HALAY COMPLETE",["TEA SIPPER","GUEST ARRIVER","SAZ LISTENER","EVENING PEEKER","HALAY JOINER","TEA POURER","SONG KEEPER","EVENING HOST","URFA STAR","SIRA ROYALTY","EVENING LEGEND","ETERNAL HOST"],{"gift": ["That gift just poured tea for the whole evening!", "Urfa star energy — thank you!"], "join": ["New guest at Sira Gecesi — welcome!", "Tea is hot, saz is playing!"], "comment": ["Comment HALAY to join the dance!", "Request an evening song!"], "like": ["Likes clink the tea glasses!", "Tap tap — halay complete!"]}],
    60:["🛕","PAGODA BUILDER CUP","★ GOLDEN CHEDI","CHEDI COMPLETE",["BRICK PORTER","GOLD LEAF HOLDER","TEAM JOINER","SCAFFOLD PEEKER","PAGODA BUILDER","GOLD GILDER","TIER RAISER","BUILD LEADER","CHEDI MASTER","PAGODA ROYALTY","BUILDER LEGEND","GRAND BUILDER"],{"gift": ["That gift just gilded the golden chedi!", "Pagoda complete — thank you!"], "join": ["New builder on the scaffold — welcome!", "Pass the gold leaf!"], "comment": ["Comment BUILD to raise the pagoda!", "Which tier next?"], "like": ["Likes shine the gold!", "Tap tap — chedi rising!"]}],
    61:["🌍","COUNTRY RUMBLE ROYAL","★ WORLD RUMBLE BELT","RUMBLE ROYAL",["STANDARD WAVER","MAP PIN","BORDER GUARD","ANTHEM SINGER","CONTINENT CAPTAIN","CAPITAL CRUSHER","ATLAS TITAN","HEMISPHERE HERO","PLANET PUNCHER","GLOBE OVERLORD","WORLD CHAMPION","EARTH EMPEROR"],{"gift": ["That gift just conquered a continent!", "World rumble energy — thank you!"], "join": ["New flag on the map — welcome!", "Pick your country!"], "comment": ["Comment your country to rumble!", "Who rules the map tonight?"], "like": ["Likes shake the globe!", "Tap tap — rumble royal!"]}],
    62:["🏁","FLAG STAMPEDE STAR","★ STAMPEDE BANNER","FLAG RUSH",["FLAG BEARER","POLE CLIMBER","COLOR RUNNER","BANNER WAVER","STAMPEDE SCOUT","HERALD OF FLAGS","VEXILLUM KNIGHT","STANDARD CAPTAIN","BANNERLORD","FLAGSTORM RIDER","EMBLEM EMPEROR","STAMPEDE SOVEREIGN"],{"gift":["That gift just raised our banner higher!","Flags up — somebody believes in the stampede!","Huge gift! The whole parade turns for you!"],"join":["New flag in the stampede — welcome!","Grab a banner and run with us!"],"comment":["Comment your flag, let's see your colors!","Which flag are you repping today?"],"like":["Likes make the banners flap faster!","Tap tap — keep the stampede moving!"]}],
    63:["🚂","DOOMSDAY CONDUCTOR","★ LAST TRAIN TICKET","END OF LINE",["PLATFORM GHOST","TICKET STAMPER","COAL SHOVELER","SIGNAL KEEPER","BRAKE OPERATOR","LAST PASSENGER","FIREBOX STOKER","DOOMSDAY DRIVER","APOCALYPSE ENGINEER","FINAL STATIONMASTER","ENDTIMES CONDUCTOR","LAST TRAIN LEGEND"],{"gift": ["That gift just stoked the last train's firebox!", "End of line energy — thank you!"], "join": ["New passenger boards — welcome!", "Tickets ready, last train!"], "comment": ["Comment BOARD before the end!", "Which station is last?"], "like": ["Likes shovel the coal!", "Tap tap — train rolling!"]}],
    64:["📿","BEAD CHARM ARTISAN","★ LUCKY BEAD STRAND","CHARMED",["THREAD STARTER","BEAD SORTER","KNOT TIER","COLOR PICKER","PATTERN WEAVER","CHARM POLISHER","BRACELET MAKER","AMULET CRAFTER","TALISMAN SMITH","ROSARY MASTER","LUCK WEAVER","CHARM SOVEREIGN"],{"gift": ["That gift just strung a lucky bead charm!", "Charmed — thank you!"], "join": ["New bead sorter joins — welcome!", "Pick your colours!"], "comment": ["Comment BEAD to add a charm!", "What pattern are we making?"], "like": ["Likes polish the beads!", "Tap tap — charm complete!"]}],
    65:["🐍","SNAKE DUEL CHAMPION","★ GOLDEN FANG TROPHY","FANG FIGHT",["EGG WARMER","SCALE SHINER","HISS ROOKIE","COIL SPRINGER","VENOM APPRENTICE","STRIKE ARTIST","SHED SKIN SAGE","CONSTRICTOR","FANG MASTER","PYTHON PRINCE","COBRA KING","APEX SERPENT"],{"gift":["That gift made my snake grow fangs!","Venom incoming — thank you for the strike!","Massive gift! The duel just turned deadly!"],"join":["A new snake slithers into the duel!","Welcome — pick your serpent and hiss!"],"comment":["Comment SNAKE to join the duel!","Left snake or right snake — choose!"],"like":["Likes sharpen our fangs!","Tap to make us strike faster!"]}],
    66:["💃","HORON CIRCLE LEADER","★ FLOWER CROWN HONOR","DANCE CIRCLE",["FOOT TAPPER","RHYTHM CLAPPER","CIRCLE JOINER","STEP LEARNER","TEMPO KEEPER","SHOULDER SHIMMY","KEMENCE PLAYER","HORON DANCER","WEDDING GUEST","GOLD RAIN ROYAL","CIRCLE CAPTAIN","HORON LEGEND"],{"gift": ["That gift just spun the Horon circle faster!", "Flower crown energy — thank you!"], "join": ["New Horon dancer joins — welcome!", "Shoulders ready!"], "comment": ["Comment HORON to join the dance!", "Faster tempo, yes?"], "like": ["Likes clap the kemence rhythm!", "Tap tap — circle spinning!"]}],
    67:["🎨","SPRAY WALL LEGEND","★ GOLDEN SPRAY CAN","FRESH PAINT",["TAG ROOKIE","CAP SHAKER","LINE TESTER","STENCIL HOLDER","COLOR MIXER","WALL WALKER","THROW-UP ARTIST","PIECE PAINTER","BURNER BOSS","MURAL MASTER","KING OF WALLS","SPRAY SOVEREIGN"],{"gift":["That gift just bought a fresh gold can!","New colors unlocked — thank you, artist!","Huge gift! This wall is about to be a masterpiece!"],"join":["Fresh artist at the wall — welcome!","Grab a can and make your mark!"],"comment":["Comment a color for the next piece!","What should we spray next?"],"like":["Likes shake the cans for us!","Tap tap — more paint, more wall!"]}],
    68:["🍽️","DISH PANIC HERO","★ GOLDEN SPONGE AWARD","SUDS SAVIOR",["PLATE STACKER","FORK FINDER","SOAP SQUIRTER","RINSE RUNNER","GREASE FIGHTER","BUBBLE WRANGLER","SINK CAPTAIN","SPONGE KNIGHT","DISHWASHER ACE","PAN SCRUBBER PRO","KITCHEN SAVIOR","DISH PANIC LEGEND"],{"gift": ["That gift just cleared the dish panic!", "Golden sponge energy — thank you!"], "join": ["New plate in the sink — welcome!", "Suds up!"], "comment": ["Comment WASH to scrub dishes!", "Greasiest pan first?"], "like": ["Likes bubble the sink!", "Tap tap — suds savior!"]}],
    69:["🏜️","DUNE DERBY WINNER","★ DESERT ROSE CUP","SAND STORM",["SAND SCOUT","CAMEL HANDLER","OASIS FINDER","DUNE CLIMBER","MIRAGE CHASER","CARAVAN RIDER","SAND SURFER","DERBY DRIVER","DESERT FOX","SIROCCO RACER","SULTAN OF SAND","DUNE EMPEROR"],{"gift": ["That gift just won the dune derby heat!", "Desert rose energy — thank you!"], "join": ["New racer on the sand — welcome!", "Camels ready!"], "comment": ["Comment RACE to join the derby!", "Oasis stop or full send?"], "like": ["Likes kick up sand!", "Tap tap — dune storm!"]}],
    70:["🎣","FISHING POND MASTER","★ GOLDEN KOI PRIZE","BIG CATCH",["WORM DIGGER","BOBBER WATCHER","CAST ROOKIE","REED WHISPERER","BAIT MASTER","NET HANDLER","POND RANGER","TROUT TAMER","CATFISH HUNTER","KOI KEEPER","ANGLER SUPREME","POND LEGEND"],{"gift":["That gift just splashed the whole pond!","Golden bait deployed — thank you!","Huge gift! Something big is circling below!"],"join":["New angler on the dock — welcome!","Grab a rod, the koi are biting!"],"comment":["Comment FISH to cast your line!","What do you think is in this pond?"],"like":["Likes make the bobber dance!","Tap to lure the big one closer!"]}],
    71:["🧪","SLIME LAB GENIUS","★ RAINBOW SLIME JAR","OOZE BOSS",["GOO STIRRER","GLITTER SPRINKLER","BORAX MEASURER","BUBBLE POPPER","STRETCH TESTER","COLOR CHEMIST","SLIME WHISPERER","OOZE ENGINEER","JELLY ARCHITECT","MAD SCIENTIST","SLIME OVERLORD","GRAND ALCHEMIST"],{"gift": ["That gift just mixed rainbow slime!", "Ooze boss energy — thank you!"], "join": ["New goo stirrer joins — welcome!", "Glitter ready!"], "comment": ["Comment SLIME to mix a batch!", "What colour slime next?"], "like": ["Likes stretch the slime!", "Tap tap — ooze rising!"]}],
    72:["🛂","BORDER CHIEF","★ VIP LANE PASSPORT","STAMPED IN",["QUEUE MARSHAL","FORM CHECKER","PHOTO MATCHER","LUGGAGE SEARCHER","STAMP OFFICER","LANE CONTROLLER","CUSTOMS AGENT","VISA EXAMINER","WANTED BOARD ACE","VIP GATEKEEPER","BORDER COMMANDER","GRAND INSPECTOR"],{"gift": ["That gift just opened the VIP lane!", "Stamped in — thank you!"], "join": ["New traveller in the queue — welcome!", "Passport ready!"], "comment": ["Comment STAMP to cross the border!", "Papers in order?"], "like": ["Likes ink the stamp pad!", "Tap tap — lane moving!"]}],
    73:["☣️","TOXIC SURVIVOR","★ HAZMAT HERO MEDAL","NO SPLASH",["BLOCK HOPPER","PUDDLE DODGER","FUME SNIFFER","GLOVE WEARER","MONSTER BAITER","CAGE RATTLER","ACID DANCER","SLUDGE SURFER","HAZMAT RUNNER","TOXIN TAMER","COURSE CLEAR ACE","TOXIC LEGEND"],{"gift": ["That gift just cleared the toxic course!", "No splash energy — thank you!"], "join": ["New survivor hops in — welcome!", "Mind the green puddles!"], "comment": ["Comment HOP to dodge the toxic!", "Which block is safe?"], "like": ["Likes bubble the sludge!", "Tap tap — stay clean!"]}],
    74:["📻","SLOW RADIO MUSE","★ PORTRAIT OF NIGHT","ON AIR",["STATIC TUNER","VINYL FLIPPER","CANDLE GLOWER","DEDICATION READER","EASEL KEEPER","CHARCOAL SKETCHER","DIAL KEEPER","PORTRAIT SITTER","NIGHT DJ","SLOW SONG SAGE","STUDIO MUSE","RADIO LEGEND"],{"gift":["Your portrait just joined the easel queue.","A gift, a dedication, a slow song — thank you.","That gift gets the portrait of the night treatment."],"join":["Welcome to slow radio, stay a while.","Pull up a chair, the vinyl is warm."],"comment":["Comment 'for' plus a name to dedicate a song.","Tell me who tonight's portrait is for."],"like":["Likes keep the signal clear and cozy.","Tap gently — we're in no hurry here."]}],
    75:["🗂️","MICRO MANAGER BOSS","★ GOLDEN CLIPBOARD","PER MY EMAIL",["INBOX ZERO HERO","MEETING NOTE TAKER","DEADLINE NAGGER","CC EVERYONE","SYNERGY SPEAKER","STATUS REPORT PRO","CUBICLE CAPTAIN","PERFORMANCE REVIEWER","TASK DELEGATOR","CORNER OFFICE BOSS","EXECUTIVE OVERLORD","CEO OF EVERYTHING"],{"gift": ["That gift just CC'd the whole office!", "Per my email — thank you!"], "join": ["New hire in the cubicle — welcome!", "Status report due!"], "comment": ["Comment SYNERGY to impress the boss!", "Meeting or email?"], "like": ["Likes fill the inbox!", "Tap tap — deadline met!"]}],
    76:["🛕","TEMPLE BLESSING VIP","★ LOTUS BLESSING SEAL","BLESSED",["INCENSE LIGHTER","BELL CHIMER","OFFERING BEARER","PETAL SCATTERER","CANDLE KEEPER","CHANT JOINER","MONK'S HELPER","MERIT MAKER","BLESSING RECEIVER","TEMPLE GUARDIAN","KARMA MASTER","ENLIGHTENED ONE"],{"gift": ["That gift just earned a temple blessing!", "Lotus seal energy — thank you!"], "join": ["New merit maker joins — welcome!", "Incense is lit!"], "comment": ["Comment BLESS to receive merit!", "Ring the temple bell?"], "like": ["Likes scatter the petals!", "Tap gently — blessed!"]}],
    77:["🔴","MARS LEGION GENERAL","★ RED PLANET MEDAL","MARS CONQUERED",["DUST SCOUT","ROVER DRIVER","OXYGEN CHECKER","CRATER CLIMBER","REGOLITH MINER","HABITAT BUILDER","LEGION RECRUIT","PHOBOS RANGER","OLYMPUS CLIMBER","MARS COLONEL","RED PLANET RULER","LEGION IMPERATOR"],{"gift": ["That gift just conquered a Mars crater!", "Red planet energy — thank you!"], "join": ["New legion recruit lands — welcome!", "Oxygen check!"], "comment": ["Comment MARS to join the legion!", "Which crater do we take?"], "like": ["Likes spin the rovers!", "Tap tap — Mars ours!"]}],
    78:["🧟","ZOMBIE LAWN SAVIOR","★ GOLDEN LAWNMOWER","LAWN DEFENDED",["SEED SCATTERER","HOSE GUARDIAN","WEED PULLER","GNOME GUARD","SPRINKLER TECH","HEDGE TRIMMER","PEA SHOOTER","SUNFLOWER KEEPER","GRAVE WATCHER","ZOMBIE STOPPER","LAWN GENERAL","YARD SOVEREIGN"],{"gift":["That gift just planted a whole defense row!","Sunflowers up — thank you, lawn hero!","Huge gift! The zombies are turning back!"],"join":["New neighbor defending the lawn — welcome!","Grab a seed packet and plant with us!"],"comment":["Comment PLANT to defend the lawn!","Which row needs help first?"],"like":["Likes water the sunflowers!","Tap tap — grow, little defenders!"]}],
    79:["👑","THRONE THIEF ROYAL","★ STOLEN CROWN JEWEL","CROWN SNATCHED",["SERVANT SPY","CURTAIN HIDER","KEY COPIER","GUARD DISTRACTER","TAPESTRY CLIMBER","JEWEL POCKETEER","THRONE WARMER","CROWN POLISHER","PALACE PHANTOM","REGENT USURPER","SHADOW MONARCH","THRONE THIEF KING"],{"gift": ["That gift just snatched the crown jewel!", "Throne thief energy — thank you!"], "join": ["New spy in the palace — welcome!", "Hide behind the tapestry!"], "comment": ["Comment STEAL to grab the crown!", "Guards left or right?"], "like": ["Likes polish the crown!", "Tap quietly — throne ours!"]}],
    80:["🥢","STICK BRAWL CHAMP","★ GOLDEN STICK BELT","STICK FIGHT",["TWIG SWINGER","DOODLE FIGHTER","INK SPLATTER","SKETCH BOXER","STICK DODGER","LIMB FLAILER","CARTOON BRAWLER","FRAME FIGHTER","ANIMATOR'S ACE","STICK SENSEI","BRAWL BARON","STICK FIGURE KING"],{"gift": ["That gift just landed a stick knockout!", "Golden stick energy — thank you!"], "join": ["New stick fighter doodles in — welcome!", "Limbs ready!"], "comment": ["Comment BRAWL to join the fight!", "Jab or uppercut?"], "like": ["Likes animate the frames!", "Tap tap — stick fight!"]}],
    81:["🌙","MOON SWEEP CAPTAIN","★ LUNAR DUST TROPHY","MOON CLEAN",["CRATER SWEEPER","DUST COLLECTOR","BOOT PRINT ERASER","ROVER POLISHER","STAR SORTER","GRAVITY HOPPER","ROBOT WRANGLER","BLACK HOLE TAMER","LUNAR JANITOR","MOON BASE CHIEF","ORBIT OVERLORD","MOON SWEEP LEGEND"],{"gift": ["That gift just swept a whole moon crater!", "Lunar dust energy — thank you!"], "join": ["New sweeper on the moon — welcome!", "Low gravity, big hops!"], "comment": ["Comment SWEEP to clean the moon!", "Which crater is dustiest?"], "like": ["Likes float the dust away!", "Tap tap — moon clean!"]}],
    82:["🥊","PUNCH BATTLE KING","★ GOLDEN GLOVE BELT","KNOCKOUT",["JAB ROOKIE","BAG HOLDER","FOOTWORK KID","UPPERCUT ARTIST","COMBO BUILDER","RING CORNERMAN","SPARRING STAR","HOOK MASTER","KNOCKOUT PUNCHER","TITLE CONTENDER","HEAVYWEIGHT HERO","PUNCH BATTLE LEGEND"],{"gift": ["That gift just landed a knockout punch!", "Golden glove energy — thank you!"], "join": ["New boxer in the ring — welcome!", "Guard up!"], "comment": ["Comment PUNCH to throw hands!", "Jab or hook?"], "like": ["Likes ring the bell!", "Tap tap — knockout soon!"]}],
    83:["🎙️","TALKING HOST STAR","★ GOLDEN MICROPHONE","NOVA APPROVED",["CHAT GREETER","QUESTION ASKER","HYPE BUILDER","QUEUE JUMPER","TOP TALKER","HOT TAKE GIVER","CALL-IN REGULAR","STUDIO GUEST","CO-HOST MATERIAL","PRIME TIME STAR","TALK SHOW ROYALTY","NOVA'S FAVORITE"],{"gift":["Nova noticed that gift, and Nova approves!","That gift just bought you the hot seat!","Huge gift! You're Nova's favorite talker now!"],"join":["Welcome in — Nova reads every comment!","New voice in the studio, say hi to Nova!"],"comment":["Comment anything — Nova answers out loud!","Ask Nova your spiciest question!"],"like":["Likes turn up Nova's hype meter!","Tap tap — keep Nova talking!"]}],
    84:["🏰","TOWER BATTLE LORD","★ SKYLINE CROWN","TOWER FALLEN",["BRICK STACKER","MORTAR MIXER","SCAFFOLD CLIMBER","CATAPULT LOADER","WALL REPAIRER","BANNER RAISER","SIEGE ENGINEER","TOWER ARCHER","KEEP DEFENDER","CASTLE CRACKER","SKYLINE RULER","TOWER BATTLE KING"],{"gift":["That gift just raised our tower a floor!","Catapult loaded — thank you, siege lord!","Huge gift! Their walls are crumbling!"],"join":["New builder on the tower — welcome!","Pick a side and start stacking!"],"comment":["Comment LEFT or RIGHT to pick your tower!","Whose tower falls first tonight?"],"like":["Likes speed up the builders!","Tap to reinforce the walls!"]}],
    85:["🍈","MELON BURST MASTER","★ GOLDEN MELON SLICE","SPLAT",["SEED SPITTER","RIND KNOCKER","MELON ROLLER","JUICE CATCHER","SLICE SERVER","PRESSURE PUMPER","BURST WATCHER","SPLAT SURVIVOR","MELON SNIPER","FRUIT FESTIVAL STAR","BURST BARON","MELON MONARCH"],{"gift": ["That gift just burst the biggest melon!", "Splat energy — thank you!"], "join": ["New melon roller joins — welcome!", "Stand back from the splat!"], "comment": ["Comment BURST to pop the melon!", "How much pressure left?"], "like": ["Likes pump the melon!", "Tap tap — splat incoming!"]}],
    86:["🪩","BLOCK DISCO STAR","★ MIRROR BALL TROPHY","DISCO FEVER",["BLOCK SHUFFLER","PIXEL DANCER","GLITTER STEPPER","BEAT COUNTER","FLOOR SLIDER","NEON SPINNER","DISCO DUCK","BOOGIE BLOCK","FUNKY FLOOR ACE","MIRROR BALL ROYAL","DANCEFLOOR LEGEND","DISCO SOVEREIGN"],{"gift": ["That gift just lit the mirror ball!", "Disco fever — thank you!"], "join": ["New block on the dancefloor — welcome!", "Glitter steps ready!"], "comment": ["Comment DISCO to join the floor!", "Vote the next track!"], "like": ["Likes spin the mirror ball!", "Tap tap — boogie!"]}],
    87:["⏳","SAND BREAKER ACE","★ GLASS SHARD CROWN","SHATTERED",["GRAIN COUNTER","DUNE POKER","CASTLE BUILDER","SHORE WATCHER","SHELL GATHERER","SAND SCULPTOR","BREAKER ROOKIE","GLASS FORGER","SHARD JUGGLER","DESERT SHATTERER","HOURGLASS MASTER","SAND BREAKER KING"],{"gift": ["That gift just shattered the sand glass!", "Glass shard energy — thank you!"], "join": ["New grain counter joins — welcome!", "Mind the shards!"], "comment": ["Comment BREAK to shatter sand!", "Castle or sculpture?"], "like": ["Likes pour the hourglass!", "Tap tap — shattered!"]}],
    88:["🏘️","VIEWER TOWN MAYOR","★ GOLDEN TOWN KEY","TOWN FOUNDER",["PLOT CLAIMER","FENCE PAINTER","STREET LAMPLIGHTER","BAKERY HELPER","PARK PLANTER","TOWN CRIER","HOUSE BUILDER","MARKET STALL STAR","NEIGHBORHOOD HERO","DEPUTY MAYOR","TOWN MAYOR","VIEWER TOWN LEGEND"],{"gift":["That gift just built a new street in town!","A whole house, from you — thank you, founder!","Huge gift! You're practically the mayor now!"],"join":["Welcome to viewer town — claim your plot!","New neighbor just moved in!"],"comment":["Comment your name to get a house!","What should our town build next?"],"like":["Likes light the street lamps!","Tap tap — grow the town!"]}],
    89:["🌐","WORLD CONQUEST CZAR","★ GLOBAL EMPIRE SEAL","WORLD TAKEN",["MAP READER","FLAG RAISER","TREATY SIGNER","BORDER MOVER","ALLIANCE MAKER","FLEET ADMIRAL","CONTINENT TAKER","EMPIRE FOUNDER","GLOBAL STRATEGIST","WORLD RULER","PLANETARY CZAR","CONQUEST LEGEND"],{"gift": ["That gift just took another continent!", "World taken energy — thank you!"], "join": ["New strategist at the map — welcome!", "Plant your flag!"], "comment": ["Comment your country to conquer!", "Alliance or invasion?"], "like": ["Likes move the fleets!", "Tap tap — empire growing!"]}],
    90:["☁️","SKY TOWER CLIMBER","★ CLOUD TOP TROPHY","ABOVE CLOUDS",["LADDER KEEPER","ROPE CLIMBER","WIND DODGER","CLOUD HOPPER","BALLOON RIDER","FLOOR STACKER","SKY BRIDGE BUILDER","STORM SURFER","SUMMIT SEEKER","CLOUD STRIDER","SKY TOWER MASTER","HEAVEN CLIMBER"],{"gift": ["That gift just stacked us above the clouds!", "Sky tower energy — thank you!"], "join": ["New climber on the ladder — welcome!", "Don't look down, climber!"], "comment": ["Comment CLIMB to stack higher!", "Which floor next?"], "like": ["Likes puff the clouds below!", "Tap tap — above clouds!"]}],
    91:["🧠","AI QUIZ SHOW ACE","★ GOLDEN BUZZER AWARD","FINAL ANSWER",["BUZZER TAPER","TRIVIA ROOKIE","HINT TAKER","LIFELINE USER","STREAK STARTER","CATEGORY PICKER","BRAIN TEASER PRO","LIGHTNING ROUNDER","QUIZ FINALIST","CHAMPION OF MINDS","GRAND QUIZMASTER","AI QUIZ LEGEND"],{"gift":["That gift just bought a lifeline!","Bonus points incoming — thank you, brain!","Huge gift! Final answer energy!"],"join":["New contestant in the quiz — welcome!","Buzzers ready, brains on!"],"comment":["Comment your answer before time runs out!","A, B, C or D — lock it in!"],"like":["Likes charge the buzzer!","Tap for a hint from the AI!"]}],
    92:["🛹","ROOF SKATER PRO","★ GOLDEN SKATEBOARD","ROOFTOP KING",["CURB HOPPER","WAX APPLIER","OLLIE LEARNER","RAIL GRINDER","ROOF RUNNER","CHIMNEY DODGER","SKYLINE SKATER","HALFPIPE HERO","TRICK MASTER","ROOFTOP REBEL","SKATE SOVEREIGN","ROOF SKATER LEGEND"],{"gift": ["That gift just landed a rooftop trick!", "Golden skateboard energy — thank you!"], "join": ["New skater on the roof — welcome!", "Wax the rail!"], "comment": ["Comment SKATE to drop in!", "Ollie or grind?"], "like": ["Likes spin the skate wheels!", "Tap tap — rooftop king!"]}],
    93:["🌀","HELIX DUEL CHAMPION","★ SPIRAL TOWER CROWN","BASE REACHED",["SIDE PICKER","BALL DROPPER","FLOOR STEALER","SPIRAL RIDER","TOWER DEFENDER","RESET BUTTONER","HELIX RACER","GRAVITY GAMBLER","DUEL FINALIST","SPIRAL STRATEGIST","HELIX OVERLORD","DUEL LEGEND"],{"gift": ["That gift just reset the helix tower!", "Spiral crown energy — thank you!"], "join": ["New duelist picks a side — welcome!", "Drop the ball!"], "comment": ["Comment DROP to race the helix!", "Left spiral or right?"], "like": ["Likes spin the tower!", "Tap tap — base reached!"]}],
    94:["✈️","SKY PILOT CAPTAIN","★ GOLDEN WINGS BADGE","CLEARED SKIES",["RUNWAY RACER","PROP SPINNER","CLOUD DODGER","TAILWIND RIDER","LOOP LEARNER","STORM NAVIGATOR","FORMATION FLYER","BARREL ROLL ACE","SKY COMMANDER","ACE OF ACES","STRATOSPHERE STAR","SKY PILOT LEGEND"],{"gift": ["That gift just cleared the skies!", "Golden wings energy — thank you!"], "join": ["New pilot on the runway — welcome!", "Prop spinning!"], "comment": ["Comment FLY to take off!", "Loop or barrel roll?"], "like": ["Likes spin the propeller!", "Tap tap — cleared skies!"]}],
    95:["🧱","WALL BREAKER BOSS","★ GOLDEN SLEDGEHAMMER","WALL DOWN",["BRICK TAPPER","CRACK FINDER","DUST SHAKER","HAMMER SWINGER","MORTAR CRUMBLER","BREACH MAKER","WALL CLIMBER","DEMOLITION PRO","RUBBLE RULER","FORTRESS BREAKER","SIEGE HAMMER HERO","WALL BREAKER LEGEND"],{"gift":["That gift just cracked the wall wide open!","Sledgehammer upgraded — thank you!","Huge gift! The whole wall is shaking!"],"join":["New breaker on the crew — welcome!","Grab a hammer, mind the dust!"],"comment":["Comment SMASH to swing with us!","Where should we hit next?"],"like":["Likes loosen the bricks!","Tap tap — crack by crack!"]}],
    96:["⚽","FOOTBALL CUP HERO","★ CHAMPIONS CUP LIFT","CUP WINNER",["BALL BOY","BOOT LACER","WARM-UP RUNNER","CORNER TAKER","MIDFIELD ENGINE","STRIKER SUB","PENALTY HERO","CUP FINALIST","GOLDEN BOOT STAR","TEAM CAPTAIN","CUP LIFTER","FOOTBALL LEGEND"],{"gift": ["That gift just lifted the champions cup!", "Cup winner energy — thank you!"], "join": ["New fan in the stadium — welcome!", "Boots laced!"], "comment": ["Comment GOAL to cheer the team!", "Who scores next?"], "like": ["Likes wave the scarves!", "Tap tap — cup ours!"]}],
    97:["🌾","HAYSTACK FINDER","★ GOLDEN NEEDLE PRIZE","FOUND IT",["STRAW SIFTER","HAY TOSSER","BARN SEARCHER","MAGNET WAVER","CLUE FOLLOWER","STACK CLIMBER","NEEDLE SPOTTER","HINT MASTER","EAGLE EYE","HAYSTACK HERO","FINDER SUPREME","NEEDLE LEGEND"],{"gift": ["That gift just found the golden needle!", "Found it energy — thank you!"], "join": ["New searcher in the barn — welcome!", "Sift the straw!"], "comment": ["Comment SEARCH the haystack!", "Which stack hides it?"], "like": ["Likes toss the hay!", "Tap tap — needle near!"]}],
    98:["💪","PUSH BATTLE CHAMP","★ SUMO PUSH TROPHY","PUSHED OUT",["SHOULDER BUMPER","STANCE SETTER","GRIP FIGHTER","EDGE DANCER","PUSH ROOKIE","SUMO STOMPER","RING CONTROLLER","SHOVE MASTER","BALANCE BREAKER","PUSH FINALIST","RING OUT KING","PUSH BATTLE LEGEND"],{"gift": ["That gift just pushed them out of the ring!", "Sumo push energy — thank you!"], "join": ["New pusher sets a stance — welcome!", "Grip strong!"], "comment": ["Comment PUSH to shove!", "Edge dance or full shove?"], "like": ["Likes stomp the ring!", "Tap tap — pushed out!"]}],
    99:["🥅","PENALTY KICK KING","★ GOLDEN BOOT SPOT","TOP BIN",["SPOT PLACER","RUN-UP ROOKIE","KEEPER READER","CORNER PICKER","NERVE HOLDER","CHIP SHOT ARTIST","TOP BIN SNIPER","SHOOTOUT STAR","SUDDEN DEATH HERO","PENALTY MASTER","SPOT KICK ROYALTY","PENALTY LEGEND"],{"gift": ["That gift just scored top bin!", "Penalty king energy — thank you!"], "join": ["New taker at the spot — welcome!", "Nerves of steel!"], "comment": ["Comment SHOOT to take the penalty!", "Left corner or right?"], "like": ["Likes hush the crowd!", "Tap tap — top bin!"]}],
    100:["🏥","SILENT WARD ESCAPEE","★ ASYLUM ESCAPE KEY","ESCAPED",["WHISPER LISTENER","DOOR LISTENER","HALLWAY CREEPER","FLASHLIGHT HOLDER","VOTE CALLER","MASK DODGER","WARD WANDERER","KEY SEEKER","KILLER EVADER","PARTY LEADER","DAWN SURVIVOR","SILENT WARD LEGEND"],{"gift":["That gift just woke something in the ward.","He heard that. Thank you — and run.","Huge gift! The hunt has begun!"],"join":["New soul in the silent ward — stay quiet.","Welcome to the party. Type ESCAPE."],"comment":["Vote LEFT or RIGHT, quickly.","Comment ESCAPE to join the party."],"like":["Likes flicker the flashlight.","Tap softly — he listens for noise."]}],
    101:["🏎️","GRAND PRIX WINNER","★ CHECKERED FLAG CUP","POLE POSITION",["PIT CREW ROOKIE","TIRE CHANGER","FUEL RUNNER","GRID STARTER","APEX HUNTER","DRS RACER","PIT STOP ACE","LAP RECORD HOLDER","PODIUM FINISHER","RACE WINNER","GRAND PRIX CHAMPION","SPEED LEGEND"],{"gift": ["That gift just took pole position!", "Grand prix energy — thank you!"], "join": ["New driver on the grid — welcome!", "Lights out soon!"], "comment": ["Comment RACE to join the prix!", "Pit stop or push?"], "like": ["Likes rev the engines!", "Tap tap — checkered flag!"]}],
    102:["🏃","CROWD RACE WINNER","★ MOB RACE MEDAL","FIRST HOME",["START LINE SHUFFLER","ELBOW DODGER","PACK RUNNER","WATER CUP GRABBER","PACE SETTER","BREAKAWAY RUNNER","SPRINT FINISHER","PHOTO FINISH STAR","CROWD FAVORITE","RACE LEADER","MARATHON MOB KING","CROWD RACE LEGEND"],{"gift": ["That gift just broke away from the crowd!", "Mob race energy — thank you!"], "join": ["New runner in the pack — welcome!", "Elbows in!"], "comment": ["Comment RUN to join the mob!", "Sprint finish ready?"], "like": ["Likes cheer the pack!", "Tap tap — first home!"]}],
    103:["⭕","CIRCLE CLASH CHAMP","★ GOLDEN RING TROPHY","LAST IN RING",["RING STEPPER","EDGE BALANCER","SHOVE DODGER","CENTER HOLDER","CIRCLE SPINNER","CLASH ROOKIE","RING GUARDIAN","KNOCKOUT PUSHER","FINAL DUELIST","CIRCLE MASTER","RING SOVEREIGN","CIRCLE CLASH LEGEND"],{"gift": ["That gift just cleared the circle!", "Last in ring energy — thank you!"], "join": ["New fighter steps in the ring — welcome!", "Hold the centre!"], "comment": ["Comment CLASH to shove rivals!", "Who falls out first?"], "like": ["Likes spin the ring!", "Tap tap — circle champ!"]}],
    104:["💀","DEAD RUN SURVIVOR","★ GRAVEYARD ESCAPE TAG","STILL ALIVE",["GRAVE HOPPER","TOMBSTONE DODGER","FOG RUNNER","BAT SWATTER","CRYPT CREEPER","ZOMBIE EVADER","MOONLIGHT SPRINTER","DEAD RUN RACER","NIGHT SURVIVOR","GRAVEYARD GHOST","DEATH CHEATER","DEAD RUN LEGEND"],{"gift": ["That gift just outran the graveyard!", "Still alive energy — thank you!"], "join": ["New runner in the fog — welcome!", "Mind the tombstones!"], "comment": ["Comment RUN to escape the dead!", "Crypt or gate?"], "like": ["Likes flicker the moonlight!", "Tap tap — stay alive!"]}],
    105:["🐶","DOG CHEF MASTER","★ GOLDEN BONE APRON","TOP DOG CHEF",["BOWL LICKER","PAW WASHER","TREAT TASTER","KIBBLE MIXER","TAIL WAG SOUS CHEF","BONE BROTH BREWER","BACON SNIPER","DOGGY DINER STAR","MASTER OF TREATS","CHEF'S BEST BOY","TOP DOG","DOG CHEF LEGEND"],{"gift":["That gift just earned a golden bone!","Tail wagging at full speed — thank you!","Huge gift! Five-star doggy dinner incoming!"],"join":["New pup in the kitchen — welcome!","Aprons on, paws washed!"],"comment":["Comment a dish for the dog chef!","Bacon or bone broth — pick one!"],"like":["Likes season the kibble!","Tap tap — good boy energy!"]}],
    106:["🐱","SINGING CAT STAR","★ GOLDEN MICROPHONE PAW","ENCORE",["MEOW ROOKIE","PURR KEEPER","WHISKER WARMER","YARN CHASER","WINDOW SINGER","ALLEY CROONER","HIGH NOTE HITTER","CAT CHOIR LEAD","STAGE PAW STAR","ENCORE CAT","DIVA WHISKERS","SINGING CAT LEGEND"],{"gift":["That gift just hit the high note!","Encore! The cat sings for you!","Huge gift! Standing ovation, whiskers up!"],"join":["New fan in the front row — welcome!","The singing cat sees you!"],"comment":["Comment a song for the cat to sing!","Meow if you're enjoying the show!"],"like":["Likes keep the purr in tune!","Tap tap — more meow, more music!"]}],
    107:["💖","MIA'S TYPE OF HOUR","★ HEART PROFILE BADGE","MY TYPE",["PROFILE PEEKER","SELFIE CHECKER","VIBE READER","STREAK BUILDER","COMPATIBILITY ACE","CHARM OFFENSIVE","HEART STEALER","TYPE CONTENDER","MIA'S CRUSH","PROFILE ROYALTY","TYPE OF THE HOUR","MIA'S NUMBER ONE"],{"gift": ["That gift just matched Mia's type!", "My type energy — thank you!"], "join": ["New profile on the hour — welcome!", "Vibe check time!"], "comment": ["Comment your type to match!", "Streak or spark?"], "like": ["Likes raise the compatibility!", "Tap tap — my type!"]}],
    108:["🎽","RUN FOR COUNTRY ACE","★ HOMELAND FLAG MEDAL","FOR THE FLAG",["FLAG CARRIER","ANTHEM RUNNER","BORDER SPRINTER","HOMELAND HERO","RELAY BATON STAR","STADIUM FAVORITE","NATIONAL SPRINTER","MEDAL HOPEFUL","PODIUM PATRIOT","GOLD MEDALIST","COUNTRY CHAMPION","NATIONAL LEGEND"],{"gift":["That gift just put wind under our flag!","Running for the homeland — thank you!","Huge gift! Gold medal pace!"],"join":["New runner for the country — welcome!","Lace up, the anthem is playing!"],"comment":["Comment your country to run with us!","Which flag crosses first?"],"like":["Likes make us sprint faster!","Tap tap — for the flag!"]}],
    109:["🪟","SKY SQUEEGEE PRO","★ GOLDEN SQUEEGEE","CRYSTAL CLEAR",["SPRAY BOTTLE KID","STREAK SPOTTER","LADDER CLIMBER","SOAP SLIDER","WINDOW WIPER","HARNESS HERO","SKYSCRAPER CLEANER","GLASS POLISHER","CLOUD LEVEL CREW","SHINE MASTER","SKY SQUEEGEE BOSS","WINDOW LEGEND"],{"gift": ["That gift just polished the sky glass!", "Crystal clear energy — thank you!"], "join": ["New squeegee pro joins — welcome!", "Harness on!"], "comment": ["Comment WIPE to clean the window!", "Which streak next?"], "like": ["Likes spray the glass!", "Tap tap — crystal clear!"]}],
    110:["🚴","CASTLE ROAD RIDER","★ SUNSET CASTLE SEAL","CASTLE REACHED",["PETAL CATCHER","MEADOW RIDER","TAILWIND CHASER","SHIELD COMPANION","BALLOON DRIFTER","CAMPFIRE SINGER","ROAD WANDERER","DRAGON FRIEND","SUNSET CYCLIST","CASTLE GUEST","CASTLE ROAD LEGEND","CASTLE ROAD ROYALTY"],{"gift": ["That gift just reached the sunset castle!", "Castle road energy — thank you!"], "join": ["New rider on the road — welcome!", "Petals in the breeze!"], "comment": ["Comment RIDE to the castle!", "Campfire stop or push on?"], "like": ["Likes ring the bike bell!", "Tap tap — castle near!"]}],
    111:["🐠","AQUARIUM KEEPER VIP","★ GOLDEN SEAHORSE","TANK ROYALTY",["BUBBLE WATCHER","FLAKE SPRINKLER","GRAVEL RAKER","ALGAE SCRUBBER","CORAL PLANTER","TURTLE FEEDER","SHARK SPOTTER","REEF RANGER","TANK DESIGNER","DEEP SEA CURATOR","AQUARIUM MASTER","OCEAN LEGEND"],{"gift":["That gift just added a rare fish to the tank!","Bubbles everywhere — thank you, keeper!","Huge gift! The seahorse bows to you!"],"join":["New keeper at the glass — welcome!","Come see who's swimming today!"],"comment":["Comment a fish to add to the tank!","Name the new turtle, go!"],"like":["Likes make the bubbles rise!","Tap tap — feed the fish!"]}],
    112:["🌃","MIDNIGHT COURIER","★ MOONLIT DELIVERY TAG","DELIVERED",["PACKAGE SORTER","ROUTE READER","ALLEY RUNNER","DOORBELL RINGER","NIGHT RIDER","TRAFFIC DODGER","DEADLINE BEATER","MOONLIGHT COURIER","CITY PHANTOM","DELIVERY ACE","MIDNIGHT LEGEND","COURIER SOVEREIGN"],{"gift":["That gift just sped up the midnight run!","Package secured — thank you, night owl!","Huge gift! Express delivery, moonlit!"],"join":["New courier on the night shift — welcome!","Grab a parcel, the city sleeps!"],"comment":["Comment an address for the next drop!","Where to next, night riders?"],"like":["Likes light the alley shortcuts!","Tap tap — beat the deadline!"]}],
    113:["🔮","MYSTIC TAROT ORACLE","★ GOLDEN ARCANA CARD","FATE REVEALED",["CARD SHUFFLER","CANDLE GAZER","MOON READER","STAR CHART KEEPER","PALM READER","ARCANA STUDENT","FATE WEAVER","VISION SEER","DESTINY DEALER","HIGH PRIESTESS","GRAND ORACLE","TAROT SOVEREIGN"],{"gift": ["That gift just revealed the golden arcana!", "Fate revealed — thank you!"], "join": ["New seeker at the table — welcome!", "Cards are shuffling!"], "comment": ["Comment TAROT for your reading!", "Past, present or future?"], "like": ["Likes flicker the candles!", "Tap gently — fate speaks!"]}],
    114:["⚔️","BLADE ARENA CHAMP","★ GOLDEN BLADE CROWN","LAST BLADE",["WOODEN SWORD KID","SHIELD BEARER","DUEL ROOKIE","EDGE DUELIST","PARRY MASTER","ARENA GLADIATOR","BLADE WHIRLWIND","CHAMPION SLAYER","STEEL SOVEREIGN","ARENA EMPEROR","BLADE LEGEND","GRAND BLADEMASTER"],{"gift": ["That gift just won the blade arena duel!", "Last blade energy — thank you!"], "join": ["New duelist enters — welcome!", "Shield up!"], "comment": ["Comment DUEL to cross blades!", "Parry or strike?"], "like": ["Likes sharpen the steel!", "Tap tap — blade champ!"]}],
    115:["🗺️","TERRITORY PLUS ACE","★ PAINTED MAP CROWN","MAP PAINTED",["NUMBER PICKER","BALL SPAWNER","PAINT SPLASHER","PATCH PAINTER","CASTLE STORMER","COLOR CAPTAIN","MAP EXPANDER","TERRITORY TAKER","GLOSSY BALL BOSS","KINGDOM PAINTER","MAP SOVEREIGN","TERRITORY PLUS KING"],{"gift": ["That gift just painted the whole map!", "Territory plus energy — thank you!"], "join": ["New painter picks a number — welcome!", "Balls ready to splash!"], "comment": ["Comment PAINT to claim territory!", "Which patch next?"], "like": ["Likes bounce the glossy balls!", "Tap tap — map painted!"]}],
    116:["🎖️","TERRITORY WAR CZAR","★ CAPITAL CONQUEST SEAL","CAPITAL TAKEN",["RECRUIT","FLAG ENLISTER","SQUAD LEADER","TANK DRIVER","MISSILE LAUNCHER","CAPITAL RAIDER","FRONTLINE GENERAL","WAR STRATEGIST","ORBIT COMMANDER","NATION CONQUEROR","WAR CZAR","TERRITORY WAR LEGEND"],{"gift": ["That gift just took the capital!", "Territory war energy — thank you!"], "join": ["New recruit enlists — welcome!", "Flag ready!"], "comment": ["Comment WAR to join the front!", "Tanks or missiles?"], "like": ["Likes march the squads!", "Tap tap — capital taken!"]}],
    117:["🥚","EGG SMASH CHAMPION","★ GOLDEN EGGSHELL CUP","SHELL CRACKED",["EGG ROLLER","SHELL TAPPER","YOLK WATCHER","CRACK STARTER","ARENA HOPPER","SHELL SHIELDER","SMASH ROOKIE","EGG GLADIATOR","YOLK SPLATTER STAR","SHELL BREAKER","ARENA EGG KING","EGG SMASH LEGEND"],{"gift":["That gift just cracked a rival shell!","Yolk everywhere — thank you, smasher!","Huge gift! The arena egg trembles!"],"join":["New egg rolls into the arena — welcome!","Mind your shell in here!"],"comment":["Comment SMASH to crack some eggs!","Whose shell breaks first?"],"like":["Likes harden our shells!","Tap tap — roll faster!"]}],
    118:["🐔","CHICKEN CROSS HERO","★ GOLDEN FEATHER PASS","CROSSED OVER",["PECK STARTER","CURB PECKER","FEATHER FLAPPER","TRAFFIC WATCHER","LANE DODGER","CROSSWALK DASHER","EGG CARRIER","ROAD RUNNER HEN","NEAR MISS STAR","OTHER SIDE HERO","CHICKEN CHAMPION","CROSSING LEGEND"],{"gift": ["That gift just crossed the chicken over!", "Golden feather energy — thank you!"], "join": ["New hen at the curb — welcome!", "Watch the traffic!"], "comment": ["Comment CROSS to dash over!", "Which lane is safe?"], "like": ["Likes flap the feathers!", "Tap tap — crossed over!"]}],
    119:["🍦","ICE CREAM CART STAR","★ GOLDEN SCOOP AWARD","SCOOP SERVED",["CONE HOLDER","SPRINKLE SHAKER","SCOOP ROOKIE","FLAVOR PICKER","CART ROLLER","WAFFLE WARMER","SUNDAE BUILDER","QUEUE FAVORITE","SCOOP MASTER","CART CAPTAIN","MYA'S FAVORITE","ICE CREAM LEGEND"],{"gift":["That gift just bought a golden scoop!","Sprinkles for everyone — thank you!","Huge gift! Mya's cart is glowing!"],"join":["Welcome to Mya's ice cream cart!","New sweet tooth at the cart!"],"comment":["Comment your favorite flavor!","Cone or cup — choose wisely!"],"like":["Likes keep the scoops cold!","Tap tap — more sprinkles!"]}],
    120:["🚗","DRIVING SCHOOL ACE","★ GOLDEN LICENCE CARD","LICENCE EARNED",["CONE DODGER","MIRROR PRO","SEATBELT STAR","PARKING ROOKIE","SIGNAL USER","ROUNDABOUT RIDER","HILL START HERO","PARALLEL PARK PRO","ROAD TEST ACE","LICENCE HOLDER","MYA'S BEST DRIVER","DRIVING LEGEND"],{"gift": ["That gift just earned the golden licence!", "Licence earned — thank you!"], "join": ["New learner in the car — welcome!", "Seatbelt on!"], "comment": ["Comment DRIVE to start the lesson!", "Parallel park ready?"], "like": ["Likes check the mirrors!", "Tap tap — licence near!"]}]
  };
  var P18_ROW = P18[p17GameNo()];
  if (P18_ROW) {
    P17 = { id: 'bespoke-' + p17GameNo(), icon: P18_ROW[0], title: P18_ROW[1],
      collect: P18_ROW[2], stamp: P18_ROW[3], head: P17.head,
      roles: { small: P18_ROW[4].slice(0,4), medium: P18_ROW[4].slice(4,8),
        large: P18_ROW[4].slice(8,12) },
      lines: P18_ROW[5] || P17.lines, bespoke: true };
  }
  var P16_ROLES = P17.roles;
  var P16_TOTAL = 12;
  var P16_LINES = P17.lines;
  // Pass-21: flood-compact ceremony, mood meter (Pebbleton coffee
  // meter folded engine-wide, visual only), skip-the-line large-gift
  // walkers, per-family walker costumes, readable speech subtitles.
  var P21_FAMILY = P17_FAMILY[p17GameNo()] || 'arcade';
  var P21_COSTUMES = { // [hat, prop] per family
    battle: ['🪖', '⚔️'], sport: ['🧢', '⚽'], food: ['🍦', '🥄'],
    stage: ['🎩', '🎤'], nature: ['🍃', '🌻'], sea: ['🐚', '⚓'],
    city: ['⛑️', '🧰'], fantasy: ['👑', '🪄'], art: ['🎭', '🖌️'],
    spooky: ['🎃', '👻'], space: ['🪐', '🚀'], treasure: ['💎', '⛏️'],
    romance: ['🎀', '🌹'], holiday: ['🦌', '🎁'], arcade: ['🎮', '🕹️']
  };
  var P21_COSTUME = P21_COSTUMES[P21_FAMILY] || P21_COSTUMES.arcade;
  var P21_MOOD_PER_LIKE = 0.35; // Pebbleton coffeePerLike
  var P21_MOOD_HIGH_MS = 25000; // Pebbleton coffeeWindowSec
  function p21RecentWeight() {
    if (!p16) return 0;
    var cut = Date.now() - 4000;
    p16.recent = (p16.recent || []).filter(function (r) { return r.t >= cut; });
    return p16.recent.reduce(function (s, r) { return s + r.w; }, 0);
  }
  function p21Flood() {
    if (!p16) return false;
    return (p16.cerQueue && p16.cerQueue.length > 0) ||
      p16.queue.children.length >= 5 || p21RecentWeight() >= 8;
  }
  // Pass-22 differentiated mascot reactions (independent translate/
  // rotate/scale in CSS, mascot3d transform untouched): gift hop+tilt,
  // like wiggle, join wave-tilt, comment nod, mood-high celebrate.
  var P22_REACT = { gift: 'tl-fu-mascot-hop', like: 'tl-fu-mascot-wiggle',
    join: 'tl-fu-mascot-wave', comment: 'tl-fu-mascot-nod',
    mood: 'tl-fu-mascot-celebrate' };
  function p22MascotReact(kind) {
    try {
      var cls = P22_REACT[kind];
      if (!cls) return;
      var now = Date.now();
      // same-kind flood (like spam) must not restart the anim per event
      if (p16 && p16.lastReactKind === kind && now - p16.lastReactAt < 700) return;
      var m = document.querySelector('.tl-mascot3d');
      if (!m) return;
      Object.keys(P22_REACT).forEach(function (k) {
        m.classList.remove(P22_REACT[k]);
      });
      void m.offsetWidth;
      m.classList.add(cls);
      if (p16) {
        p16.lastMascotReaction = kind;
        p16.lastReactKind = kind; p16.lastReactAt = now;
        clearTimeout(p16.hopTimer);
        p16.hopTimer = setTimeout(function () {
          m.classList.remove(cls);
        }, 980);
      }
    } catch (e) { /* visual only */ }
  }
  function p21MascotHop() { p22MascotReact('gift'); }
  // Pass-22 mood placement: left column under the legend/MVP stack
  // (x24, w240 in CSS) — out of the bottom chat zone entirely, and
  // horizontally clear of the compact ceremony (x270..810). JS owns
  // `top` because legend top is collision-shifted and MVP comes/goes.
  function p22PlaceMood(stackTop) {
    try {
      if (!p16 || !p16.moodEl || p16.moodEl.hidden) return;
      var top = typeof stackTop === 'number' ? stackTop
        : (parseFloat(legendEl.style.top) || safeVar('--tl-safe-top', 150) + 6);
      var legendH = legendEl.offsetHeight || 66;
      var mvpH = mvpEl.hidden ? 0 : (mvpEl.offsetHeight || 59);
      var y = top + legendH + (mvpH ? 10 + mvpH : 0) + 12;
      y = clamp(Math.round(y), 162, 1310); // bottom stays above chat 1400
      p16.moodEl.style.top = y + 'px';
      p16.moodEl.style.bottom = 'auto';
      p16.moodEl.style.left = '24px';
      p16.moodTop = y;
    } catch (e) { /* placement is best-effort */ }
  }
  // Pass-22 flood readability: ambient strip + walkers dim at flood
  // peak so speech/ceremony/skip walker carry the frame.
  function p22FloodDim() {
    try {
      if (!p16) return;
      var dim = p21Flood();
      p16.strip.classList.toggle('tl-fu-flood-dim', dim);
      p16.queue.classList.toggle('tl-fu-flood-dim', dim);
      p16.floodDim = dim;
    } catch (e) { /* visual only */ }
  }
  var p16 = null; // {ceremony, collect, queue, speech, strip, state, ...}
  function p16Key() {
    var key = (practice ? 'tl16:practice:' : 'tl16:') + global.location.pathname;
    var tl = TL();
    if (tl && typeof tl.roomKey === 'function') return tl.roomKey(key);
    var room = params.get('studioRoom');
    return room ? 'studio:' + room + ':' + key : key;
  }
  function p16Load() {
    try {
      var raw = global.localStorage.getItem(p16Key());
      var s = raw ? JSON.parse(raw) : null;
      if (s && typeof s === 'object') {
        var no = whole(s.no, 0, Number.MAX_SAFE_INTEGER) || 0;
        var roles = Array.isArray(s.roles) ? s.roles.filter(function (r) {
          return typeof r === 'string';
        }) : [];
        return { no: no, roles: Array.from(new Set(roles)).slice(0, 12) };
      }
    } catch (e) { /* storage unavailable: session-only */ }
    return { no: 0, roles: [] };
  }
  function p16Save() {
    try { global.localStorage.setItem(p16Key(), JSON.stringify(p16.state)); }
    catch (e) { /* ignore */ }
  }
  function p16Hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }
  function p16Role(tier, name) {
    var pool = P16_ROLES[tier] || P16_ROLES.small;
    return pool[p16Hash(String(name || 'Viewer')) % pool.length];
  }
  function p16Accent() {
    var c = global.Mascot3DConfig || {};
    return c.accent || '#ffd32a';
  }
  function p16RenderCollect() {
    if (!p16) return;
    var seen = p16.state.roles.length;
    p16.collect.innerHTML =
      '<span class="tl-fu-col-h">' + esc(P17.collect) + '</span>' +
      '<span class="tl-fu-col-n">' + seen + ' / ' + P16_TOTAL + '</span>' +
      '<span class="tl-fu-col-dots">' +
      Array.from({ length: P16_TOTAL }, function (_, i) {
        return '<i class="' + (i < seen ? 'on' : '') + '"></i>';
      }).join('') + '</span>' +
      '<span class="tl-fu-col-no">No. ' +
      String(p16.state.no).padStart(3, '0') + '</span>';
  }
  // Pass-19 ceremony queue: big-gift cards queue (cap 3) behind a
  // showing card, and a card yielded to a game modal waits for the
  // modal to clear instead of expiring unseen.
  function p16CerHide() {
    p16.ceremony.hidden = true;
    p16CerNext();
  }
  // Pass-21: a card that gains a queue behind it (or is shown into a
  // flood) shrinks, rises and dwells shorter so flood-peak cards stop
  // burying the centre of the stage.
  function p21CompactCurrent() {
    var card = p16.ceremony;
    if (!p16.cerShowing || card.hidden ||
        card.classList.contains('tl-fu-cer-compact')) return;
    card.classList.add('tl-fu-cer-compact');
    p16.cerCompact = true;
    p16.cerDwell = 1600;
    if (p16.cerPhase === 'dwell') {
      var elapsed = Date.now() - (p16.cerDwellStart || Date.now());
      clearTimeout(p16.cerTimer);
      p16.cerTimer = setTimeout(p16CerHide, Math.max(650, 1600 - elapsed));
    }
  }
  function p16Ceremony(ev) {
    if (!p16.cerQueue) p16.cerQueue = [];
    if (p16.cerShowing || p16.cerQueue.length) {
      p16.cerQueue.push(ev);
      if (p16.cerQueue.length > 3) p16.cerQueue.shift();
      p21CompactCurrent();
      return null;
    }
    return p16ShowCeremony(ev);
  }
  function p16CerNext() {
    p16.cerShowing = false;
    if (p16.cerQueue && p16.cerQueue.length) {
      p16ShowCeremony(p16.cerQueue.shift());
    }
  }
  function giftTier(ev) {
    // The engine has already applied named mappings and custom thresholds.
    if (TIERS.indexOf(ev.tier) !== -1) return ev.tier;
    var tl = TL();
    if (tl && typeof tl.tier === 'function') {
      try { var t = tl.tier(ev); if (TIERS.indexOf(t) !== -1) return t; } catch (e) { /* fallback */ }
    }
    var th = thresholdsOf(), coins = num(ev.coins) || 0;
    return coins <= th.smallMax ? 'small' : coins <= th.mediumMax ? 'medium' : 'large';
  }
  function p16ShowCeremony(ev) {
    p16.cerShowing = true;
    var tl = TL();
    var tier = giftTier(ev);
    var name = (ev.viewer && ev.viewer.name) || 'Viewer';
    var role = p16Role(tier, name);
    p16.state.no = Math.min(Number.MAX_SAFE_INTEGER, p16.state.no + 1);
    if (p16.state.roles.indexOf(role) < 0) p16.state.roles.push(role);
    p16Save();
    p16RenderCollect();
    var card = p16.ceremony;
    card.innerHTML =
      '<div class="tl-fu-cer-head" style="background:' + esc(P17.head) + '"><span>' + esc(P17.icon + ' ' + P17.title) + '</span>' +
      '<span>No. ' + String(p16.state.no).padStart(3, '0') + '</span></div>' +
      '<div class="tl-fu-cer-body">' +
      (tl && tl.avatarHTML ? tl.avatarHTML(ev.viewer, 118) : '') +
      '<div class="tl-fu-cer-meta">' +
      '<div class="tl-fu-cer-name">' + esc(trunc(name, 18)) + '</div>' +
      '<div class="tl-fu-cer-role">' + esc(role) + '</div>' +
      '<div class="tl-fu-cer-sub">' +
      esc(ev.giftName || 'Gift') +
      ' · ' + fmt(ev.coins || 0) + (practice || ev.platform === 'host' ? ' test coins' : ' game coins') + '</div></div>' +
      '<div class="tl-fu-cer-stamp">' + esc(P17.icon) + '<br>' + esc(P17.stamp) + '</div></div>';
    // Pass-21 compact when queued behind / shown into a flood.
    p16.cerCompact = (p16.cerQueue && p16.cerQueue.length > 0) || p21Flood();
    card.classList.toggle('tl-fu-cer-compact', !!p16.cerCompact);
    p16.cerPhase = 'wait';
    p16.cerDwell = p16.cerCompact ? 1600 : 2800;
    card.hidden = false;
    card.classList.remove('tl-fu-cer-in');
    void card.offsetWidth; // restart stamp/pop animation
    card.classList.add('tl-fu-cer-in');
    if (tl && tl.registerCard) tl.registerCard(card, 2);
    clearTimeout(p16.cerTimer);
    // Wait out card arbitration: while yielded to a modal/recap the
    // 2.8s clock does not run (15s cap so a stuck modal can't wedge
    // the queue forever).
    var waited = 0;
    var tick = function () {
      if (card.classList.contains('tl-card-yielded') && waited < 15000) {
        waited += 250;
        p16.cerTimer = setTimeout(tick, 250);
        return;
      }
      p16.cerPhase = 'dwell';
      p16.cerDwellStart = Date.now();
      p16.cerDwell = card.classList.contains('tl-fu-cer-compact') ? 1600 : 2800;
      p16.cerTimer = setTimeout(p16CerHide, p16.cerDwell);
    };
    p16.cerTimer = setTimeout(tick, 400);
    return role;
  }
  // Queue walk-in: PFP-head DOM character walks the bottom path.
  function p16Walker(ev, opts) {
    var skip = !!(opts && opts.skip);
    // Pass-21 skip-the-line: large-gift walkers jump the burst queue
    // too — they spawn now, not 220ms-staggered behind the flood.
    if (skip) {
      setTimeout(function () { p16SpawnWalker(ev, true); }, 0);
      return;
    }
    // Pass-17: burst queue — flood events stagger in 220ms apart
    // instead of throttle-dropping to a single walker.
    if (p16.walkPending >= 8) return;
    p16.walkPending += 1;
    var delay = Math.max(0, p16.nextWalkAt - Date.now());
    p16.nextWalkAt = Date.now() + delay + 220;
    setTimeout(function () {
      p16.walkPending -= 1;
      p16SpawnWalker(ev, false);
    }, delay);
  }
  function p16SpawnWalker(ev, skip) {
    if (p16.queue.children.length >= 8) return;
    var tl = TL();
    var name = (ev.viewer && ev.viewer.name) || 'Viewer';
    var color = (tl && tl.colorFor) ? tl.colorFor(name) : '#888';
    var w = mk('div', 'tl-fu-walker tl-fu-costume-' + P21_FAMILY +
      (skip ? ' tl-fu-w-skipw' : ''));
    var wname = String(name);
    if (wname.length > 14) {
      var cut = wname.slice(0, 14);
      var sp = cut.lastIndexOf(' ');
      wname = (sp >= 5 ? cut.slice(0, sp) : cut).trim();
    }
    var longWord = wname.split(' ').some(function (p) { return p.length > 9; });
    // Pass-21 costume: family hat over the PFP head + held prop, so
    // walkers read as this game's characters, not generic bodies.
    w.innerHTML =
      (skip ? '<div class="tl-fu-w-skiptag">⚡ SKIP</div>' : '') +
      '<div class="tl-fu-w-name' + (longWord ? ' tl-fu-w-long' : '') + '">' +
      esc(wname) + '</div>' +
      '<div class="tl-fu-w-head"><span class="tl-fu-w-hat" aria-hidden="true">' +
      P21_COSTUME[0] + '</span>' +
      (tl && tl.avatarHTML ? tl.avatarHTML(ev.viewer, 68) : '') + '</div>' +
      '<div class="tl-fu-w-body" style="background:' + esc(color) +
      ';--tl-costume:' + esc(P17.head) + '">' +
      // pass-22 rigging: swinging arms (skip walker raises its prop
      // arm), family sash + icon badge on the chest
      '<i class="tl-fu-w-arm tl-fu-w-arm-l" aria-hidden="true"></i>' +
      '<i class="tl-fu-w-arm tl-fu-w-arm-r" aria-hidden="true"></i>' +
      '<i class="tl-fu-w-sash" aria-hidden="true"></i>' +
      '<span class="tl-fu-w-badge" aria-hidden="true">' + P17.icon + '</span>' +
      '<span class="tl-fu-w-prop" aria-hidden="true">' + P21_COSTUME[1] +
      '</span><i class="tl-fu-w-belt"></i></div>' +
      '<div class="tl-fu-w-legs"><i></i><i></i></div>';
    // Pass-18: claim lowest free slot (children.length raced under
    // burst+removal, stacking walkers); pitch 108 keeps rail clear.
    // Pass-21: skip walkers claim the FRONT slot (rightmost free,
    // nearest the desk/rail end) — they walk past the whole queue.
    if (!p16.slots) p16.slots = [0,0,0,0,0,0,0,0];
    var slot = -1;
    if (skip) {
      for (var si = 7; si >= 0; si--) if (!p16.slots[si]) { slot = si; break; }
    } else {
      slot = p16.slots.indexOf(0);
    }
    if (slot < 0) return;
    p16.slots[slot] = 1;
    w.dataset.slot = String(slot);
    w.dataset.family = P21_FAMILY;
    if (skip) {
      w.dataset.skip = '1';
      p16.lastSkipName = wname;
      p16.lastSkipSlot = slot;
    }
    w.style.setProperty('--tl-walk-to', (28 + slot * 108) + 'px');
    w.style.zIndex = String(skip ? 40 : 20 - slot);
    p16.queue.appendChild(w);
    setTimeout(function () { w.classList.add('tl-fu-w-out'); }, 4600);
    setTimeout(function () {
      if (w.parentNode) w.parentNode.removeChild(w);
      if (p16.slots) p16.slots[slot] = 0;
    }, 5500);
  }
  function p16Speech(kind, forceLine, opts) {
    var now = Date.now();
    // Pass-22 speech priority: a locked (large-gift / mood-high) line
    // cannot be overwritten by join/comment/like chatter for 2.6s.
    if (!forceLine && now < (p16.speechLockUntil || 0)) return false;
    if (!forceLine && now - p16.lastSpeech < 8000) return false;
    p16.lastSpeech = now;
    p16.lastSpeechKind = (opts && opts.speechKind) || kind;
    if (forceLine && opts && opts.lock) p16.speechLockUntil = now + 2600;
    var lines = P16_LINES[kind] || P16_LINES.comment;
    var line = forceLine || lines[Math.floor(Math.random() * lines.length)];
    var cfgM = global.Mascot3DConfig || {};
    var side = cfgM.side === 'right' ? 'right' : 'left';
    var size = typeof cfgM.size === 'number' ? cfgM.size : 0.34;
    var bottom = typeof cfgM.bottom === 'number' ? cfgM.bottom : 0.1;
    var el = p16.speech;
    el.textContent = line;
    el.hidden = false;
    // sit above the mascot's head, tail toward it; pass-21 clamp so
    // negative-bottom mascots (e.g. 119 bottom:-0.2) never push the
    // subtitle off the bottom of the stage.
    el.style.bottom = Math.max(330, Math.min(1450,
      Math.round(bottom * 1920 + size * 1080 * 0.92))) + 'px';
    el.style.left = side === 'left' ? '36px' : 'auto';
    el.style.right = side === 'right' ? '196px' : 'auto';
    // pass-22: tail points at the mascot's side of the stage
    el.classList.toggle('tl-fu-sp-right', side === 'right');
    p16.speechSide = side;
    el.classList.remove('tl-fu-sp-in');
    void el.offsetWidth;
    el.classList.add('tl-fu-sp-in');
    // pass-16 vision fix: if the bubble lands on a prompt/CTA/instruction
    // element, hop above it (workers saw ~22 overlaps at flood peak).
    try {
      var br = el.getBoundingClientRect();
      var stage = document.getElementById('stage');
      var sr = stage ? stage.getBoundingClientRect() : null;
      var scale = sr ? sr.width / 1080 : 1;
      var hits = stage ? stage.querySelectorAll(
        '[class*="-prompt"],[class*="-cta"],[id$="-prompt"],[id$="-cta"]') : [];
      for (var hi = 0; hi < hits.length; hi++) {
        if (root.contains(hits[hi])) continue;
        var hr = hits[hi].getBoundingClientRect();
        if (hr.width < 80 || hr.height < 18) continue;
        if (br.left < hr.right && br.right > hr.left &&
            br.top < hr.bottom && br.bottom > hr.top) {
          var cur = parseFloat(el.style.bottom) || 0;
          el.style.bottom = Math.round(cur + (hr.height / scale) + 36) + 'px';
          break;
        }
      }
    } catch (e) { /* placement is best-effort */ }
    clearTimeout(p16.spTimer);
    p16.spTimer = setTimeout(function () { el.hidden = true; }, 2600);
    return true;
  }
  // Pass-21 mood meter: likes fill the pill by the collection bar;
  // full = 25s MOOD HIGH window (pill + countdown + speech). Visual
  // only — no scoring/mechanics hook anywhere.
  function p21MoodSecsLeft() {
    if (!p16 || !p16.moodHigh) return 0;
    return Math.max(0, Math.ceil((p16.moodUntil - Date.now()) / 1000));
  }
  function p21MoodRender() {
    if (!p16 || !p16.moodEl) return;
    var pct = p16.moodHigh ? 100 : Math.round(p16.mood);
    p16.moodEl.classList.toggle('tl-fu-mood-hot', !!p16.moodHigh);
    p16.moodEl.innerHTML =
      '<span class="tl-fu-mood-h">' + (p16.moodHigh
        ? '☕ MOOD HIGH ' + p21MoodSecsLeft() + 's'
        : '☕ MOOD ' + pct + '%') + '</span>' +
      '<span class="tl-fu-mood-track"><i style="width:' + pct + '%"></i></span>';
    p22PlaceMood();
  }
  function p21MoodLike(count) {
    if (p16.moodHigh) return;
    var likes = num(count);
    if (likes === null || likes <= 0) return;
    p16.mood = Math.min(100, p16.mood + likes * P21_MOOD_PER_LIKE);
    if (p16.mood >= 100) {
      p16.moodHigh = true;
      p16.moodUntil = Date.now() + P21_MOOD_HIGH_MS;
      p16Speech('like', P17.icon + ' MOOD HIGH! Great mood — keep tapping!',
        { lock: true, speechKind: 'mood' });
      p22MascotReact('mood');
    }
    p21MoodRender();
  }
  function p21MoodTick() {
    if (!p16 || P17_SUPPRESSED) return;
    p22FloodDim(); // flood dim clears itself as the burst decays
    if (p16.moodHigh) {
      if (Date.now() >= p16.moodUntil) {
        p16.moodHigh = false;
        p16.mood = 0;
      }
      p21MoodRender();
    } else if (p16.mood > 0) {
      p16.mood = Math.max(0, p16.mood - 0.5); // slow decay, 1%/s
      p21MoodRender();
    }
  }
  function p16OnEvent(ev) {
    try {
      if (!p16 || !ev || P17_SUPPRESSED) return;
      var weight = ev.type === 'gift' ? 2
        : ev.type === 'like' ? Math.min(4, Math.max(1, Math.ceil((num(ev.count) || 1) / 50)))
        : 1;
      p16.recent.push({ t: Date.now(), w: weight });
      // Bound the short flood window; enough for flood detection even on a busy LIVE.
      if (p16.recent.length > 256) p16.recent.splice(0, p16.recent.length - 256);
      p21RecentWeight();
      p22FloodDim();
      if (ev.type === 'gift') {
        var resolvedTier = giftTier(ev);
        var large = resolvedTier === 'large';
        p16Walker(ev, { skip: large });
        p21MascotHop();
        if (large) {
          p16Ceremony(ev);
          var sname = trunc((ev.viewer && ev.viewer.name) || 'Viewer', 14);
          // Pass-22: alternate bespoke family gift line / skip callout
          // (starting bespoke) so the skip shout no longer shadows the
          // per-game line on every large gift. Both lock speech 2.6s.
          p16.giftSpeechFlip = !p16.giftSpeechFlip;
          if (p16.giftSpeechFlip) {
            var glines = P16_LINES.gift || P16_LINES.comment;
            var gline = glines[Math.floor(Math.random() * glines.length)];
            p16.lastGiftSpeechKind = 'bespoke';
            p16.lastGiftSpeechLine = gline;
            p16Speech('gift', gline, { lock: true, speechKind: 'bespoke' });
          } else {
            p16.lastGiftSpeechKind = 'skip';
            p16.lastGiftSpeechLine = '⚡ SKIP THE LINE! ' + sname +
              ' goes straight to the front!';
            p16Speech('gift', p16.lastGiftSpeechLine,
              { lock: true, speechKind: 'skip' });
          }
          p22FloodDim();
        } else if (resolvedTier === 'medium') {
          // medium gifts still enrol: role + counter, no card
          var role = p16Role('medium', ev.viewer && ev.viewer.name);
          p16.state.no = Math.min(Number.MAX_SAFE_INTEGER, p16.state.no + 1);
          if (p16.state.roles.indexOf(role) < 0) p16.state.roles.push(role);
          p16Save(); p16RenderCollect();
        }
      } else if (ev.type === 'join' || ev.type === 'follow') {
        p16Walker(ev); p16Speech('join'); p22MascotReact('join');
      } else if (ev.type === 'comment') {
        p16Walker(ev); p16Speech('comment'); p22MascotReact('comment');
      } else if (ev.type === 'like') {
        var wasHigh = p16.moodHigh;
        p21MoodLike(ev.count || 1);
        // mood-high celebrate (inside p21MoodLike) outranks the wiggle
        if (!(p16.moodHigh && !wasHigh)) p22MascotReact('like');
        if ((ev.count || 0) >= 50) p16Speech('like');
      }
    } catch (e) { /* pass-16 layer must never break a game */ }
  }
  function p16Build() {
    if (p16) return;
    var strip = mk('div'); strip.id = 'tl-fu-strip';
    strip.setAttribute('aria-hidden', 'true');
    var accent = p16Accent();
    var figs = '';
    for (var i = 0; i < 9; i++) {
      figs += '<span class="tl-fu-fig" style="animation-duration:' +
        (26 + i * 4) + 's;animation-delay:-' + (i * 4.7) + 's;' +
        'opacity:' + (0.38 + (i % 3) * 0.12) + '">' +
        '<i class="tl-fu-fig-head"></i>' +
        '<i class="tl-fu-fig-body" style="background:' + esc(accent) + '"></i>' +
        '<i class="tl-fu-fig-legs"></i></span>';
    }
    strip.innerHTML = figs;
    var collect = mk('div'); collect.id = 'tl-fu-collect';
    var moodEl = mk('div'); moodEl.id = 'tl-fu-mood';
    var queue = mk('div'); queue.id = 'tl-fu-queue';
    var ceremony = mk('div'); ceremony.id = 'tl-fu-ceremony';
    ceremony.hidden = true;
    ceremony.setAttribute('data-tl-card', '2');
    var speech = mk('div'); speech.id = 'tl-fu-speech';
    speech.hidden = true;
    if (P17_SUPPRESSED) {
      strip.hidden = true; queue.hidden = true; collect.hidden = true;
      moodEl.hidden = true;
      ceremony.hidden = true; speech.hidden = true;
    }
    root.appendChild(strip);
    root.appendChild(queue);
    root.appendChild(collect);
    root.appendChild(moodEl);
    root.appendChild(ceremony);
    root.appendChild(speech);
    p16 = {
      strip: strip, collect: collect, queue: queue, ceremony: ceremony,
      speech: speech, moodEl: moodEl, state: p16Load(), lastWalk: 0,
      lastSpeech: 0, cerTimer: null, spTimer: null, hooked: false,
      walkPending: 0, nextWalkAt: 0, recent: [], cerQueue: [],
      cerShowing: false, cerCompact: false, cerDwell: 2800,
      mood: 0, moodHigh: false, moodUntil: 0,
      lastSkipName: '', lastSkipSlot: -1,
      // pass-22 state
      giftSpeechFlip: false, lastGiftSpeechKind: '', lastGiftSpeechLine: '',
      speechLockUntil: 0, lastSpeechKind: '', speechSide: 'left',
      lastMascotReaction: '', lastReactKind: '', lastReactAt: 0,
      moodTop: 0, floodDim: false
    };
    p21MoodRender();
    if (!P17_SUPPRESSED) setInterval(p21MoodTick, 500);
    var valid = P16_ROLES.small.concat(P16_ROLES.medium, P16_ROLES.large);
    p16.state.roles = p16.state.roles.filter(function (r) {
      return valid.indexOf(r) >= 0;
    });
    p16RenderCollect();
  }
  function p16Hook() {
    if (!p16 || p16.hooked) return;
    var tl = TL();
    if (tl && typeof tl.on === 'function') {
      tl.on('*', p16OnEvent);
      p16.hooked = true;
    }
  }
  function p16Probe() {
    if (!p16) return null;
    return {
      no: p16.state.no,
      practice: practice,
      rolesSeen: p16.state.roles.length,
      rolesTotal: P16_TOTAL,
      ceremonyVisible: !p16.ceremony.hidden,
      walkers: p16.queue.children.length,
      speechVisible: !p16.speech.hidden,
      stripFigures: p16.strip.children.length,
      collectVisible: !p16.collect.hidden &&
        (!!p16.collect.offsetParent || p16.collect.getClientRects().length > 0),
      theme: P17.id, themeTitle: P17.title, suppressed: P17_SUPPRESSED,
      bespoke: !!P17.bespoke, collectLabel: P17.collect, stamp: P17.stamp,
      collectText: p16.collect.textContent,
      ceremonyText: p16.ceremony.textContent,
      cerQueued: (p16.cerQueue || []).length,
      speechBespoke: !!(P18_ROW && P18_ROW[5]),
      // Pass-21 fields (additive; older probes unaffected).
      ceremonyCompact: p16.ceremony.classList.contains('tl-fu-cer-compact'),
      ceremonyDwell: p16.cerDwell || 2800,
      flood: p21Flood(), recentWeight: p21RecentWeight(),
      mood: Math.round(p16.moodHigh ? 100 : p16.mood),
      moodHigh: !!p16.moodHigh, moodSecsLeft: p21MoodSecsLeft(),
      moodVisible: !!p16.moodEl && !p16.moodEl.hidden &&
        p16.moodEl.getClientRects().length > 0,
      moodText: p16.moodEl ? p16.moodEl.textContent : '',
      skipWalkers: p16.queue.querySelectorAll('.tl-fu-w-skipw').length,
      skipSlot: p16.lastSkipSlot, lastSkipName: p16.lastSkipName,
      costumeFamily: P21_FAMILY, costumeHat: P21_COSTUME[0],
      costumeProp: P21_COSTUME[1],
      walkersCostumed: p16.queue.querySelectorAll('.tl-fu-w-hat').length,
      speechText: p16.speech.textContent,
      // Pass-22 fields (additive).
      moodTop: p16.moodTop || 0,
      moodRect: (function () {
        var r = stageRect(p16.moodEl);
        return { x: Math.round(r.x), y: Math.round(r.y),
          w: Math.round(r.w), h: Math.round(r.h),
          right: Math.round(r.right), bottom: Math.round(r.bottom) };
      })(),
      moodInChatZone: (function () {
        var r = stageRect(p16.moodEl);
        return r.bottom > CHAT_TOP && r.x < 760;
      })(),
      lastGiftSpeechKind: p16.lastGiftSpeechKind || '',
      lastGiftSpeechLine: p16.lastGiftSpeechLine || '',
      lastSpeechKind: p16.lastSpeechKind || '',
      speechLocked: Date.now() < (p16.speechLockUntil || 0),
      speechLockMsLeft: Math.max(0, (p16.speechLockUntil || 0) - Date.now()),
      speechSide: p16.speechSide || 'left',
      walkersArmed: p16.queue.querySelectorAll('.tl-fu-w-arm-l').length,
      walkersBadged: p16.queue.querySelectorAll('.tl-fu-w-badge').length,
      mascotReaction: p16.lastMascotReaction || '',
      mascotReactionClass: (function () {
        var m = document.querySelector('.tl-mascot3d');
        if (!m) return '';
        var hit = Object.keys(P22_REACT).filter(function (k) {
          return m.classList.contains(P22_REACT[k]);
        });
        return hit.length ? P22_REACT[hit[0]] : '';
      })(),
      floodDim: !!p16.floodDim
    };
  }

  // ------------------------------------------------------------ boot
  function build() {
    if (root) return;
    root = mk('div');
    root.id = 'tl-fu-root';
    root.setAttribute('data-lm-mode', practice ? 'practice' : 'game');
    legendEl = mk('div'); legendEl.id = 'tl-fu-legend';
    legendEl.setAttribute('aria-label', 'How to play');
    mvpEl = mk('div'); mvpEl.id = 'tl-fu-mvp'; mvpEl.hidden = true;
    safeEl = mk('div'); safeEl.id = 'tl-fu-safe';
    safeEl.hidden = !(pendingSafe !== null ? pendingSafe : params.get('safe') === '1');
    safeEl.innerHTML =
      '<div class="tl-fu-zone tl-fu-zone-top"><b>HEADER</b></div>' +
      '<div class="tl-fu-zone tl-fu-zone-a"><b>CHAT</b></div>' +
      '<div class="tl-fu-zone tl-fu-zone-b"><b>ICONS</b></div>';
    root.appendChild(legendEl);
    root.appendChild(mvpEl);
    p16Build();
    root.appendChild(safeEl);
    root.appendChild(buildHost());

    var stage = document.getElementById('stage');
    if (stage) {
      stage.appendChild(root);
    } else { // standalone: fixed 1080x1920 layer, scaled to fit
      root.classList.add('tl-fu-nostage');
      document.body.appendChild(root);
      var fit = function () {
        var s = Math.min(global.innerWidth / 1080, global.innerHeight / 1920);
        root.style.transform = 'scale(' + s + ')';
      };
      global.addEventListener('resize', fit);
      fit();
    }

    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
      if (e.key === 'Escape' && hostEl && !hostEl.hidden) {
        e.preventDefault(); toggleHost(false); return;
      }
      if (!e.key || e.key.toLowerCase() !== 'h') return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      var open = toggleHost();
      if (open) {
        var close = hostEl.querySelector('[data-fu="close"]');
        if (close && typeof close.focus === 'function') close.focus();
      }
    });

    // The control panel and engine can update settings from outside this
    // host UI. Re-read only on changes; setField preserves focused editors.
    document.addEventListener('tiklive:config', function () {
      if (!hostEl || hostEl.hidden) return;
      try { fillHost(); } catch (e) { /* config may not be ready yet */ }
    });
    document.body.classList.toggle('tl-fu-safe-on', !safeEl.hidden);
    // Pass-12: re-anchor on round/resize/DOM changes, throttled + rAF
    // coalesced. Mutations inside our own root, and our own prompt-lift
    // style writes, are filtered so layout cannot feedback-loop.
    try {
      var layoutObs = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (root.contains(m.target)) continue;
          // pass-14: our own band writes + --tl-prompt-band-top on the
          // stage must not retrigger layout (feedback loop)
          if (m.target.classList && m.target.classList.contains('tl-fu-band')) continue;
          if (stage && m.target === stage && m.type === 'attributes' &&
              m.attributeName === 'style') continue;
          if (stage && m.target === stage && m.type === 'childList') {
            var nodes = Array.prototype.slice.call(m.addedNodes)
              .concat(Array.prototype.slice.call(m.removedNodes));
            if (nodes.length && nodes.every(function (n) {
              return n.classList && n.classList.contains('tl-fu-band');
            })) continue;
          }
          if (m.type === 'attributes' && m.attributeName === 'style' &&
              m.target.dataset && m.target.dataset.tlSafeLift &&
              lifted.some(function (rec) {
                return rec.el === m.target && rec.el.style.translate === rec.applied;
              })) continue;
          queueLayout();
          return;
        }
      });
      layoutObs.observe(stage || document.body, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'style', 'hidden']
      });
    } catch (e) { /* 1s refresh poll below still re-anchors */ }
    global.addEventListener('resize', queueLayout);
    if (pendingHost !== null ? pendingHost : params.get('host') === '1') toggleHost(true);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (!root) return;
        legendSig = ''; mvpSig = ''; refresh();
      }).catch(function () {});
    }
    refresh();
    // game script may register SETTINGS just after boot; catch it early,
    // then settle into the 1s poll (MVP cadence + API arrival).
    setTimeout(refresh, 250);
    setTimeout(refresh, 750);
    setInterval(refresh, 1000);
  }
  function refresh() {
    if (!root || !hostEl) return;
    // Keep independent UI regions alive if one optional engine API throws.
    try { var tl = TL(); if (tl && !tl.featuresUI) tl.featuresUI = api; } catch (e) {}
    [renderLegend, renderMvp, p16Hook, layout].forEach(function (task) {
      try { task(); } catch (e) { /* features UI must never break a game */ }
    });
    if (!hostEl.hidden) {
      try { refreshPresets(false); syncHostButtons(); } catch (e) {}
    }
  }
  var api = {
    toggleHost: function (force) { return toggleHost(force); },
    showSafe: function (on) {
      pendingSafe = !!on;
      if (!safeEl) return;
      safeEl.hidden = !on;
      document.body.classList.toggle('tl-fu-safe-on', !!on);
      if (fields.safe) fields.safe.checked = !!on;
      queueLayout();
    },
    layout: function () { layout(); },
    layoutProbe: layoutProbe,
    pass16Probe: p16Probe,
    refresh: refresh
  };
  api.version = '23.0-livemini';
  api.isPractice = function () { return practice; };
  global.TikLiveFeaturesUI = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})(window);
