// TikLive shared engine — plain JS, no build step, no dependencies.
// Loaded by every game via <script src="../../engine/tiklive.js"></script>.
// Provides: event bus (event shape v2 + spam/profanity gate), gift tiers,
// host config/presets, viewer identity + canvas avatars, 1080x1920 stage
// scaling, HUD helpers, priority action queue, rate limiting, like batching,
// simulator, state persistence, audio bus + opt-in TTS, gift tally, host
// controls, and the real-connector hook (see docs/CONNECTOR.md).
(function (global) {
  'use strict';

  var VERSION = '1.6.0'; // LiveMini.games: compatible engine upgrade
  var BRAND = 'LiveMini.games';
  // These labels distinguish the built-in simulator and host controls from
  // other observed inputs. A browser label is never proof of paid gifts.
  function eventSource(value) {
    return value === 'practice' || value === 'host' ? value : 'unverified';
  }
  function safeNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }
  function safeKey(k) {
    return k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
  }

  // ---------------------------------------------------------- host config
  // TikLive.config — host overrides applied LIVE (no restart) and persisted
  // to localStorage. Defaults reproduce pre-pass-11 mechanics exactly:
  // multiplier 1 (coins untouched), gift cooldowns 0 (off), not paused.
  //   config.get() / get('multiplier') / get('cooldowns.ttsMs')
  //   config.set('multiplier', 2) / set({keyword:'GO', paused:true})
  //   config.savePreset(name) / applyPreset(name) / listPresets() /
  //   deletePreset(name) / reset() / onChange(fn)
  // Presets snapshot everything except `paused` (swapping a preset must
  // never freeze or unfreeze a round by surprise).
  var CONFIG_KEY = 'tiklive:config:v1';
  var PRESETS_KEY = 'tiklive:config:presets:v1';
  function configDefaults() {
    return {
      tierThresholds: { smallMax: 99, mediumMax: 499 }, // small 1-99, medium 100-499, large 500+
      giftTierRemap: {},   // giftName (case-insensitive) or giftId -> 'small'|'medium'|'large'
      keyword: '',         // host join/command keyword, read by UI/games via config
      roundSeconds: 0,     // host round-length override; 0 = game default
                           // (games read TikLive.roundSeconds(theirDefault);
                           //  mechanics unchanged until a game wires it)
      goalTarget: 0,       // host goal-target override; 0 = game default
                           // (games read TikLive.goalTarget(theirDefault);
                           //  no-op in games that never read it)
      goalTargets: [],     // pass-15: explicit milestone list for goal-array
                           // games (088/111/119); [] = scale by goalTarget
                           // via TikLive.goalScale(theirDefaults)
      cooldowns: {
        commentDedupeMs: 1200, // same viewer + same text inside window = duplicate
        giftMs: 0,             // per-viewer gift gate, 0 = off
        likeMs: 0,             // per-viewer like gate, 0 = off
        giftByTier: { small: 0, medium: 0, large: 0 },
        giftByName: {},        // giftName -> ms
        ttsMs: 3000            // min gap between spoken lines (low/normal pri)
      },
      multiplier: 1,       // >1 scales gift coins in emit (see emit notes)
      paused: false,       // host pause: events held, replayed on resume
      profanity: 'mask',   // 'mask' | 'block' (drop comment) | 'off'
      blockedWords: [],    // extra words that always drop a comment
      dedupe: true,
      emojiSpam: true,
      platformBadges: 'non-tiktok' // 'non-tiktok' | 'all' | 'off'
    };
  }
  function clone(o) {
    try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; }
  }
  function mergeConfig(base, over) {
    if (!over || typeof over !== 'object') return base;
    Object.keys(over).forEach(function (k) {
      if (!safeKey(k)) return;
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) &&
          base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        mergeConfig(base[k], over[k]);
      } else if (over[k] !== undefined) {
        base[k] = clone(over[k]);
      }
    });
    return base;
  }
  function loadJson(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage unavailable */ }
  }
  var cfg = mergeConfig(configDefaults(), loadJson(CONFIG_KEY));
  var configListeners = [];
  function sanitiseConfig() {
    var t = cfg.tierThresholds || (cfg.tierThresholds = { smallMax: 99, mediumMax: 499 });
    t.smallMax = Math.max(0, Number(t.smallMax) || 99);
    t.mediumMax = Math.max(t.smallMax, Number(t.mediumMax) || 499);
    cfg.multiplier = Math.max(0, Math.min(10, Number(cfg.multiplier) || 1));
    if (cfg.multiplier === 0) cfg.multiplier = 1; // 0 would zero every gift; treat as unset
    cfg.paused = !!cfg.paused;
    cfg.keyword = String(cfg.keyword || '');
    cfg.roundSeconds = Math.max(0, Math.min(3600, Math.round(Number(cfg.roundSeconds) || 0)));
    cfg.goalTarget = Math.max(0, Math.min(1000000000, Math.round(Number(cfg.goalTarget) || 0)));
    // pass-15 goalTargets: finite, >=0, strictly increasing (0 allowed as
    // a base stage, e.g. 111 stages[0].at); anything else drops to [].
    cfg.goalTargets = (Array.isArray(cfg.goalTargets) ? cfg.goalTargets : [])
      .map(function (v) { return Math.round(Number(v)); })
      .filter(function (v, i, a) {
        return isFinite(v) && v >= 0 && v <= 1000000000 && (i === 0 || v > a[i - 1]);
      }).slice(0, 32);
    if (['mask', 'block', 'off'].indexOf(cfg.profanity) < 0) cfg.profanity = 'mask';
    if (!Array.isArray(cfg.blockedWords)) cfg.blockedWords = [];
    if (!cfg.giftTierRemap || typeof cfg.giftTierRemap !== 'object') cfg.giftTierRemap = {};
    Object.keys(cfg.giftTierRemap).forEach(function (k) {
      if (['small', 'medium', 'large'].indexOf(cfg.giftTierRemap[k]) < 0) delete cfg.giftTierRemap[k];
    });
    var cd = cfg.cooldowns || (cfg.cooldowns = configDefaults().cooldowns);
    ['commentDedupeMs', 'giftMs', 'likeMs', 'ttsMs'].forEach(function (k) {
      cd[k] = Math.max(0, Number(cd[k]) || 0);
    });
    if (!cd.giftByTier) cd.giftByTier = { small: 0, medium: 0, large: 0 };
    if (!cd.giftByName) cd.giftByName = {};
    // Mirrors for the features-ui host panel's key names (read side);
    // configSet translates the same names back on write.
    cfg.giftNameTiers = clone(cfg.giftTierRemap);
    cfg.giftRemap = {};
    Object.keys(cfg.giftTierRemap).forEach(function (name) {
      if (!cfg.giftRemap[cfg.giftTierRemap[name]]) cfg.giftRemap[cfg.giftTierRemap[name]] = name;
    });
    cfg.joinKeyword = cfg.keyword;
    cfg.smallMax = t.smallMax;
    cfg.mediumMax = t.mediumMax;
    cd.commentMs = cd.commentDedupeMs;
    cfg.likeCooldownMs = cd.likeMs; // features-ui flat alias (read side)
  }
  sanitiseConfig();
  function notifyConfig(changedKey) {
    saveJson(CONFIG_KEY, cfg);
    configListeners.slice().forEach(function (fn) {
      try { fn(clone(cfg), changedKey); } catch (e) { console.error('[tiklive] config listener error', e); }
    });
    try {
      document.dispatchEvent(new CustomEvent('tiklive:config', { detail: { key: changedKey, config: clone(cfg) } }));
    } catch (e) { /* non-DOM context */ }
  }
  function configGet(key) {
    if (!key) return clone(cfg);
    var parts = String(key).split('.'), cur = cfg;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return clone(cur);
  }
  function configSet(key, value) {
    if (key && typeof key === 'object') {
      mergeConfig(cfg, key);
      // features-ui alias keys -> canonical (replace semantics for remaps)
      if (key.giftNameTiers && typeof key.giftNameTiers === 'object') {
        cfg.giftTierRemap = clone(key.giftNameTiers);
      } else if (key.giftRemap && typeof key.giftRemap === 'object') {
        cfg.giftTierRemap = {};
        Object.keys(key.giftRemap).forEach(function (tierName) {
          if (key.giftRemap[tierName]) cfg.giftTierRemap[String(key.giftRemap[tierName])] = tierName;
        });
      }
      if (key.cooldowns && key.cooldowns.commentMs != null) {
        cfg.cooldowns.commentDedupeMs = Number(key.cooldowns.commentMs) || 0;
      }
      if (key.likeCooldownMs != null && !(key.cooldowns && key.cooldowns.likeMs != null)) {
        cfg.cooldowns.likeMs = Number(key.likeCooldownMs) || 0;
      }
      if (key.joinKeyword != null && key.keyword == null) cfg.keyword = String(key.joinKeyword);
      if (key.smallMax != null && !key.tierThresholds) cfg.tierThresholds.smallMax = key.smallMax;
      if (key.mediumMax != null && !key.tierThresholds) cfg.tierThresholds.mediumMax = key.mediumMax;
      sanitiseConfig();
      if (key.ttsEnabled != null && typeof ttsApi !== 'undefined' && ttsApi) ttsApi.setEnabled(!!key.ttsEnabled);
      notifyConfig(Object.keys(key).join(','));
      return clone(cfg);
    }
    var parts = String(key).split('.'), cur = cfg;
    if (!parts.every(safeKey)) throw new Error('Invalid configuration key');
    for (var i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = clone(value);
    if (key === 'giftNameTiers' && value && typeof value === 'object') cfg.giftTierRemap = clone(value);
    if (key === 'joinKeyword') cfg.keyword = String(value || '');
    if (key === 'cooldowns.commentMs') cfg.cooldowns.commentDedupeMs = Number(value) || 0;
    if (key === 'likeCooldownMs') cfg.cooldowns.likeMs = Number(value) || 0;
    sanitiseConfig();
    if (key === 'ttsEnabled' && typeof ttsApi !== 'undefined' && ttsApi) ttsApi.setEnabled(!!value);
    notifyConfig(String(key));
    return clone(cfg);
  }
  var configApi = {
    get: configGet,
    set: configSet,
    reset: function () {
      var wasPaused = cfg.paused;
      cfg = configDefaults();
      cfg.paused = wasPaused;
      sanitiseConfig();
      notifyConfig('reset');
      return clone(cfg);
    },
    onChange: function (fn) {
      configListeners.push(fn);
      return function () { configListeners = configListeners.filter(function (f) { return f !== fn; }); };
    },
    savePreset: function (name) {
      var presets = loadJson(PRESETS_KEY) || {};
      var snap = clone(cfg);
      delete snap.paused;
      presets[String(name)] = snap;
      saveJson(PRESETS_KEY, presets);
      return Object.keys(presets);
    },
    applyPreset: function (name) {
      var presets = loadJson(PRESETS_KEY) || {};
      if (!presets[String(name)]) return false;
      var wasPaused = cfg.paused;
      cfg = mergeConfig(configDefaults(), clone(presets[String(name)]));
      cfg.paused = wasPaused;
      sanitiseConfig();
      notifyConfig('preset:' + name);
      return true;
    },
    listPresets: function () { return Object.keys(loadJson(PRESETS_KEY) || {}); },
    deletePreset: function (name) {
      var presets = loadJson(PRESETS_KEY) || {};
      delete presets[String(name)];
      saveJson(PRESETS_KEY, presets);
      return Object.keys(presets);
    }
  };
  // Object form for the host panel: config.presets.{save,load,list,delete}
  configApi.presets = {
    save: configApi.savePreset,
    load: configApi.applyPreset,
    apply: configApi.applyPreset,
    list: configApi.listPresets,
    delete: configApi.deletePreset
  };

  // ---------------------------------------------------------------- gift tiers
  // Thresholds live in config (host-editable live). Games read tier(coins);
  // tier(coins, giftName) / tier(ev) also apply the host gift->tier remap.
  function tierForCoins(coins) {
    coins = Number(coins) || 0;
    if (coins <= cfg.tierThresholds.smallMax) return 'small';
    if (coins <= cfg.tierThresholds.mediumMax) return 'medium';
    return 'large';
  }
  function remappedTier(giftName, giftId) {
    var remap = cfg.giftTierRemap || {};
    if (giftId && remap[String(giftId)]) return remap[String(giftId)];
    if (giftName) {
      var want = String(giftName).toLowerCase();
      var keys = Object.keys(remap);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === want) return remap[keys[i]];
      }
    }
    return null;
  }
  function tier(coins, giftName) {
    if (coins && typeof coins === 'object') { // tier(event)
      return remappedTier(coins.giftName, coins.giftId) || tierForCoins(coins.coins);
    }
    return remappedTier(giftName, null) || tierForCoins(coins);
  }
  function setTierThresholds(smallMax, mediumMax) {
    configSet('tierThresholds', { smallMax: smallMax, mediumMax: mediumMax });
  }
  // Host round-length knob: config.roundSeconds (0 = game default).
  // Games opt in with TikLive.roundSeconds(SETTINGS.roundSeconds) at
  // round start (and may listen for 'tiklive:config' to apply live);
  // until a game reads it, the knob changes nothing — by design.
  function roundSeconds(defaultSec) {
    var v = Number(cfg.roundSeconds) || 0;
    return v > 0 ? v : defaultSec;
  }
  // Host goal-target knob: config.goalTarget (0 = game default), mirroring
  // roundSeconds. Goal/endless games opt in with
  // TikLive.goalTarget(SETTINGS.goalTarget) at round/goal reset (and may
  // listen for 'tiklive:config' to apply live); until a game reads it,
  // the knob changes nothing — by design. Presets snapshot it with the
  // rest of config (savePreset clones cfg), so it round-trips for free.
  function goalTarget(defaultTarget) {
    var v = Number(cfg.goalTarget) || 0;
    return v > 0 ? v : defaultTarget;
  }
  // Pass-15 goal-array support (088 cityGoals, 111 stage thresholds,
  // 119 stage goals): TikLive.goalScale(defaultsArray) returns a NEW
  // array of the same length. Precedence: explicit config.goalTargets
  // (host field accepts "100,300,600"; zipped by index, missing tail
  // entries scale from the last explicit ratio) > config.goalTarget as
  // the desired FIRST POSITIVE milestone (rest scale proportionally,
  // ratios preserved, rounded, strictly increasing; a leading 0 base
  // stage stays 0) > defaults unchanged. Defaults are never mutated,
  // so goalScale(defaults) with no host override is identity-valued.
  // Games read it at goal/stage reset like goalTarget().
  function goalScale(defaults) {
    if (!Array.isArray(defaults) || !defaults.length) return defaults;
    var base = defaults.map(function (v) { return Number(v) || 0; });
    var out = null;
    var explicit = cfg.goalTargets || [];
    if (explicit.length) {
      var lastRatio = 1;
      out = base.map(function (v, i) {
        if (i < explicit.length) {
          if (v > 0 && explicit[i] > 0) lastRatio = explicit[i] / v;
          return explicit[i];
        }
        return Math.round(v * lastRatio);
      });
    } else if ((Number(cfg.goalTarget) || 0) > 0) {
      var firstPos = base.filter(function (v) { return v > 0; })[0] || 0;
      if (firstPos > 0) {
        var ratio = (Number(cfg.goalTarget) || 0) / firstPos;
        out = base.map(function (v) { return v > 0 ? Math.round(v * ratio) : v; });
      }
    }
    if (!out) return base.slice();
    // enforce strictly increasing positive milestones after rounding
    for (var i = 1; i < out.length; i++) {
      if (out[i] > 0 && out[i] <= out[i - 1]) out[i] = out[i - 1] + 1;
    }
    return out;
  }

  // ------------------------------------------------------- profanity / spam
  // Mask by default (comment still plays, word unreadable); config
  // profanity:'block' drops the comment instead; 'off' disables. Host
  // blockedWords always drop. Detection is word-boundary + light leetspeak
  // normalisation, so "class"/"Scunthorpe"-style substrings never fire.
  var PROFANITY = ['fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dickhead',
    'pussy', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'cock',
    'wanker', 'motherfucker', 'bullshit', 'dumbass', 'jackass', 'piss off'];
  function deleet(token) {
    return token.toLowerCase()
      .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e')
      .replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
      .replace(/@/g, 'a').replace(/\$/g, 's').replace(/[^a-z]/g, '');
  }
  function isProfaneToken(token, extra) {
    var t = deleet(token);
    if (!t) return false;
    var list = extra ? PROFANITY.concat(extra) : PROFANITY;
    for (var i = 0; i < list.length; i++) {
      var w = deleet(list[i]);
      // exact word or common suffixes (fucking, shits, bitches...)
      if (t === w || t === w + 's' || t === w + 'es' || t === w + 'ing' ||
          t === w + 'ed' || t === w + 'er' || t === w + 'ers') return true;
    }
    return false;
  }
  // Returns {text, hits} with profane tokens masked, or hits>0 unmasked
  // when mode is 'block'/'off' handled by caller via findProfanity.
  function maskProfanity(text) {
    var hits = 0;
    var out = String(text).replace(/[A-Za-z0-9@$]+/g, function (tok) {
      if (isProfaneToken(tok)) { hits++; return tok.charAt(0) + new Array(tok.length).join('\u2022'); }
      return tok;
    });
    return { text: out, hits: hits };
  }
  function hasBlockedWord(text) {
    var words = cfg.blockedWords || [];
    if (!words.length) return false;
    var toks = String(text).split(/[^A-Za-z0-9@$]+/);
    for (var i = 0; i < toks.length; i++) {
      if (toks[i] && isProfaneToken(toks[i], words) &&
          words.some(function (w) { return deleet(w) === deleet(toks[i]) ||
            deleet(toks[i]).indexOf(deleet(w)) === 0; })) return true;
    }
    return false;
  }
  // Emoji-only spam: no alphanumerics AND (long, or one symbol hammered).
  // A single flag / heart / "🔥🔥" is a legit vote in several games and
  // always passes; "🔥🔥🔥🔥🔥🔥" or a wall of emoji does not.
  function isEmojiSpam(text) {
    var t = String(text).trim();
    if (!t || /[A-Za-z0-9]/.test(t)) return false;
    var cps = Array.from(t.replace(/\s+/g, ''));
    if (cps.length >= 8) return true;
    var run = 1;
    for (var i = 1; i < cps.length; i++) {
      run = cps[i] === cps[i - 1] ? run + 1 : 1;
      if (run >= 6) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- event bus
  // Event shape v2 (back-compatible; v1 fields unchanged):
  // {type:'comment'|'like'|'gift'|'share'|'follow'|'join',
  //  viewer:{name, photoUrl, platform}, text, coins, count, at,
  //  giftName:'' , giftId:'', platform:'tiktok',   // v2, defaulted
  //  tier, baseCoins, multiplier}                  // gifts, engine-filled
  var handlers = Object.create(null);
  var eventLog = [];
  var MAX_LOG = 500;
  var connected = true; // simulated connection state; false = frozen
  var frozenQueue = []; // events held while disconnected/paused, replayed after
  var gateStats = { masked: 0, blocked: 0, duplicate: 0, emojiSpam: 0, giftCooldown: 0, likeCooldown: 0, held: 0 };
  var recentComments = {}; // viewerKey|text -> at (duplicate suppression)
  function commentWindow() {
    var cutoff = Date.now() - cfg.cooldowns.commentDedupeMs;
    return Object.fromEntries(Object.entries(recentComments).filter(([, at]) => at > cutoff));
  }
  function restoreCommentWindow(times) { recentComments = times || {}; }
  var lastLikes = {}; // viewerKey -> at (per-viewer like gate, pass-12)

  function on(type, fn) {
    if (!handlers[type]) handlers[type] = [];
    handlers[type].push(fn);
  }
  function off(type, fn) {
    if (!handlers[type]) return;
    handlers[type] = handlers[type].filter(function (f) { return f !== fn; });
  }
  function viewerKey(ev) {
    var v = ev.viewer || {};
    return (ev.platform || 'tiktok') + ':' + (v.id || String(v.name || 'Viewer').toLowerCase());
  }
  // Per-gift cooldown gate. Default config is all-zero = off, so mechanics
  // are unchanged until the host sets cooldowns.giftMs / giftByTier /
  // giftByName. Also usable standalone via TikLive.createGiftCooldown().
  function giftCooldownMs(ev, cd) {
    cd = cd || cfg.cooldowns;
    var ms = Number(cd.giftMs) || 0;
    if (cd.giftByTier && cd.giftByTier[ev.tier]) ms = Math.max(ms, Number(cd.giftByTier[ev.tier]) || 0);
    if (cd.giftByName && ev.giftName) {
      var want = String(ev.giftName).toLowerCase();
      Object.keys(cd.giftByName).forEach(function (k) {
        if (k.toLowerCase() === want) ms = Math.max(ms, Number(cd.giftByName[k]) || 0);
      });
    }
    return ms;
  }
  function createGiftCooldown(cdOverride) {
    var last = {};
    return {
      // true = allowed (and recorded); false = still cooling down.
      check: function (ev) {
        var ms = giftCooldownMs(ev, cdOverride);
        if (!ms) return true;
        var key = viewerKey(ev) + '|' + String(ev.giftName || ev.tier || 'gift').toLowerCase();
        var now = Date.now();
        if (last[key] && now - last[key] < ms) return false;
        last[key] = now;
        return true;
      },
      reset: function () { last = {}; }
    };
  }
  var giftGate = createGiftCooldown();
  // emit() gate, run before handlers (and before the event log):
  //  - paused/disconnected: event held and replayed on resume/reconnect
  //    (gates run at replay time, so nothing is double-counted/scaled)
  //  - profanity masked (or comment dropped in 'block' mode), blocked
  //    words dropped, viewer names masked too
  //  - duplicate comment: same viewer + same normalised text inside
  //    cooldowns.commentDedupeMs (default 1200ms) dropped. First copy
  //    always passes, so legit short commands ('A', 'B', keywords, flag
  //    emoji) work; only rapid repeats from the SAME viewer are cut.
  //  - emoji-only spam dropped (see isEmojiSpam; short emoji pass)
  //  - per-gift cooldown (off by default)
  //  - per-viewer like cooldown cooldowns.likeMs (off by default; a
  //    suppressed like event drops whole, count included)
  //  - multiplier: default 1 = coins untouched. Only when the host sets
  //    multiplier != 1 are gift coins scaled (ev.baseCoins keeps the
  //    original, ev.multiplier records the factor, tier follows scaled
  //    coins unless a gift remap pins it).
  // Host triggers pass {host:true} internally to bypass pause/dedupe/
  // cooldown (a host mashing the button means it), never profanity.
  function emit(ev, opts) {
    ev = normalise(ev);
    if (!ev) return false;
    var hostBypass = !!(opts && opts.host);
    ev.eventSource = eventSource(hostBypass ? 'host' :
      (opts && opts.eventSource) || ev.eventSource);
    // Queued events retain their label when replayed by flushHeld().
    if (!connected || (cfg.paused && !hostBypass)) {
      frozenQueue.push(ev);
      gateStats.held++;
      return false;
    }
    // profanity / blocked words (comments; names on every type)
    var nameMask = maskProfanity(ev.viewer.name);
    if (nameMask.hits && cfg.profanity !== 'off') {
      ev.viewer.name = nameMask.text;
      gateStats.masked += nameMask.hits;
    }
    if (ev.type === 'comment') {
      if (hasBlockedWord(ev.text)) { gateStats.blocked++; return false; }
      if (cfg.profanity !== 'off') {
        var m = maskProfanity(ev.text);
        if (m.hits) {
          gateStats.masked += m.hits;
          if (cfg.profanity === 'block') { gateStats.blocked++; return false; }
          ev.text = m.text;
        }
      }
      if (!hostBypass && cfg.emojiSpam && isEmojiSpam(ev.text)) {
        gateStats.emojiSpam++;
        return false;
      }
      if (!hostBypass && cfg.dedupe && cfg.cooldowns.commentDedupeMs > 0) {
        var dkey = viewerKey(ev) + '|' + ev.text.trim().toLowerCase().replace(/\s+/g, ' ');
        var now = Date.now();
        if (recentComments[dkey] && now - recentComments[dkey] < cfg.cooldowns.commentDedupeMs) {
          gateStats.duplicate++;
          return false;
        }
        recentComments[dkey] = now;
        // opportunistic prune so the map cannot grow unbounded on a long stream
        if (Object.keys(recentComments).length > 2000) {
          Object.keys(recentComments).forEach(function (k) {
            if (now - recentComments[k] > cfg.cooldowns.commentDedupeMs) delete recentComments[k];
          });
        }
      }
    }
    if (ev.type === 'like' && !hostBypass && cfg.cooldowns.likeMs > 0) {
      var lkey = viewerKey(ev), lnow = Date.now();
      if (lastLikes[lkey] && lnow - lastLikes[lkey] < cfg.cooldowns.likeMs) {
        gateStats.likeCooldown++;
        return false;
      }
      lastLikes[lkey] = lnow;
      if (Object.keys(lastLikes).length > 2000) {
        Object.keys(lastLikes).forEach(function (k) {
          if (lnow - lastLikes[k] > cfg.cooldowns.likeMs) delete lastLikes[k];
        });
      }
    }
    if (ev.type === 'gift') {
      if (!ev._tlScaled) {
        ev.baseCoins = ev.coins;
        ev.multiplier = cfg.multiplier;
        if (cfg.multiplier !== 1) ev.coins = Math.round(ev.coins * cfg.multiplier);
        ev._tlScaled = true;
      }
      ev.tier = remappedTier(ev.giftName, ev.giftId) || tierForCoins(ev.coins);
      if (!hostBypass && !giftGate.check(ev)) { gateStats.giftCooldown++; return false; }
      recordGift(ev);
    }
    rememberViewer(ev);
    eventLog.push(ev);
    if (eventLog.length > MAX_LOG) eventLog.shift();
    var played = global.crowdGoal ? global.crowdGoal.play(ev) : ev;
    var list = handlers[ev.type] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](played); } catch (e) { console.error('[tiklive] handler error', e); }
    }
    var any = handlers['*'] || [];
    for (var j = 0; j < any.length; j++) {
      try { any[j](ev); } catch (e) { console.error('[tiklive] handler error', e); }
    }
    return true;
  }
  function normalise(ev) {
    if (!ev || typeof ev.type !== 'string' || !ev.type) return null;
    // Preserve existing event identity and mechanics; tolerate missing or
    // malformed viewer values without crashing the shared event bus.
    if (typeof ev.viewer === 'string') ev.viewer = { name: ev.viewer };
    else if (!ev.viewer || typeof ev.viewer !== 'object') ev.viewer = {};
    ev.viewer.name = String(ev.viewer.name || 'Viewer');
    ev.viewer.photoUrl = ev.viewer.photoUrl || '';
    ev.text = typeof ev.text === 'string' ? ev.text : '';
    ev.coins = safeNumber(ev.coins, 0);
    ev.count = safeNumber(ev.count, 1) || 1;
    ev.at = safeNumber(ev.at, Date.now()) || Date.now();
    // v2 defaults (adapters may omit; games may always read them)
    ev.giftName = ev.giftName != null ? String(ev.giftName) : '';
    ev.giftId = ev.giftId != null ? String(ev.giftId) : '';
    ev.platform = String(ev.platform || ev.viewer.platform || 'tiktok').toLowerCase();
    ev.viewer.platform = ev.platform;
    if (ev.type === 'gift' && !ev._tlScaled) {
      ev.baseCoins = ev.coins;
      ev.multiplier = 1;
      ev.tier = remappedTier(ev.giftName, ev.giftId) || tierForCoins(ev.coins);
    }
    return ev;
  }

  // ------------------------------------------------------------- gift tally
  // Engine-side contributor tally fed by emit() gift events, so a live
  // MVP strip needs no game code. TikLive.tally(n) ->
  // {top:[{name,photoUrl,platform,coins,gifts,streak,bestStreak,lastTier,
  //        lastGiftAt}], mvp, streak:{name,count,...}|null,
  //  totalCoins, totalGifts}
  // Streak = consecutive gift events from one viewer (another sender, or
  // a >60s gap, resets it to 1). Coins are post-multiplier, as dispatched.
  var tallyMap = {};
  var tallyTotalCoins = 0, tallyTotalGifts = 0;
  function newSourceTallies() {
    return {
      practice: { gifts: 0, baseCoins: 0, gameCoins: 0 },
      host: { gifts: 0, baseCoins: 0, gameCoins: 0 },
      unverified: { gifts: 0, baseCoins: 0, gameCoins: 0 }
    };
  }
  var tallySources = newSourceTallies();
  var tallyBaseCoins = 0;
  var streakKey = null, streakCount = 0, streakAt = 0;
  function recordGift(ev) {
    var key = viewerKey(ev);
    var row = tallyMap[key] || (tallyMap[key] = {
      name: ev.viewer.name, photoUrl: ev.viewer.photoUrl || '',
      platform: ev.platform, coins: 0, gifts: 0,
      streak: 0, bestStreak: 0, lastTier: '', lastGiftAt: 0
    });
    row.name = ev.viewer.name;
    if (ev.viewer.photoUrl) row.photoUrl = ev.viewer.photoUrl;
    row.coins += ev.coins;
    row.gifts += 1;
    row.lastTier = ev.tier;
    row.lastGiftAt = ev.at;
    if (streakKey === key && ev.at - streakAt <= 60000) streakCount++;
    else { streakKey = key; streakCount = 1; }
    streakAt = ev.at;
    row.streak = streakCount;
    if (streakCount > row.bestStreak) row.bestStreak = streakCount;
    tallyTotalCoins += ev.coins;
    tallyTotalGifts += 1;
    var base = safeNumber(ev.baseCoins, 0);
    tallyBaseCoins += base;
    var bucket = tallySources[eventSource(ev.eventSource)];
    bucket.gifts++;
    bucket.baseCoins += base;
    bucket.gameCoins += ev.coins;
  }
  function tally(n) {
    var rows = Object.keys(tallyMap).map(function (k) { return clone(tallyMap[k]); });
    rows.sort(function (a, b) { return b.coins - a.coins || b.gifts - a.gifts; });
    var top = rows.slice(0, n || 10);
    var streakRow = null;
    if (streakKey && tallyMap[streakKey] && streakCount > 1) {
      streakRow = clone(tallyMap[streakKey]);
      streakRow.count = streakCount;
    }
    return {
      top: top,
      mvp: top[0] || null,
      streak: streakRow,
      totalCoins: tallyTotalCoins,
      totalGifts: tallyTotalGifts,
      // Old fields remain gameplay values (including all sources).
      // Added counters are observed event values, not verified payouts.
      totalBaseCoins: tallyBaseCoins,
      bySource: clone(tallySources)
    };
  }
  tally.reset = function () {
    tallyMap = {}; tallyTotalCoins = 0; tallyTotalGifts = 0;
    tallyBaseCoins = 0; tallySources = newSourceTallies();
    streakKey = null; streakCount = 0; streakAt = 0;
  };

  // ------------------------------------------------------------- viewer identity
  // Photo registry: emit() remembers each accepted viewer's photoUrl by
  // platform+name (plus a name-only fallback). Many games draw entity
  // name-tags from a bare name string; drawAvatar/avatarHTML resolve the
  // photo through this registry so those tags show the real PFP without
  // every call site threading the viewer object through.
  var viewerPhotos = {}; // 'platform:name' | 'any:name' -> {photoUrl, platform}
  function rememberViewer(ev) {
    var v = ev.viewer || {};
    if (!v.name || !v.photoUrl) return;
    if (Object.keys(viewerPhotos).length > 1000) viewerPhotos = {};
    var rec = { photoUrl: String(v.photoUrl), platform: ev.platform || 'tiktok' };
    viewerPhotos[rec.platform + ':' + String(v.name).toLowerCase()] = rec;
    viewerPhotos['any:' + String(v.name).toLowerCase()] = rec;
  }
  function viewerPhoto(name, platform) {
    if (!name) return '';
    var key = String(name).toLowerCase();
    var rec = (platform && viewerPhotos[String(platform).toLowerCase() + ':' + key]) ||
      viewerPhotos['any:' + key];
    return rec ? rec.photoUrl : '';
  }
  // Shallow copy with photoUrl/platform filled from the registry when the
  // caller only had a name. Never mutates the caller's object.
  function resolveViewer(viewer) {
    if (!viewer || viewer.photoUrl || !viewer.name) return viewer;
    var key = String(viewer.name).toLowerCase();
    var rec = (viewer.platform &&
      viewerPhotos[String(viewer.platform).toLowerCase() + ':' + key]) ||
      viewerPhotos['any:' + key];
    if (!rec) return viewer;
    var out = {};
    Object.keys(viewer).forEach(function (k) { out[k] = viewer[k]; });
    out.photoUrl = rec.photoUrl;
    if (!out.platform) out.platform = rec.platform;
    return out;
  }
  function colorFor(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return 'hsl(' + (h % 360) + ', 70%, 55%)';
  }
  function initialOf(name) {
    return (name.trim().charAt(0) || '?').toUpperCase();
  }
  function viewerFrom(name) {
    return { name: name, photoUrl: '', color: colorFor(name) };
  }
  // Platform badge (multi-platform merging): shown for non-TikTok viewers
  // by default so single-platform games look unchanged; config
  // platformBadges:'all' badges everyone, 'off' badges nobody.
  var PLATFORM_BADGES = {
    tiktok: { label: '\u266A', bg: '#000000' },
    youtube: { label: '\u25B6', bg: '#ff0033' },
    twitch: { label: 'TW', bg: '#9146ff' },
    host: { label: 'H', bg: '#f59e0b' }
  };
  function platformBadge(platform) {
    var p = String(platform || '').toLowerCase();
    if (!p || cfg.platformBadges === 'off') return null;
    if (p === 'tiktok' && cfg.platformBadges !== 'all') return null;
    return PLATFORM_BADGES[p] || { label: p.charAt(0).toUpperCase(), bg: '#555555' };
  }
  // Avatar HTML: photo when available, initial-in-coloured-circle fallback.
  // Never emits a broken image: onerror swaps to the fallback inline.
  // A small platform badge sits bottom-right when platformBadge() applies.
  function avatarHTML(viewer, size) {
    viewer = resolveViewer(viewer);
    size = Math.max(1, Math.min(2000, safeNumber(size, 48) || 48));
    var name = (viewer && viewer.name) || 'Viewer';
    var color = String((viewer && viewer.color) || colorFor(name));
    // A color may be CSS text, but not HTML/attribute markup.
    if (!/^[#(),.% a-zA-Z0-9+-]+$/.test(color)) color = colorFor(name);
    var init = initialOf(name);
    var style = 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;flex:0 0 auto;';
    var inner;
    if (viewer && viewer.photoUrl) {
      var url = escapeHtml(String(viewer.photoUrl));
      inner = '<span class="tl-avatar" style="display:block;' + style + 'overflow:hidden;">' +
        '<img src="' + url + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" ' +
        'onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline-flex\';">' +
        '<span class="tl-avatar-fallback" style="display:none;' + style +
        'background:' + color + ';color:#fff;align-items:center;justify-content:center;' +
        'font-weight:700;font-size:' + Math.round(size * 0.45) + 'px;">' + escapeHtml(init) + '</span></span>';
    } else {
      inner = '<span class="tl-avatar-fallback" style="' + style +
        'background:' + color + ';color:#fff;display:inline-flex;align-items:center;' +
        'justify-content:center;font-weight:700;font-size:' + Math.round(size * 0.45) +
        'px;">' + escapeHtml(init) + '</span>';
    }
    var badge = platformBadge(viewer && viewer.platform);
    if (!badge) {
      return '<span style="display:inline-block;vertical-align:middle;flex:0 0 auto;">' + inner + '</span>';
    }
    var bs = Math.max(14, Math.round(size * 0.42));
    return '<span style="display:inline-block;position:relative;vertical-align:middle;flex:0 0 auto;' +
      'width:' + size + 'px;height:' + size + 'px;">' + inner +
      '<span class="tl-platform-badge" title="' + escapeHtml(String(viewer.platform)) + '" style="' +
      'position:absolute;right:-2px;bottom:-2px;width:' + bs + 'px;height:' + bs + 'px;' +
      'border-radius:50%;background:' + badge.bg + ';color:#fff;border:2px solid #fff;' +
      'display:inline-flex;align-items:center;justify-content:center;font-weight:800;' +
      'font-size:' + Math.max(8, Math.round(bs * 0.48)) + 'px;line-height:1;">' +
      escapeHtml(badge.label) + '</span></span>';
  }
  // Canvas avatars: cached, CORS-safe Image per photoUrl. Returns the
  // Image (check .complete && .naturalWidth before drawing) or null when
  // there is no photo / it failed (e.g. CORS) — caller draws the fallback.
  // crossOrigin='anonymous' keeps the canvas untainted when the CDN sends
  // CORS headers; when it doesn't, the load fails cleanly to initials
  // instead of tainting the canvas.
  var avatarCache = Object.create(null); // url -> {img, failed}
  var avatarCacheOrder = [];
  function avatarImage(viewer) {
    viewer = resolveViewer(viewer);
    var url = viewer && viewer.photoUrl ? String(viewer.photoUrl) : '';
    if (!url) return null;
    var hit = avatarCache[url];
    if (hit) return hit.failed ? null : hit.img;
    var img = new Image();
    var entry = { img: img, failed: false };
    avatarCache[url] = entry;
    avatarCacheOrder.push(url);
    if (avatarCacheOrder.length > 100) delete avatarCache[avatarCacheOrder.shift()];
    img.onerror = function () { entry.failed = true; };
    if (!/^(data|blob):/.test(url)) img.crossOrigin = 'anonymous';
    img.src = url;
    return img;
  }
  // Draw a round avatar centred at (x,y) radius r: photo (cover-cropped)
  // when loaded, else initial disc in the viewer's colour; platform badge
  // bottom-right under the same rule as avatarHTML. Returns true when the
  // photo was drawn, false when the initials fallback was. A bare
  // {name} viewer resolves its photo via the registry (see above).
  // opts.fallbackBg / opts.fallbackFg preserve a game's existing disc
  // colours when swapping its hand-drawn initial disc for drawAvatar.
  function drawAvatar(ctx, viewer, x, y, r, opts) {
    if (!ctx) return false;
    viewer = resolveViewer(viewer);
    var name = (viewer && viewer.name) || 'Viewer';
    var img = avatarImage(viewer);
    var drewPhoto = false;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
      var s = Math.max((r * 2) / img.naturalWidth, (r * 2) / img.naturalHeight);
      var w = img.naturalWidth * s, h = img.naturalHeight * s;
      try { ctx.drawImage(img, x - w / 2, y - h / 2, w, h); drewPhoto = true; }
      catch (e) { drewPhoto = false; }
    }
    if (!drewPhoto) {
      ctx.fillStyle = (opts && opts.fallbackBg) ||
        (viewer && viewer.color) || colorFor(name);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.fillStyle = (opts && opts.fallbackFg) || '#fff';
      ctx.font = '700 ' + Math.round(r * 0.95) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initialOf(name), x, y + r * 0.04);
    }
    ctx.restore();
    var badge = platformBadge(viewer && viewer.platform);
    if (badge) {
      var br = Math.min(Math.max(6, r * 0.42), r * 0.62);
      var bx = x + r * 0.72, by = y + r * 0.72;
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = badge.bg;
      ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.07);
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '800 ' + Math.round(br * 0.95) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.label, bx, by + 1);
      ctx.restore();
    }
    return drewPhoto;
  }
  // Pass-16 (army-live study): PFP-head character body. Draws a themed
  // chibi body (torso in viewer/accent colour, belt, swinging arms/legs)
  // with the viewer's photo as the head — identity as the character,
  // beyond an avatar disc. (x,y) = feet centre, h = total height px.
  // opts: {body, accent, walk (phase rad; omit = idle), flip, label}
  // Returns true when the photo head was drawn.
  function drawAvatarHead(ctx, viewer, x, y, h, opts) {
    if (!ctx || !(h > 0)) return false;
    opts = opts || {};
    viewer = resolveViewer(viewer);
    var name = (viewer && viewer.name) || 'Viewer';
    var body = opts.body || (viewer && viewer.color) || colorFor(name);
    var accent = opts.accent || '#ffd32a';
    var swing = typeof opts.walk === 'number' ? Math.sin(opts.walk) : 0;
    var headR = h * 0.21, headY = y - h + headR;
    var torsoW = h * 0.42, torsoY = headY + headR * 0.82, torsoH = h * 0.34;
    ctx.save();
    if (opts.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.015, torsoW * 0.62, h * 0.035, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill();
    ctx.lineCap = 'round';
    [-1, 1].forEach(function (side) {
      var hipX = x + side * torsoW * 0.22;
      var footX = hipX + swing * side * h * 0.09;
      var footY = y - Math.max(0, swing * side) * h * 0.045;
      ctx.beginPath(); ctx.moveTo(hipX, torsoY + torsoH - 2);
      ctx.lineTo(footX, footY - h * 0.03);
      ctx.lineWidth = h * 0.085; ctx.strokeStyle = '#2b3350'; ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(footX + h * 0.02, footY - h * 0.015, h * 0.055, h * 0.028, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#141824'; ctx.fill();
    });
    [-1, 1].forEach(function (side) {
      var shX = x + side * torsoW * 0.5, shY = torsoY + torsoH * 0.16;
      var handX = shX + side * h * 0.05 - swing * side * h * 0.06;
      var handY = torsoY + torsoH * 0.92;
      ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(handX, handY);
      ctx.lineWidth = h * 0.075; ctx.strokeStyle = body; ctx.stroke();
      ctx.beginPath(); ctx.arc(handX, handY, h * 0.038, 0, Math.PI * 2);
      ctx.fillStyle = '#f2c79b'; ctx.fill();
    });
    var tx = x - torsoW / 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(tx, torsoY, torsoW, torsoH, h * 0.09);
    else ctx.rect(tx, torsoY, torsoW, torsoH);
    ctx.fillStyle = body; ctx.fill();
    ctx.lineWidth = Math.max(2, h * 0.014); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(tx + torsoW * 0.08, torsoY + torsoH * 0.30, torsoW * 0.84, h * 0.028);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(tx, torsoY + torsoH * 0.80, torsoW, torsoH * 0.16);
    ctx.fillStyle = accent;
    ctx.fillRect(x - h * 0.035, torsoY + torsoH * 0.815, h * 0.07, torsoH * 0.13);
    ctx.beginPath(); ctx.arc(x + torsoW * 0.28, torsoY + torsoH * 0.52, h * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill();
    ctx.restore();
    var drew = drawAvatar(ctx, viewer, x, headY, headR, opts);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, headY, headR, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, h * 0.018); ctx.strokeStyle = accent; ctx.stroke();
    if (opts.label) {
      ctx.font = '800 ' + Math.round(h * 0.13) + 'px system-ui, sans-serif';
      var tw = ctx.measureText(opts.label).width + h * 0.12;
      var ly = headY - headR - h * 0.10;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - tw / 2, ly - h * 0.085, tw, h * 0.17, h * 0.085);
      else ctx.rect(x - tw / 2, ly - h * 0.085, tw, h * 0.17);
      ctx.fillStyle = 'rgba(10,12,20,.72)'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(opts.label, x, ly + 1);
    }
    ctx.restore();
    return drew;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------------------------------------------------------------- stage
  // The game renders inside #stage (1080x1920). Scale it to fit any window.
  function fitStage() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    var scale = Math.min(window.innerWidth / 1080, window.innerHeight / 1920);
    stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }
  function initStage() {
    window.addEventListener('resize', fitStage);
    fitStage();
  }

  // ---------------------------------------------------------------- HUD helpers
  function el(tag, cls, html) {
    var d = document.createElement(tag || 'div');
    if (cls) d.className = cls;
    if (html !== undefined) d.innerHTML = html;
    return d;
  }
  // Progress bar. Returns {root, set(value, max), setLabel(text)}.
  function progressBar(label) {
    var root = el('div', 'tl-bar');
    var lab = el('div', 'tl-bar-label', escapeHtml(label || ''));
    var track = el('div', 'tl-bar-track');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', String(label || 'Progress'));
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', '0');
    var fill = el('div', 'tl-bar-fill');
    var val = el('div', 'tl-bar-value', '');
    track.appendChild(fill);
    root.appendChild(lab);
    root.appendChild(track);
    root.appendChild(val);
    return {
      root: root,
      set: function (value, max) {
        var v = Number(value), m = Number(max);
        var pct = Number.isFinite(v) && Number.isFinite(m) && m > 0
          ? Math.max(0, Math.min(100, (v / m) * 100)) : 0;
        fill.style.width = pct + '%';
        track.setAttribute('aria-valuenow', String(Math.round(pct)));
        val.textContent = fmtNum(value) + ' / ' + fmtNum(max);
      },
      setLabel: function (t) { lab.textContent = t; track.setAttribute('aria-label', String(t || 'Progress')); },
      setValueText: function (t) { val.textContent = t; }
    };
  }
  // Leaderboard. render(rows) where rows = [{name, photoUrl, value, color}].
  function leaderboard(maxRows) {
    var root = el('div', 'tl-leaderboard');
    function render(rows) {
      root.innerHTML = '';
      (rows || []).slice(0, maxRows || 5).forEach(function (r, i) {
        var row = el('div', 'tl-lb-row');
        row.innerHTML = '<span class="tl-lb-rank">' + (i + 1) + '</span> ' +
          avatarHTML(r, 36) +
          '<span class="tl-lb-name">' + escapeHtml(r.name || 'Viewer') + '</span>' +
          '<span class="tl-lb-value">' + fmtNum(r.value || 0) + '</span>';
        root.appendChild(row);
      });
      if (!rows || !rows.length) root.innerHTML = '<div class="tl-lb-empty">No entries yet</div>';
    }
    return { root: root, render: render };
  }
  // Scrolling event feed. push({viewer, text}) — newest on top.
  function feed(maxItems) {
    var root = el('div', 'tl-feed');
    function push(item) {
      var row = el('div', 'tl-feed-row');
      row.innerHTML = (item.viewer ? avatarHTML(item.viewer, 28) + ' ' : '') +
        '<span class="tl-feed-text">' + escapeHtml(item.text || '') + '</span>';
      root.insertBefore(row, root.firstChild);
      while (root.children.length > (maxItems || 6)) root.removeChild(root.lastChild);
    }
    return { root: root, push: push };
  }
  function fmtNum(n) {
    n = Number(n) || 0;
    return n.toLocaleString('en-US');
  }

  // ---------------------------------------------------------------- action queue
  // Priority-lane queue: effects play one at a time so a gift flood stays
  // readable. Back-compatible: push(item) is the old FIFO (lane 0).
  // push(item, pri) — higher pri runs sooner, FIFO within a lane.
  // pri may be a number or 'large'|'medium'|'small'|'free' (30/20/10/0,
  // matching gift tiers) or 'high'|'normal'|'low' (10/0/-10); item.pri /
  // item.priority work too. Item is {run:fn} (or a bare function).
  // Caps: opts.max (total pending, default 200), opts.maxPerLane,
  // opts.caps {lane: n}. When full, a higher-priority push evicts the
  // oldest lowest-priority item; otherwise the push is dropped.
  // push returns true if queued (or run immediately), false if dropped.
  function laneOf(pri) {
    if (typeof pri === 'number' && isFinite(pri)) return pri;
    var named = { large: 30, medium: 20, small: 10, free: 0, high: 10, normal: 0, low: -10 };
    return named[String(pri || '').toLowerCase()] || 0;
  }
  function createQueue(opts) {
    opts = opts || {};
    var minGapMs = opts.minGapMs || 250;
    var maxTotal = opts.max != null ? opts.max : 200;
    var maxPerLane = opts.maxPerLane != null ? opts.maxPerLane : Infinity;
    var caps = opts.caps || {};
    var q = []; // [{item, pri, seq}]
    var seq = 0;
    var busy = false;
    function laneCount(pri) {
      return q.filter(function (e) { return e.pri === pri; }).length;
    }
    function capFor(pri) {
      if (caps[pri] != null) return caps[pri];
      return maxPerLane;
    }
    function pump() {
      if (busy || !q.length) return;
      busy = true;
      q.sort(function (a, b) { return b.pri - a.pri || a.seq - b.seq; });
      var entry = q.shift();
      try {
        if (typeof entry.item === 'function') entry.item();
        else if (entry.item && entry.item.run) entry.item.run();
      } catch (e) { console.error('[tiklive] queue item error', e); }
      setTimeout(function () { busy = false; pump(); }, minGapMs);
    }
    return {
      push: function (item, pri) {
        var lane = laneOf(pri != null ? pri :
          (item && (item.pri != null ? item.pri : item.priority)));
        if (laneCount(lane) >= capFor(lane)) return false;
        if (q.length >= maxTotal) {
          // evict oldest item from the lowest lane if we outrank it
          var worst = -1;
          for (var i = 0; i < q.length; i++) {
            if (worst < 0 || q[i].pri < q[worst].pri ||
                (q[i].pri === q[worst].pri && q[i].seq < q[worst].seq)) worst = i;
          }
          if (worst < 0 || lane <= q[worst].pri) return false;
          q.splice(worst, 1);
        }
        q.push({ item: item, pri: lane, seq: seq++ });
        pump();
        return true;
      },
      length: function () { return q.length; },
      pending: function () { return q.length; },
      clear: function () { q = []; }
    };
  }

  // ---------------------------------------------------------------- rate limiting
  // Per-viewer cooldowns. check(key, ms) returns true if allowed (and records it).
  function createCooldowns() {
    var last = {};
    return {
      check: function (key, ms) {
        var now = Date.now();
        if (last[key] && now - last[key] < ms) return false;
        last[key] = now;
        return true;
      },
      reset: function () { last = {}; }
    };
  }
  // Like batching: aggregate likes into buckets so floods apply as one increment.
  function createLikeMeter(windowMs, onBucket) {
    windowMs = windowMs || 1000;
    var total = 0;
    var timer = null;
    return {
      add: function (n) {
        total += (Number(n) || 1);
        if (!timer) {
          timer = setTimeout(function () {
            var batch = total;
            total = 0;
            timer = null;
            try { onBucket(batch); } catch (e) { console.error('[tiklive] like bucket error', e); }
          }, windowMs);
        }
      },
      pending: function () { return total; },
      flush: function () {
        if (timer) { clearTimeout(timer); timer = null; }
        var batch = total;
        total = 0;
        if (batch > 0) { try { onBucket(batch); } catch (e) { console.error('[tiklive] like bucket error', e); } }
      }
    };
  }

  // ---------------------------------------------------------------- persistence
  // Studio rooms share a web origin. Keep game progress and fan ranks
  // separate, while the host's controls and saved presets remain global.
  var studioRoom = new URLSearchParams(global.location.search).get('studioRoom');
  function roomKey(key) {
    return studioRoom ? 'studio:' + studioRoom + ':' + key : key;
  }
  function createStore(gameId) {
    var key = roomKey('tiklive:' + gameId);
    return {
      save: function (state) {
        try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), state: state })); } catch (e) { /* storage unavailable */ }
      },
      load: function (maxAgeMs) {
        try {
          var raw = localStorage.getItem(key);
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          if (maxAgeMs && Date.now() - parsed.at > maxAgeMs) return null;
          return parsed.state;
        } catch (e) { return null; }
      },
      clear: function () { try { localStorage.removeItem(key); } catch (e) { /* noop */ } }
    };
  }

  // ---------------------------------------------------------------- audio bus
  // Tiny WebAudio synth — no audio files. All calls are guarded so a missing
  // AudioContext (headless, muted) can never throw a console error.
  var audioCtx = null;
  var muted = false;
  try { muted = localStorage.getItem('tiklive:muted') === '1'; } catch (e) { /* noop */ }
  function ctx() {
    if (!audioCtx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      } catch (e) { return null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () { /* ignore */ });
    }
    return audioCtx;
  }
  function tone(freq, durMs, type, gain, whenMs) {
    if (muted) return;
    try {
      var ac = ctx();
      if (!ac) return;
      var t0 = ac.currentTime + (whenMs || 0) / 1000;
      var osc = ac.createOscillator();
      var g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(gain || 0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + durMs / 1000);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + durMs / 1000 + 0.02);
    } catch (e) { /* audio must never break the game */ }
  }
  // TTS (audio.say / TikLive.tts): speechSynthesis, DEFAULT OFF — the host
  // turns it on via TikLive.tts.setEnabled(true); nothing speaks before
  // that, and the toggle is in-memory only (a reload starts silent).
  // Text is profanity-filtered (masked words removed, never read aloud),
  // URLs/emoji stripped, truncated to 140 chars. Mute-aware: audio mute
  // silences TTS too. Cooldown: config cooldowns.ttsMs between lines;
  // priority 0 = drop if busy/cooling, 1 (default) = queue (max 3),
  // 2 = interrupt current line and speak now (large gift / MVP callouts).
  var ttsEnabled = false;
  var ttsQueue = [];
  var ttsSpeaking = false;
  var ttsLastAt = 0;
  function cleanForSpeech(text) {
    var masked = maskProfanity(String(text || '')).text;
    return masked
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[A-Za-z]\u2022+/g, '') // masked word remnants
      .replace(/[^\p{L}\p{N}\s.,!?'-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
  }
  function ttsPump() {
    if (!ttsEnabled || muted || ttsSpeaking || !ttsQueue.length) return;
    if (!global.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      ttsQueue = [];
      return;
    }
    var wait = cfg.cooldowns.ttsMs - (Date.now() - ttsLastAt);
    if (wait > 0 && ttsLastAt) { setTimeout(ttsPump, wait); return; }
    var item = ttsQueue.shift();
    ttsSpeaking = true;
    ttsLastAt = Date.now();
    try {
      var u = new SpeechSynthesisUtterance(item.text);
      u.rate = item.rate || 1.05;
      if (item.pitch) u.pitch = item.pitch;
      var done = function () { ttsSpeaking = false; ttsPump(); };
      u.onend = done;
      u.onerror = done;
      global.speechSynthesis.speak(u);
      // safety net if onend never fires (some headless voices)
      setTimeout(function () { if (ttsSpeaking) { ttsSpeaking = false; ttsPump(); } },
        Math.max(3000, item.text.length * 120));
    } catch (e) { ttsSpeaking = false; }
  }
  function say(text, opts) {
    opts = opts || {};
    if (!ttsEnabled || muted) return false;
    var clean = cleanForSpeech(text);
    if (!clean) return false;
    var pri = opts.priority != null ? Number(opts.priority) : 1;
    if (pri >= 2) {
      ttsQueue = [];
      try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) { /* noop */ }
      ttsSpeaking = false;
      ttsLastAt = 0; // interrupt bypasses cooldown
      ttsQueue.push({ text: clean, rate: opts.rate, pitch: opts.pitch });
      ttsPump();
      return true;
    }
    if (pri <= 0 && (ttsSpeaking || ttsQueue.length ||
        (ttsLastAt && Date.now() - ttsLastAt < cfg.cooldowns.ttsMs))) return false;
    if (ttsQueue.length >= 3) return false;
    ttsQueue.push({ text: clean, rate: opts.rate, pitch: opts.pitch });
    ttsPump();
    return true;
  }
  var ttsApi = {
    say: say,
    setEnabled: function (on) {
      ttsEnabled = !!on;
      if (!ttsEnabled) {
        ttsQueue = [];
        ttsSpeaking = false;
        try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) { /* noop */ }
      }
      return ttsEnabled;
    },
    isEnabled: function () { return ttsEnabled; },
    stop: function () {
      ttsQueue = [];
      ttsSpeaking = false;
      try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) { /* noop */ }
    }
  };
  var audio = {
    say: say,
    note: tone, // Frequency, duration, waveform, gain and start delay for game-specific cues.
    beep: function (freq, dur) { tone(freq || 660, dur || 120, 'sine', 0.06); },
    pop: function () { tone(520, 90, 'triangle', 0.08); tone(780, 110, 'triangle', 0.06, 60); },
    thud: function () { tone(120, 160, 'sine', 0.12); },
    chaChing: function () { tone(880, 120, 'triangle', 0.07); tone(1320, 220, 'triangle', 0.07, 90); },
    fanfare: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 260, 'triangle', 0.08, i * 130); });
    },
    sad: function () { tone(392, 300, 'sine', 0.07); tone(311, 420, 'sine', 0.07, 260); },
    setMuted: function (m) {
      muted = !!m;
      if (muted) ttsApi.stop(); // mute-aware TTS
      try { localStorage.setItem('tiklive:muted', muted ? '1' : '0'); } catch (e) { /* noop */ }
    },
    isMuted: function () { return muted; }
  };

  // ---------------------------------------------------------------- simulator
  // window.__tiklive.inject(event) drives a game with fake events.
  // runSequence(list, stepMs) plays a scripted list: [{event, delayMs}].
  var simNames = ['Ava', 'Liam', 'Maya', 'Noah', 'Zoe', 'Ethan', 'Luna', 'Omar', 'Ivy', 'Kai', 'Ruby', 'Leo'];
  var simIdx = 0;
  function simViewer(name) {
    if (!name) { name = simNames[simIdx % simNames.length]; simIdx++; }
    return viewerFrom(name);
  }
  var registered = null; // {id, getState, settings, reset}
  function registerGame(id, api) {
    registered = { id: id, getState: api.getState, settings: api.settings || {}, reset: api.reset };
    window.__tiklive = buildPublicApi();
  }
  function snapshotState() {
    if (!registered || typeof registered.getState !== 'function') return { game: registered ? registered.id : null };
    try { return registered.getState(); } catch (e) { console.error('[tiklive] getState error', e); return { error: String(e) }; }
  }
  function runSequence(list, stepMs) {
    stepMs = stepMs == null ? 300 : stepMs;
    var i = 0;
    function next() {
      if (i >= list.length) return;
      var item = list[i++];
      var delay = item.delayMs != null ? item.delayMs : stepMs;
      setTimeout(function () {
        emit(item.event || item, { eventSource: 'practice' });
        next();
      }, delay);
    }
    next();
  }
  function disconnect() {
    connected = false;
    document.body.classList.add('tl-disconnected');
  }
  function flushHeld() {
    if (!connected || cfg.paused) return;
    var queued = frozenQueue.splice(0, frozenQueue.length);
    queued.forEach(function (ev) { emit(ev); });
  }
  function reconnect() {
    connected = true;
    document.body.classList.remove('tl-disconnected');
    flushHeld();
  }
  // ------------------------------------------------------------- host controls
  // TikLive.host — standardized host-presence hooks for the host panel:
  // pause()/resume() hold+replay incoming events (game timers are the
  // game's own; the engine gates the input stream), multiplier(v) is the
  // sudden-death lever (see emit: only !=1 scales gift coins),
  // trigger(type, opts) fires a manual host event that bypasses
  // pause/dedupe/cooldown but not the profanity mask.
  var hostApi = {
    pause: function () { configSet('paused', true); return true; },
    resume: function () { configSet('paused', false); flushHeld(); return false; },
    isPaused: function () { return !!cfg.paused; },
    multiplier: function (v) {
      if (v == null) return cfg.multiplier;
      configSet('multiplier', v);
      return cfg.multiplier;
    },
    trigger: function (type, opts) {
      opts = opts || {};
      var ev = {
        type: type,
        viewer: opts.viewer || { name: 'Host', photoUrl: '', platform: 'host' },
        platform: opts.platform || 'host',
        text: opts.text != null ? opts.text : (cfg.keyword || 'GO'),
        coins: opts.coins != null ? opts.coins : 999,
        count: opts.count != null ? opts.count : 50,
        giftName: opts.giftName || '',
        giftId: opts.giftId || ''
      };
      return emit(ev, { host: true });
    }
  };
  // Registered game's SETTINGS (deep copy; {} before registration) so a
  // generic host panel can render per-game knobs without game code.
  function gameSettings() {
    return registered ? clone(registered.settings || {}) : {};
  }
  function buildPublicApi() {
    return {
      version: VERSION,
      gameId: registered ? registered.id : null,
      inject: function (event, opts) {
        // Public inject() is documented as the simulator hook.
        return emit(event, Object.assign({}, opts || {}, { eventSource: 'practice' }));
      },
      runSequence: runSequence,
      state: snapshotState,
      settings: registered ? registered.settings : {},
      reset: function () {
        if (global.crowdGoal) global.crowdGoal.reset();
        if (registered && registered.reset) registered.reset();
      },
      disconnect: disconnect,
      reconnect: reconnect,
      isConnected: function () { return connected; },
      events: eventLog,
      viewer: simViewer,
      tier: tier,
      config: configApi,
      host: hostApi,
      tally: tally,
      roundSeconds: roundSeconds,
      goalTarget: goalTarget,
      goalScale: goalScale,
      gateStats: function () { return clone(gateStats); }
    };
  }
  // Dev panel: visible only with ?sim=1. Buttons inject common events by hand.
  function initSimPanel() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('sim') !== '1') return;
    var panel = document.createElement('div');
    panel.id = 'tl-sim-panel';
    panel.innerHTML =
      '<div class="tl-sim-title">LIVE MINI PRACTICE <span id="tl-sim-conn">READY</span></div>' +
      '<p class="tl-sim-notice">Simulated audience actions. No real gifts or revenue.</p>' +
      '<div class="tl-sim-row"><input id="tl-sim-name" aria-label="Practice viewer name" placeholder="Viewer name" value="Ava">' +
      '<input id="tl-sim-text" aria-label="Practice comment" placeholder="Comment text" value="A"></div>' +
      '<div class="tl-sim-row">' +
      '<button data-sim="comment">Comment</button>' +
      '<button data-sim="like">Like x10</button>' +
      '<button data-sim="follow">Follow</button>' +
      '<button data-sim="share">Share</button>' +
      '<button data-sim="join">Join</button></div>' +
      '<div class="tl-sim-row">' +
      '<button data-sim="gift-small">Gift small</button>' +
      '<button data-sim="gift-medium">Gift medium</button>' +
      '<button data-sim="gift-large">Gift large</button></div>' +
      '<div class="tl-sim-row">' +
      '<button data-sim="mute">Mute</button>' +
      '<button data-sim="disconnect">Disconnect</button>' +
      '<button data-sim="reconnect">Reconnect</button>' +
      '<button data-sim="reset">Reset</button></div>' +
      '<div class="tl-sim-row"><button data-sim="demo" style="flex:1">Run demo sequence</button></div>';
    document.body.appendChild(panel);
    var tog = document.createElement('button');
    tog.id = 'tl-sim-toggle'; tog.type = 'button'; tog.textContent = 'Practice tools';
    tog.setAttribute('aria-expanded', 'false');
    tog.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'LiveMini.games practice tools');
    panel.hidden = true;
    tog.addEventListener('click', function () {
      var open = !panel.classList.contains('open');
      panel.classList.toggle('open', open);
      panel.hidden = !open;
      tog.setAttribute('aria-expanded', String(open));
      tog.textContent = open ? 'Close practice' : 'Practice tools';
    });
    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { tog.click(); tog.focus(); }
    });
    document.body.appendChild(tog);
    function syncPracticeState() {
      var label = document.getElementById('tl-sim-conn');
      if (label) label.textContent = !connected ? 'OFFLINE' : cfg.paused ? 'PAUSED' : 'READY';
    }
    syncPracticeState();
    configApi.onChange(syncPracticeState);
    new MutationObserver(syncPracticeState).observe(document.body,
      { attributes: true, attributeFilter: ['class'] });
    function practice(ev) { return emit(ev, { eventSource: 'practice' }); }
    var muteBtn = panel.querySelector('[data-sim="mute"]');
    muteBtn.textContent = audio.isMuted() ? 'Unmute' : 'Mute';
    function name() {
      var v = document.getElementById('tl-sim-name').value.trim();
      return v || 'Ava';
    }
    panel.addEventListener('click', function (e) {
      var kind = e.target && e.target.getAttribute('data-sim');
      if (!kind) return;
      var viewer = viewerFrom(name());
      var text = document.getElementById('tl-sim-text').value;
      if (kind === 'comment') practice({ type: 'comment', viewer: viewer, text: text });
      else if (kind === 'like') practice({ type: 'like', viewer: viewer, count: 10 });
      else if (kind === 'follow') practice({ type: 'follow', viewer: viewer });
      else if (kind === 'share') practice({ type: 'share', viewer: viewer });
      else if (kind === 'join') practice({ type: 'join', viewer: viewer });
      else if (kind === 'gift-small') practice({ type: 'gift', viewer: viewer, coins: 10 });
      else if (kind === 'gift-medium') practice({ type: 'gift', viewer: viewer, coins: 199 });
      else if (kind === 'gift-large') practice({ type: 'gift', viewer: viewer, coins: 999 });
      else if (kind === 'mute') { audio.setMuted(!audio.isMuted()); e.target.textContent = audio.isMuted() ? 'Unmute' : 'Mute'; }
      else if (kind === 'disconnect') { disconnect(); document.getElementById('tl-sim-conn').textContent = 'OFFLINE'; }
      else if (kind === 'reconnect') { reconnect(); syncPracticeState(); }
      else if (kind === 'reset') { if (registered && registered.reset) registered.reset(); }
      else if (kind === 'demo') {
        var seq = window.__tikliveDemoSequence;
        if (Array.isArray(seq)) runSequence(seq, 300);
      }
    });
  }


  // ------------------------------------------------- pass-7 card arbitration
  // One transient card at a time across every game generation:
  //   priority 3: recap / celebration / victory / result overlays
  //   priority 2: banner / callout / toast / tension
  //   priority 1: combo
  // Losers get .tl-card-yielded (visibility only). Game timers keep running,
  // so a yielded card reappears for whatever time it has left once the
  // winner ends (brief queue), or drops if it expired while yielded.
  // A banner/callout visible continuously >6s is persistent status, not a
  // transient: demoted to 0 so it never permanently suppresses combos, but
  // it still yields while a real transient is up. Winner is nudged up
  // (style.translate, independent of game transform animations) if it would
  // cover the prompt/CTA zone or most of the mascot; full-screen overlays
  // instead get bottom padding so their inner card lifts clear of the CTA.
  // Pass-9: native vote/ceremony cards join arbitration. Audit of all 120
  // games: native transient cards are id/class tokens *-ceremony (061/063-
  // style, ~40 games), *-results, *-podium, *-finale, *-crowning,
  // *-win / win-screen, *-result-card / *-winner-card, *-showcase,
  // *-verdict, *-announce, vote-panel / *-vote, plus juice .p2-card
  // (071-080 recap, previously unarbitrated). Ceremony/results class =
  // pri 3 (combo yields); vote/showcase/verdict/announce = pri 2 (beats
  // combo, demotes after 6s if it turns out persistent). Sub-parts
  // (-ceremony-title etc.) match too but are deduped by containment.
  // Games can also opt any element in explicitly: data-tl-card="3|2|1"
  // attribute, or TikLive.registerCard(el, pri).
  var CARD_TIERS = [
    { pri: 3, sel: '.p2-recap,.p2-card,[id*="-overlay"],[class*="-overlay"],[id*="celebration"],[class*="celebration"],[id="victory"],[class*="-victory"],[class*="win-card"],[id*="tifo"],[class*="tifo"],[id*="-ceremony"],[class*="-ceremony"],[id*="-results"],[class*="-results"],[id$="-results"],[id*="-podium"],[class*="-podium"],[id*="-finale"],[class*="-finale"],[id*="-crowning"],[class*="-crowning"],[class*="win-screen"],[id$="-win"],[class$="-win"],[id*="-result-card"],[class*="-result-card"],[id*="-winner-card"],[class*="-winner-card"]' },
    { pri: 2, sel: '.p2-pill,.p2-toast,.p2-callout,[id*="-callout"],[class*="-callout"],#banner,[class*="-banner"],[id*="-banner"],.p2-tension,[class*="tension"],[id*="vote-panel"],[class*="vote-panel"],[id$="-vote"],[class$="-vote"],[id*="-showcase"],[class*="-showcase"],[id*="-verdict"],[class*="-verdict"],[id*="-announce"],[class*="-announce"],[id$="-crisis"],[class$="-crisis"],[id$="-votes"],[class$="-votes"]' },
    { pri: 1, sel: '.p2-combo,[id$="-combo"],[class*="-combo"]' }
  ];
  var CARD_EXCLUDE = /tl-fu-ceremony|attract|feed|leaderboard|-cta|-prompt|-join|-hero|float|mute|sim|window|-wind|-wins|-timer|-btn|-hud|votebar|gate-votes|door-votes/;
  var cardSeen = new WeakMap();
  var registeredCards = []; // [{el, pri}] via TikLive.registerCard
  function registerCard(el, pri) {
    if (!el) return;
    pri = Math.max(1, Math.min(3, Number(pri) || 2));
    if (!registeredCards.some(function (c) { return c.el === el; })) registeredCards.push({ el: el, pri: pri });
    queueArbitrate();
  }
  function cardVisible(el) {
    if (el.hidden || !el.isConnected) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none') return false;
    // yielded class sets visibility only, so opacity is still the game's own
    if (parseFloat(cs.opacity) < 0.05) return false;
    if (!el.classList.contains('tl-card-yielded') && cs.visibility === 'hidden') return false;
    var r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    if (!el.textContent.trim()) return false;
    return true;
  }
  function arbitrateCards() {
    try {
      var now = Date.now(), cands = [];
      CARD_TIERS.forEach(function (tier) {
        document.querySelectorAll(tier.sel).forEach(function (el) {
          var tag = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
          if (CARD_EXCLUDE.test(tag)) return;
          if (cands.some(function (c) { return c.el === el || c.el.contains(el); })) return;
          cands = cands.filter(function (c) { return !el.contains(c.el); });
          cands.push({ el: el, pri: tier.pri });
        });
      });
      // explicit opt-ins: data-tl-card="3|2|1" + TikLive.registerCard()
      document.querySelectorAll('[data-tl-card]').forEach(function (el) {
        var pri = Math.max(1, Math.min(3, parseInt(el.getAttribute('data-tl-card'), 10) || 2));
        if (cands.some(function (c) { return c.el === el || c.el.contains(el); })) return;
        cands = cands.filter(function (c) { return !el.contains(c.el); });
        cands.push({ el: el, pri: pri });
      });
      registeredCards = registeredCards.filter(function (c) { return c.el.isConnected; });
      registeredCards.forEach(function (rc) {
        if (cands.some(function (c) { return c.el === rc.el || c.el.contains(rc.el); })) return;
        cands = cands.filter(function (c) { return !rc.el.contains(c.el); });
        cands.push({ el: rc.el, pri: rc.pri });
      });
      var live = [];
      cands.forEach(function (c) {
        if (cardVisible(c.el)) {
          var txt = c.el.textContent.trim().slice(0, 80);
          var seen = cardSeen.get(c.el);
          if (!seen || seen.txt !== txt) { seen = { at: now, txt: txt }; cardSeen.set(c.el, seen); }
          c.age = now - seen.at;
          c.eff = (c.pri < 3 && c.age > 6000) ? 0 : c.pri;
          c.rect = c.el.getBoundingClientRect();
          live.push(c);
        } else {
          cardSeen.delete(c.el);
          c.el.classList.remove('tl-card-yielded');
          // pass-15: a features-ui safe-lift (data-tl-safe-lift) is not
          // arbitration's to clear — clearing it dropped 019's vote
          // panel back into the chat zone (footersClear false at flood)
          if (c.el.style.translate && !c.el.dataset.tlSafeLift) c.el.style.translate = '';
          if (c.el.dataset.tlPad) { c.el.style.paddingBottom = ''; delete c.el.dataset.tlPad; }
        }
      });
      live.sort(function (a, b) {
        // pass-19: big-gift ceremony (pri2) beats other pri2 banners
        // on ties; only pri3 modals/recaps make it queue-wait.
        var ea = a.eff + (a.el.id === 'tl-fu-ceremony' ? 0.5 : 0);
        var eb = b.eff + (b.el.id === 'tl-fu-ceremony' ? 0.5 : 0);
        return eb - ea || (now - b.age) - (now - a.age) ||
          (b.rect.width * b.rect.height) - (a.rect.width * a.rect.height);
      });
      var winner = live[0] || null;
      live.forEach(function (c, i) {
        c.el.classList.toggle('tl-card-yielded', i > 0);
        if (i > 0 && c.el.style.translate && !c.el.dataset.tlSafeLift) c.el.style.translate = '';
      });
      if (winner) guardCardZone(winner);
      // Pass-9 arbitration state for canvas/juice floats: body classes
      // .tl-recap-up (pri-3 winner: recap/ceremony/results) and
      // .tl-card-up (any eff>=2 winner). pass4.css fades DOM floats
      // under .tl-recap-up; canvas float code checks
      // TikLive.floats.recapUp() / window.__tikliveCards.recapUp.
      var recapUp = !!(winner && winner.eff >= 3);
      var cardUp = !!(winner && winner.eff >= 2);
      if (document.body.classList.contains('tl-recap-up') !== recapUp) document.body.classList.toggle('tl-recap-up', recapUp);
      if (document.body.classList.contains('tl-card-up') !== cardUp) document.body.classList.toggle('tl-card-up', cardUp);
      window.__tikliveCards = {
        winner: winner ? (winner.el.id || winner.el.className) : null,
        winnerPri: winner ? winner.eff : 0,
        recapUp: recapUp,
        cardUp: cardUp,
        visible: live.map(function (c) { return (c.el.id || c.el.className) + ':' + c.eff; })
      };
      scanDomFloats();
    } catch (e) { /* arbitration must never break a game */ }
  }
  function overlapH(a, b) {
    var w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    var h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return (w > 0 && h > 0) ? { w: w, h: h, area: w * h } : null;
  }
  function guardCardZone(winner) {
    var el = winner.el, r = winner.rect;
    // pass-15: safe-lifted winner already sits clear of prompt/chat by
    // features-ui layout; zone guard must not overwrite/clear its lift
    if (el.dataset.tlSafeLift) return;
    var scale = el.offsetWidth ? r.width / el.offsetWidth : 1;
    if (!scale || !isFinite(scale)) scale = 1;
    var shift = 0, promptH = 0;
    document.querySelectorAll('[class*="-cta"],[class*="-prompt"],[class*="-join"],[id$="-cta"],#prompt').forEach(function (p) {
      if (el.contains(p) || p.contains(el)) return;
      // pass-8: z-index 80 (pass4.css) only bites when positioned; a static
      // prompt gets dimmed under full-screen overlays (017/030)
      if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
      var pr = p.getBoundingClientRect();
      if (pr.width < 8 || pr.height < 8) return;
      var ov = overlapH(r, pr);
      if (ov && ov.area > 0.2 * pr.width * pr.height) {
        shift = Math.max(shift, ov.h + 8);
        promptH = Math.max(promptH, pr.height);
      }
    });
    var mascot = document.querySelector('.tl-mascot3d');
    if (mascot && r.height < window.innerHeight * 0.75) {
      var mr = mascot.getBoundingClientRect();
      var mov = overlapH(r, mr);
      if (mov && mov.area > 0.35 * mr.width * mr.height) shift = Math.max(shift, Math.min(mov.h + 8, 180 * scale));
    }
    if (r.height >= window.innerHeight * 0.75) {
      // full-screen overlay: lift inner card clear of CTA via padding
      if (promptH) {
        el.style.paddingBottom = Math.round(promptH / scale + 24) + 'px';
        el.dataset.tlPad = '1';
      }
      if (el.style.translate) el.style.translate = '';
    } else if (shift > 0) {
      el.style.translate = '0 ' + (-Math.min(shift / scale, 300)) + 'px';
    } else if (el.style.translate) {
      el.style.translate = '';
    }
  }
  // Pass-8: event-driven arbitration. MutationObserver callbacks run as
  // microtasks before paint, so a newly-shown loser is yielded in the same
  // frame it appears — no double-card flash (pass-7 60ms poll could paint
  // both). rAF coalesces bursts; a slow 300ms poll remains as safety net
  // for canvas-timed/opacity-transition reveals with no DOM mutation.
  var arbQueued = false;
  function queueArbitrate() {
    if (arbQueued) return;
    arbQueued = true;
    requestAnimationFrame(function () { arbQueued = false; arbitrateCards(); });
  }
  function initCardArbitration() {
    arbitrateCards();
    try {
      var obs = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          // ignore our own yield-class toggles to avoid feedback loops
          if (m.type === 'attributes' && m.attributeName === 'style' && m.target.matches &&
              !m.target.matches(CARD_TIERS.map(function (t) { return t.sel; }).join(','))) continue;
          if (m.type === 'attributes' && m.attributeName === 'class' &&
              m.target.classList && m.target.classList.contains('tl-card-yielded') === (m.oldValue || '').includes('tl-card-yielded') &&
              (m.target.className || '').replace('tl-card-yielded', '').trim() === (m.oldValue || '').replace('tl-card-yielded', '').trim()) continue;
          queueArbitrate();
          return;
        }
      });
      obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'style', 'hidden'] });
    } catch (e) { /* poll fallback below still runs */ }
    setInterval(arbitrateCards, 300);
  }

  // ------------------------------------------------- pass-9 float registry
  // Cross-system float collision: native canvas floats and juice DOM
  // floats used per-system lanes, so they could land on each other.
  // One shared registry, coords in STAGE px (1080x1920).
  // API (TikLive.floats, also window.__tikliveFloats):
  //   register({x,y,w,h}, {ttl, source}) -> id   reserve a rect
  //   update(id, {x,y,w,h})                      move a live reservation
  //   release(id)                                free it early
  //   overlaps({x,y,w,h}, pad) -> bool           would this hit a float?
  //   claim(x, y, w, h, {ttl, source}) -> {x,y}  nudge (up, then sideways)
  //                                              to a free spot + register
  //   rects() -> [{x,y,w,h,source}]              live reservations
  //   recapUp() / cardUp() -> bool               DOM recap/card visible:
  //                                              canvas floats should
  //                                              yield/hide while true
  //   fromClientRect(rect) -> stage-px rect      for DOM/canvas bridging
  // DOM floats (.p2-float, *-float, *-floater) are auto-registered by
  // scanDomFloats() on every arbitration tick and nudged sideways via
  // style.translate if they land on an earlier float; pass4.css fades
  // them under body.tl-recap-up. Canvas code: call claim() at spawn,
  // update() as the float rises, release() at death (ttl is the net).
  var floatEntries = {}; // id -> {x,y,w,h,source,until,el,text,count}
  // Pass-10: banners / speech bubbles / prompt / CTA are obstacles floats
  // must avoid (they were not in the registry, floats landed on them).
  var obstacleRects = []; var obstacleAt = 0;
  var OBSTACLE_SEL = '[class*="-banner"],#banner,[class*="-speech"],[class*="-bubble"],' +
    '[class*="-prompt"],[class*="-cta"],#prompt,.p2-callout,.p2-toast,[id*="-callout"]';
  function refreshObstacles() {
    if (Date.now() - obstacleAt < 250) return;
    obstacleAt = Date.now(); obstacleRects = [];
    try {
      document.querySelectorAll(OBSTACLE_SEL).forEach(function (el) {
        if (el.classList && el.classList.contains('tl-card-yielded')) return;
        var r = el.getBoundingClientRect();
        if (r.width < 40 || r.height < 18) return;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.08) return;
        if (!(el.textContent || '').trim()) return;
        obstacleRects.push(fromClientRect(r));
      });
    } catch (e) {}
  }
  function hitsObstacle(rect, pad) {
    refreshObstacles();
    return obstacleRects.some(function (o) { return rectsOverlap(rect, o, pad || 0); });
  }
  var floatSeq = 0;
  var floatElIds = new WeakMap();
  function pruneFloats() {
    var now = Date.now();
    Object.keys(floatEntries).forEach(function (id) {
      var e = floatEntries[id];
      // Pass-10 expiry on visual death: DOM float gone/faded/zero-size
      // frees its rect immediately instead of lingering to ttl.
      var dead = e.until < now;
      if (!dead && e.el) {
        if (!e.el.isConnected) dead = true;
        else {
          var r = e.el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4 || parseFloat(getComputedStyle(e.el).opacity) < 0.05) dead = true;
        }
      }
      if (dead) delete floatEntries[id];
    });
  }
  function rectsOverlap(a, b, pad) {
    pad = pad || 0;
    return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x &&
           a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
  }
  function floatsOverlaps(rect, pad, exceptId) {
    pruneFloats();
    return Object.keys(floatEntries).some(function (id) {
      return id !== exceptId && rectsOverlap(rect, floatEntries[id], pad);
    });
  }
  function floatsRegister(rect, opts) {
    opts = opts || {};
    var id = 'f' + (++floatSeq);
    floatEntries[id] = {
      x: rect.x, y: rect.y, w: rect.w, h: rect.h,
      source: opts.source || 'game', el: opts.el || null,
      text: opts.text || null, count: opts.count || 1,
      until: Date.now() + (opts.ttl || 1300)
    };
    return id;
  }
  function floatsClaim(x, y, w, h, opts) {
    opts = opts || {};
    // Pass-10 same-text merge: a live float with identical text absorbs
    // this spawn (count++ , ttl refreshed) instead of stacking a row.
    // Caller checks .merged and skips drawing; .count is the new total.
    if (opts.text) {
      pruneFloats();
      var hitId = Object.keys(floatEntries).find(function (id) {
        return floatEntries[id].text === opts.text;
      });
      if (hitId) {
        var e = floatEntries[hitId];
        e.count = (e.count || 1) + 1;
        e.until = Date.now() + (opts.ttl || 1300);
        return { x: e.x, y: e.y, id: hitId, merged: true, count: e.count };
      }
    }
    var tries = [[0, 0], [0, -64], [0, 64], [-150, 0], [150, 0], [0, -128], [-150, -64], [150, -64], [0, 128]];
    var spot = { x: x, y: y };
    for (var i = 0; i < tries.length; i++) {
      var cand = { x: x + tries[i][0], y: y + tries[i][1], w: w, h: h };
      if (cand.x < 8 || cand.x + w > 1072 || cand.y < 8 || cand.y + h > 1912) continue;
      spot = { x: cand.x, y: cand.y };
      if (!floatsOverlaps(cand, 10) && !hitsObstacle(cand, 6)) break;
    }
    var id = floatsRegister({ x: spot.x, y: spot.y, w: w, h: h }, opts);
    return { x: spot.x, y: spot.y, id: id };
  }
  function stageScale() {
    var stage = document.getElementById('stage');
    if (!stage) return { scale: 1, left: 0, top: 0 };
    var r = stage.getBoundingClientRect();
    return { scale: stage.offsetWidth ? r.width / stage.offsetWidth : 1, left: r.left, top: r.top };
  }
  function fromClientRect(r) {
    var s = stageScale();
    if (!s.scale) s.scale = 1;
    return { x: (r.left - s.left) / s.scale, y: (r.top - s.top) / s.scale, w: r.width / s.scale, h: r.height / s.scale };
  }
  var FLOAT_SEL = '.p2-float,[class*="-float"],[class*="-floater"]';
  function scanDomFloats() {
    try {
      pruneFloats();
      var els = document.querySelectorAll(FLOAT_SEL);
      els.forEach(function (el) {
        if (el.className && /floaters|float-big/.test(el.className) && !el.classList.contains('p2-float')) return;
        var r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return;
        if (parseFloat(getComputedStyle(el).opacity) < 0.05) return;
        var rect = fromClientRect(r);
        var id = floatElIds.get(el);
        if (id && floatEntries[id]) {
          var e = floatEntries[id];
          e.x = rect.x; e.y = rect.y; e.w = rect.w; e.h = rect.h;
          e.until = Date.now() + 700;
          return;
        }
        // Pass-10 DOM same-text merge: hide the duplicate, bump the
        // survivor's label to "text xN" instead of stacked rows.
        var txt = (el.textContent || '').trim();
        if (txt && !el.dataset.tlMerged) {
          var dupId = Object.keys(floatEntries).find(function (oid) {
            var oe = floatEntries[oid];
            return oe.el && oe.el !== el && oe.el.isConnected && oe.text === txt;
          });
          if (dupId) {
            var oe2 = floatEntries[dupId];
            oe2.count = (oe2.count || 1) + 1;
            oe2.until = Date.now() + 900;
            if (!oe2.el.dataset.tlBaseText) oe2.el.dataset.tlBaseText = txt;
            oe2.el.textContent = oe2.el.dataset.tlBaseText + ' \u00d7' + oe2.count;
            el.dataset.tlMerged = '1';
            el.style.visibility = 'hidden';
            return;
          }
        }
        // new DOM float: if it landed on an earlier float/obstacle, nudge
        // (style.translate is independent of game transform animations)
        if ((floatsOverlaps(rect, 8) || hitsObstacle(rect, 6)) && !el.dataset.tlFloatNudge) {
          var s = stageScale().scale || 1;
          var dir = rect.x + rect.w / 2 < 540 ? -1 : 1;
          var dx = dir * Math.min(190, rect.w * 0.65);
          el.style.translate = Math.round(dx) + 'px 0';
          el.dataset.tlFloatNudge = '1';
          rect.x += dx;
        }
        id = floatsRegister(rect, { ttl: 700, source: 'dom', el: el, text: txt || null });
        floatElIds.set(el, id);
      });
    } catch (e) { /* float registry must never break a game */ }
  }
  var floatsApi = {
    register: floatsRegister,
    update: function (id, rect) {
      var e = floatEntries[id];
      if (e) { e.x = rect.x; e.y = rect.y; if (rect.w) e.w = rect.w; if (rect.h) e.h = rect.h; e.until = Date.now() + 1300; }
    },
    release: function (id) { delete floatEntries[id]; },
    overlaps: function (rect, pad) { return floatsOverlaps(rect, pad); },
    claim: floatsClaim,
    rects: function () {
      pruneFloats();
      return Object.keys(floatEntries).map(function (id) {
        var e = floatEntries[id];
        return { x: e.x, y: e.y, w: e.w, h: e.h, source: e.source };
      });
    },
    recapUp: function () { return document.body.classList.contains('tl-recap-up'); },
    // Pass-10: canvas floats multiply alpha by this every frame so floats
    // alive when a recap opens fade immediately (was: kept drawing <=1.9s).
    fadeFactor: function () { return document.body.classList.contains('tl-recap-up') ? 0.08 : 1; },
    obstacles: function () { refreshObstacles(); return obstacleRects.slice(); },
    cardUp: function () { return document.body.classList.contains('tl-card-up'); },
    fromClientRect: fromClientRect
  };
  global.__tikliveFloats = floatsApi;

  // ---------------------------------------------------------------- boot
  function boot() {
    // Pass-4 design system stylesheet, loaded last so it wins.
    var p4 = document.createElement('link');
    p4.rel = 'stylesheet'; p4.href = '../../engine/pass4.css';
    document.head.appendChild(p4);
    if (!document.documentElement.matches('[data-reef-live],[data-town-live],[data-manor]')) {
      var challenges = document.createElement('script');
      challenges.src = '../../engine/shows.js';
      document.head.appendChild(challenges);
    }
    // Pass-11 features UI (legend/MVP strip/host panel): stylesheet then
    // script, after pass4 so it can override. Async by nature — the UI
    // self-initialises against window.TikLive when it executes.
    if (!document.querySelector('[data-reef-live],[data-town-hud],[data-arena],[data-manor],meta[name="reef-hud"]')) {
      var fuiCss = document.createElement('link');
      fuiCss.rel = 'stylesheet'; fuiCss.href = '../../engine/features-ui.css';
      document.head.appendChild(fuiCss);
      var fuiJs = document.createElement('script');
      fuiJs.src = '../../engine/features-ui.js';
      document.head.appendChild(fuiJs);
    }
    // Pass-20 united panel bridge: only when framed (panel.html stage)
    // or explicitly ?panel=1 — standalone OBS sources never load it.
    try {
      var framed = global.parent && global.parent !== global;
      if (!document.documentElement.hasAttribute('data-town-live') && (framed || new URLSearchParams(global.location.search).get('panel') === '1')) {
        var bridgeJs = document.createElement('script');
        bridgeJs.src = '../../engine/panel-bridge.js';
        document.head.appendChild(bridgeJs);
      }
    } catch (e) { /* bridge is optional; game must never break for it */ }
    initStage();
    initSimPanel();
    initCardArbitration();
    // Reconnect banner element (hidden unless disconnected).
    var banner = document.createElement('div');
    banner.id = 'tl-reconnect-banner';
    banner.textContent = 'EVENTS ON HOLD — resume connection to continue';
    banner.setAttribute('role', 'status');
    banner.style.display = 'none';
    document.body.appendChild(banner);
    var obs = new MutationObserver(function () {
      banner.style.display = document.body.classList.contains('tl-disconnected') ? 'block' : 'none';
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.TikLive = {
    roomKey: roomKey,
    version: VERSION,
    brand: BRAND,
    tier: tier,
    setTierThresholds: setTierThresholds,
    on: on,
    off: off,
    emit: emit,
    viewerFrom: viewerFrom,
    colorFor: colorFor,
    avatarHTML: avatarHTML,
    avatarImage: avatarImage,
    drawAvatar: drawAvatar,
    drawAvatarHead: drawAvatarHead,
    viewerPhoto: viewerPhoto,
    escapeHtml: escapeHtml,
    fmtNum: fmtNum,
    el: el,
    progressBar: progressBar,
    leaderboard: leaderboard,
    feed: feed,
    createQueue: createQueue,
    createCooldowns: createCooldowns,
    createGiftCooldown: createGiftCooldown,
    createLikeMeter: createLikeMeter,
    createStore: createStore,
    audio: audio,
    tts: ttsApi,
    config: configApi,
    host: hostApi,
    tally: tally,
    gameSettings: gameSettings,
    multiplier: function () { return cfg.multiplier; },
    roundSeconds: roundSeconds,
    goalTarget: goalTarget,
      goalScale: goalScale,
    keyword: function () { return cfg.keyword; },
    gateStats: function () { return clone(gateStats); },
    commentWindow: commentWindow,
    restoreCommentWindow: restoreCommentWindow,
    registerGame: registerGame,
    registerCard: registerCard,
    floats: floatsApi,
    fitStage: fitStage,
    runSequence: runSequence,
    simViewer: simViewer,
    isConnected: function () { return connected; },
    disconnect: disconnect,
    reconnect: reconnect
  };
  // window.__tiklive exists even before a game registers (inject works, state is minimal).
  if (!global.__tiklive) global.__tiklive = buildPublicApi();
})(window);
