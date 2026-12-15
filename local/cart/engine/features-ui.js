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
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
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
    var ok = false;
    Object.keys(obj).forEach(function (k) { if (cfgSet(k, obj[k])) ok = true; });
    return ok;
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
    }).filter(Boolean);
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
    return {
      smallMax: small > 0 ? small : 99,
      mediumMax: medium > 0 ? medium : 499
    };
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
    if (!rows.length) { mvpEl.hidden = true; mvpEl.innerHTML = ''; return; }
    var tl = TL();
    mvpEl.innerHTML = '';
    mvpEl.appendChild(mk('span', 'tl-fu-mvp-h', '👑 MVP'));
    rows.forEach(function (r) {
      var row = mk('span', 'tl-fu-mvp-row');
      if (tl && typeof tl.avatarHTML === 'function') {
        row.innerHTML = tl.avatarHTML(
          { name: r.name, photoUrl: r.photoUrl, color: r.color }, 40);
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
    return outermost(Array.from(byEl.values()));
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
      var base = it.el.style.translate || '';
      var applied = liftTranslate(base, it.lift, it.shiftX);
      it.el.style.translate = applied;
      it.el.dataset.tlSafeLift = String(it.lift);
      it.el.dataset.tlSafeShift = String(it.shiftX || 0);
      it.el.classList.add('tl-safe-lifted');
      lifted.push({ el: it.el, base: base, applied: applied,
        baseMaxWidth: it.baseMaxWidth || '', baseWidth: it.baseWidth || '', baseMinWidth: it.baseMinWidth || '' });
    });
    updateBands(clusters);
    return items;
  }
  // Pass-14 prompt band: a subtle glass/dark backdrop behind each lifted
  // cluster so the prompt sits in designed space instead of floating
  // over scene art. Stage child (not #tl-fu-root: its z9990 stacking
  // context would paint the band OVER prompts), z-index 4 in CSS —
  // above scene art, below status/moment (z6-8 typical), mascot (70)
  // and prompt/CTA (80). pointer-events:none, never registered as a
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
    registerObstacle('legend', legendEl, true);
    registerObstacle('mvp', mvpEl, !mvpEl.hidden);
    return top;
  }
  function layout() {
    lastLayoutAt = Date.now();
    position();
    layoutPrompts();
  }
  function queueLayout() {
    if (layoutQueued) return;
    var wait = 150 - (Date.now() - lastLayoutAt);
    if (wait > 0) {
      if (!layoutTimer) {
        layoutTimer = setTimeout(function () { layoutTimer = null; queueLayout(); }, wait);
      }
      return;
    }
    layoutQueued = true;
    requestAnimationFrame(function () {
      layoutQueued = false;
      try { layout(); } catch (e) { /* layout must never break a game */ }
    });
  }
  function layoutProbe() {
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
    function pick(msKey, flatKey) {
      var v = isObj(c) ? num(c[msKey] != null ? c[msKey] : c[msKey.replace(/Ms$/, '')]) : null;
      if (v === null) v = num(cfgGet(flatKey));
      if (v === null) return null;
      return v > 0 && v <= 60 ? v * 1000 : v; // bare seconds tolerated
    }
    return {
      commentMs: pick('commentMs', 'commentCooldownMs'),
      giftMs: pick('giftMs', 'giftCooldownMs'),
      likeMs: pick('likeMs', 'likeCooldownMs')
    };
  }
  function setField(input, value) {
    if (input && document.activeElement !== input) {
      input.value = value == null ? '' : String(value);
    }
  }
  function fillHost() {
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
    setField(fields.goalTarget, gt > 0 ? gt : '');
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
    refreshPresets(true);
  }
  function syncHostButtons() {
    var h = hostApi();
    if (h && typeof h.isPaused === 'function') {
      try { pausedLocal = !!h.isPaused(); } catch (e) { /* keep */ }
    } else if (h && typeof h.paused === 'boolean') pausedLocal = h.paused;
    if (fields.pause) {
      fields.pause.textContent = pausedLocal ? '▶ Resume' : '⏸ Pause';
      fields.pause.classList.toggle('tl-fu-on', pausedLocal);
    }
    [1, 2, 3].forEach(function (m) {
      var b = fields['mult_' + m];
      if (b) b.classList.toggle('tl-fu-on', multLocal === m);
    });
  }
  function refreshPresets(force) {
    if (!fields.preset) return;
    var names = presetList();
    var sig = names.join('|');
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
    var small = num(fields.smallMax.value), medium = num(fields.mediumMax.value);
    if (!(small > 0) || !(medium > small)) {
      status('Thresholds need 0 < small < medium.', true); return;
    }
    var ok = cfgSetMany({
      tierThresholds: { smallMax: small, mediumMax: medium },
      smallMax: small, mediumMax: medium
    });
    var tl = TL();
    if (tl && typeof tl.setTierThresholds === 'function') {
      try { tl.setTierThresholds(small, medium); ok = true; } catch (e) { /* cfg only */ }
    }
    status(ok ? 'Gift tiers: small ≤' + small + ', medium ≤' + medium + ', large above.'
              : 'TikLive.config not ready — thresholds not saved.', !ok);
  }
  function applyRemap() {
    var remap = {}, inverse = {};
    TIERS.forEach(function (t) {
      var name = fields['remap_' + t].value.trim();
      if (name) { remap[t] = name; inverse[name] = t; }
    });
    var ok = cfgSetMany({ giftRemap: remap, giftNameTiers: inverse });
    legendSig = ''; renderLegend();
    status(ok ? 'Gift-name remap saved.' : 'TikLive.config not ready — remap not saved.', !ok);
  }
  function applyKeyword() {
    var kw = fields.keyword.value.trim();
    var ok = cfgSetMany({ keyword: kw, joinKeyword: kw });
    legendSig = ''; renderLegend();
    status(ok ? (kw ? 'Keyword: ' + kw.toUpperCase() : 'Keyword cleared.')
              : 'TikLive.config not ready — keyword not saved.', !ok);
  }
  function applyCooldowns() {
    function secs(input) {
      var v = num(input.value);
      return v === null || v < 0 ? null : Math.round(v * 1000);
    }
    var cd = {
      commentMs: secs(fields.cdComment),
      giftMs: secs(fields.cdGift),
      likeMs: secs(fields.cdLike)
    };
    var ok = cfgSetMany({
      cooldowns: cd,
      commentCooldownMs: cd.commentMs,
      giftCooldownMs: cd.giftMs,
      likeCooldownMs: cd.likeMs
    });
    status(ok ? 'Cooldowns saved.' : 'TikLive.config not ready — cooldowns not saved.', !ok);
  }
  function applyRound() {
    var v = num(fields.roundSecs.value);
    var secs = v === null || v <= 0 ? 0 : Math.min(3600, Math.round(v));
    var ok = cfgSet('roundSeconds', secs);
    status(ok ? (secs ? 'Round length override: ' + secs + 's (games that read it apply next round).'
                      : 'Round length: game default.')
              : 'TikLive.config not ready — round length not saved.', !ok);
  }
  function applyGoal() {
    var v = num(fields.goalTarget.value);
    var target = v === null || v <= 0 ? 0 : Math.min(1000000000, Math.round(v));
    var ok = cfgSet('goalTarget', target);
    status(ok ? (target ? 'Goal target override: ' + target + ' (games that read TikLive.goalTarget() apply at next goal reset; no-op elsewhere).'
                        : 'Goal target: game default.')
              : 'TikLive.config not ready — goal target not saved.', !ok);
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
    multLocal = m;
    syncHostButtons();
    status(ok ? (m === 3 ? '⚡ Sudden death — 3× multiplier.' : 'Multiplier ' + m + '×.')
              : 'TikLive.host multiplier not ready.', !ok);
  }
  function trigger(kind, tier) {
    var th = thresholdsOf();
    var coins = tier === 'small' ? clamp(10, 1, th.smallMax)
      : tier === 'medium' ? clamp(th.smallMax + 100, th.smallMax + 1, th.mediumMax)
      : th.mediumMax + 500;
    var kw = keywordOf(gameSettings()) || 'JOIN';
    var opts = {
      tier: tier || undefined,
      coins: kind === 'gift' ? coins : undefined,
      count: kind === 'like' ? 10 : 1,
      text: kind === 'comment' ? kw : '',
      viewer: { name: 'Host', photoUrl: '' }
    };
    var h = hostApi(), ok = false, triedHost = false;
    if (h && typeof h.trigger === 'function') {
      triedHost = true;
      try { ok = h.trigger(kind, opts) !== false; } catch (e) { ok = false; }
    }
    if (!ok && !triedHost) { // engine event bus fallback (pre-existing API)
      var ev = { type: kind, viewer: opts.viewer, text: opts.text,
        coins: opts.coins || 0, count: opts.count };
      var tl = TL();
      try {
        if (tl && typeof tl.emit === 'function') ok = tl.emit(ev) !== false;
        else if (global.__tiklive && typeof global.__tiklive.inject === 'function') {
          ok = global.__tiklive.inject(ev) !== false;
        }
      } catch (e) { ok = false; }
    }
    status(ok ? 'Sent: ' + kind + (tier ? ' (' + tier + ')' : '') + '.'
              : 'Trigger failed — engine not ready.', !ok);
  }
  function presetName() {
    return (fields.presetName.value.trim() || fields.preset.value || '').trim();
  }
  function applyPreset(verb) {
    var name = presetName();
    if (!name) { status('Name the preset first.', true); return; }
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
    hostEl.hidden = true;
    hostEl.innerHTML =
      '<h2>HOST <button type="button" class="tl-fu-x" data-fu="close" ' +
        'aria-label="Close host panel">✕</button></h2>' +
      '<div class="tl-fu-note">Hidden from OBS unless ?host=1. Press H to toggle.</div>' +
      '<h3>TIKTOK LIVE</h3><form id="room-form"><div class="tl-fu-row">' +
      '<label for="room-handle">TikTok username</label><input id="room-handle" placeholder="@username" autocomplete="off" required></div>' +
      '<div class="tl-fu-row"><button>Connect</button><button type="button" id="room-stop">Disconnect</button>' +
      '<a href="?clean=1" target="_blank">Open overlay</a></div></form>' +
      '<div id="room-status" class="tl-fu-note" role="status"></div>' +

      '<h3>ROUND</h3>' +
      '<div class="tl-fu-row"><button type="button" data-fu="pause">⏸ Pause</button></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-roundsecs">⏱ Round secs</label>' +
        '<input id="tl-fu-roundsecs" type="number" min="0" step="5" ' +
        'placeholder="0 = game default"></div>' +
      '<div class="tl-fu-row"><label class="tl-fu-wide" for="tl-fu-goaltarget">' +
        '🎯 Goal target (0=game default)</label>' +
        '<input id="tl-fu-goaltarget" type="number" min="0" step="1" ' +
        'placeholder="0 = game default"></div>' +
      '<div class="tl-fu-note">Goal target is a no-op in games that don\'t read ' +
        'TikLive.goalTarget(); wired games apply it at the next goal reset.</div>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="mult" data-m="1">1×</button>' +
        '<button type="button" data-fu="mult" data-m="2">2×</button>' +
        '<button type="button" data-fu="mult" data-m="3">3× ⚡ sudden death</button></div>' +

      '<h3>MANUAL TRIGGER</h3>' +
      '<div class="tl-fu-row">' +
        '<button type="button" data-fu="trig" data-k="like">❤️ Like ×10</button>' +
        '<button type="button" data-fu="trig" data-k="comment">💬 Comment</button></div>' +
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
        '<input id="tl-fu-cd-comment" type="number" min="0" step="0.5" placeholder="off"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-cd-gift">🎁 Gift</label>' +
        '<input id="tl-fu-cd-gift" type="number" min="0" step="0.5" placeholder="off"></div>' +
      '<div class="tl-fu-row"><label for="tl-fu-cd-like">❤️ Like</label>' +
        '<input id="tl-fu-cd-like" type="number" min="0" step="0.5" placeholder="off"></div>' +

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
      presetName: q('tl-fu-preset-name'), tts: q('tl-fu-tts'),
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
      else if (act === 'trig') trigger(b.getAttribute('data-k'), b.getAttribute('data-t'));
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
      safeEl.hidden = !fields.safe.checked;
      document.body.classList.toggle('tl-fu-safe-on', fields.safe.checked);
    });
    return hostEl;
  }
  function toggleHost(force) {
    var open = typeof force === 'boolean' ? force : hostEl.hidden;
    hostEl.hidden = !open;
    if (open) fillHost();
    return open;
  }

  // ------------------------------------------------------------ boot
  function build() {
    root = mk('div');
    root.id = 'tl-fu-root';
    legendEl = mk('div'); legendEl.id = 'tl-fu-legend';
    legendEl.setAttribute('aria-label', 'How to play');
    mvpEl = mk('div'); mvpEl.id = 'tl-fu-mvp'; mvpEl.hidden = true;
    safeEl = mk('div'); safeEl.id = 'tl-fu-safe';
    safeEl.hidden = params.get('safe') !== '1';
    safeEl.innerHTML =
      '<div class="tl-fu-zone tl-fu-zone-top"><b>HEADER</b></div>' +
      '<div class="tl-fu-zone tl-fu-zone-a"><b>CHAT</b></div>' +
      '<div class="tl-fu-zone tl-fu-zone-b"><b>ICONS</b></div>';
    root.appendChild(legendEl);
    root.appendChild(mvpEl);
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
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.key || e.key.toLowerCase() !== 'h') return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' || t.isContentEditable)) return;
      toggleHost();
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
    if (params.get('host') === '1') toggleHost(true);
    refresh();
    // game script may register SETTINGS just after boot; catch it early,
    // then settle into the 1s poll (MVP cadence + API arrival).
    setTimeout(refresh, 250);
    setTimeout(refresh, 750);
    setInterval(refresh, 1000);
  }
  function refresh() {
    try {
      var tl = TL();
      if (tl && !tl.featuresUI) tl.featuresUI = api;
      renderLegend();
      renderMvp();
      layout();
      if (!hostEl.hidden) { refreshPresets(false); syncHostButtons(); }
    } catch (e) { /* features UI must never break a game */ }
  }
  var api = {
    toggleHost: function (force) { return toggleHost(force); },
    showSafe: function (on) {
      safeEl.hidden = !on;
      document.body.classList.toggle('tl-fu-safe-on', !!on);
      if (fields.safe) fields.safe.checked = !!on;
      queueLayout();
    },
    layout: function () { layout(); },
    layoutProbe: layoutProbe,
    refresh: refresh
  };
  global.TikLiveFeaturesUI = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})(window);
