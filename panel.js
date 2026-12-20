// United control panel (pass 22) — browse/run/switch/manage all games.
// Catalogue: catalogue.js (generated, no hand list). Settings layers:
// engine defaults -> global -> per-game override; effective applied to
// the framed game via engine/panel-bridge.js postMessage protocol v1.
(function () {
  'use strict';
  var CAT = window.TL_CATALOGUE || [];
  var FAMILIES = window.TL_FAMILIES || {};
  var STORE_KEY = 'tiklive:panel:v1';
  var LM_VERSION = '4.0.0';
  var LM_BRAND = 'LiveMini.games';
  var $ = function (id) { return document.getElementById(id); };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function defaults() {
    return {
      tierThresholds: { smallMax: 99, mediumMax: 499 },
      giftTierRemap: {}, keyword: '', roundSeconds: 0,
      goalTarget: 0, goalTargets: [],
      cooldowns: { commentDedupeMs: 1200, giftMs: 0, likeMs: 0 },
      multiplier: 1, profanity: 'mask', blockedWords: [],
      dedupe: true, emojiSpam: true, platformBadges: 'non-tiktok',
      tts: false, safe: false, sim: false
    };
  }
  var store = { global: defaults(), perGame: {}, favorites: [], recent: [],
    last: null, ui: { sort: 'num', family: 'all', presetScope: 'global', logFilter: 'all', stageMode: 'fit' } };
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        store.global = Object.assign(defaults(), parsed.global || {});
        store.perGame = parsed.perGame || {};
        store.favorites = Array.isArray(parsed.favorites) ? parsed.favorites : [];
        store.recent = Array.isArray(parsed.recent) ? parsed.recent : [];
        store.last = parsed.last || null;
        store.ui = Object.assign(store.ui, parsed.ui || {});
      }
    }
  } catch (e) { /* corrupt storage -> defaults */ }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* full/blocked */ }
  }

  var current = null;      // catalogue entry
  var scope = 'global';    // 'global' | 'game'
  var bridgeReady = false;
  var readyTimer = null;
  var reqSeq = 0;
  var pending = {};        // id -> {resolve, reject, timer}
  var simSeq = 0;
  var logFilter = ['all', 'gift', 'comment', 'system'].indexOf(store.ui.logFilter) >= 0
    ? store.ui.logFilter : 'all';
  var stageMode = store.ui.stageMode === 'actual' ? 'actual' : 'fit';
  var settingsMsgSeq = 0; // newest settings action owns #settingsMsg
  var SIM_NAMES = ['Ava', 'Liam', 'Maya', 'Noah', 'Zoe', 'Ethan', 'Luna', 'Omar', 'Ivy', 'Kai', 'Ruby', 'Leo'];

  function bySlug(slug) { return CAT.find(function (g) { return g.slug === slug; }) || null; }
  function overrides(slug) { return store.perGame[slug] || {}; }
  function hasOverrides(slug) { return Object.keys(overrides(slug)).length > 0; }
  function effective(slug) {
    var eff = clone(store.global), ov = overrides(slug);
    Object.keys(ov).forEach(function (k) { eff[k] = clone(ov[k]); });
    return eff;
  }

  // ------------------------------------------------------------ bridge
  var stage = $('stage');
  const studio = window.gameStudio;
  function bridge(cmd, payload, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!stage.contentWindow) { reject(new Error('no stage')); return; }
      var id = ++reqSeq;
      var timer = setTimeout(function () {
        delete pending[id];
        reject(new Error('bridge timeout: ' + cmd));
      }, timeoutMs || 4000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      if (studio && studio.remote) {
        studio.send('cmd', {tlPanel:1,id,cmd,payload:payload || {}});
        return;
      }
      stage.contentWindow.postMessage(
        { tlPanel: 1, id: id, cmd: cmd, payload: payload || {} },
        location.protocol === 'file:' ? '*' : location.origin);
    });
  }
  window.addEventListener('message', function (e) {
    if (location.protocol !== 'file:' && e.origin !== location.origin) return;
    if (e.source !== stage.contentWindow) return;
    if (studio && studio.remote) return;
    receive(e.data);
  });
  function receive(d) {
    if (!d || d.tlPanel !== 1) return;
    if (d.id && pending[d.id]) {
      var p = pending[d.id];
      delete pending[d.id];
      clearTimeout(p.timer);
      if (d.ok) p.resolve(d.result); else p.reject(new Error(d.error || 'bridge error'));
      return;
    }
    if (d.event === 'ready') {
      if (studio && !studio.remote && d.payload?.gameId === current?.slug) studio.send('ready',d);
      onReady(d.payload);
    }
    else if (d.event === 'gameEvent') {
  if (!d.payload || typeof d.payload !== 'object') {
    return;
  }

  logEvent(d.payload);
  studio?.activity(d.payload);

  window.dispatchEvent(
    new CustomEvent('livemini:game-event', {
      detail: {
        event: d.payload,
        game: current ? current.slug : null,
        gameTitle: current ? current.title : null,
        timestamp: Date.now()
      }
    })
  );
  }
    else if (d.event === 'config') { /* in-game host panel changed config; status poll reflects it */ }
  }

  function setBridge(state, text) {
    var el = $('bridgeState');
    el.className = 'pill pill-' + state;
    el.textContent = text;
    var strip = $('stripBridge');
    if (strip) { strip.className = state; strip.textContent = 'bridge ' + text; }
  }
  function onReady(payload) {
    if (!current || (payload && payload.gameId && payload.gameId !== current.slug)) return;
    bridgeReady = true;
    clearTimeout(readyTimer);
    $('stageOverlay').hidden = true;
    setBridge('ok', '● ' + current.slug);
    applyEffective().then(refreshStatus).catch(function () { /* status poll retries */ });
    refreshPresets();
  }

  function applyEffective() {
    if (!current || !bridgeReady) return Promise.resolve(false);
    var eff = effective(current.slug);
    var values = {
      tierThresholds: eff.tierThresholds,
      giftNameTiers: eff.giftTierRemap, // replace semantics in engine
      keyword: eff.keyword, roundSeconds: eff.roundSeconds,
      goalTarget: eff.goalTarget, goalTargets: eff.goalTargets,
      cooldowns: eff.cooldowns, multiplier: eff.multiplier,
      profanity: eff.profanity, blockedWords: eff.blockedWords,
      dedupe: eff.dedupe, emojiSpam: eff.emojiSpam,
      platformBadges: eff.platformBadges, ttsEnabled: !!eff.tts
    };
    if (studio) studio.send('settings',{values,safe:!!eff.safe});
    return bridge('configSet', { values: values })
      .then(function () { return bridge('safe', { on: !!eff.safe }); })
      .then(function () { return true; });
  }

  // ------------------------------------------------------------ stage
  function gameUrl(g, opts) {
    opts = opts || {};
    var q = [];
    if (opts.panel) q.push('panel=1');
    if (opts.sim) q.push('sim=1');
    if (opts.host) q.push('host=1');
    if (opts.safe) q.push('safe=1');
    return 'games/' + g.slug + '/' + (q.length ? '?' + q.join('&') : '');
  }
  function obsUrl(g, forceSim) {
    if (studio && !forceSim) return location.origin+'/play';
    return new URL(gameUrl(g, {
      sim: forceSim || $('linkSim').checked,
      host: $('linkHost').checked, safe: $('linkSafe').checked
    }), location.href).href;
  }
  function loadGame(g, keepHash, scene) {
  if (!g) return;

  if (studio && !scene) {
    return studio.select(g);
  }

  for (const id of Object.keys(pending)) {
    clearTimeout(pending[id].timer);
    pending[id].reject(new Error('Game switched'));
    delete pending[id];
  }

    current = g;
    bridgeReady = false;
    store.last = g.slug;
    store.recent = [g.slug].concat(store.recent.filter(function (s) { return s !== g.slug; })).slice(0, 8);
    save();
    if (!keepHash) history.replaceState(null, '', '#' + g.slug);
    document.title =
    g.title + ' | LiveMini.games Creator Studio';
    $('nowTitle').textContent = studio ? studio.title(g.slug) : String(g.num).padStart(3, '0') + ' · ' + g.title;
    $('nowTitle').title = g.title;
    syncNowMeta();
    $('stripPaused').textContent = 'paused —';
    $('stripTally').textContent = 'tally —';
    $('stripMult').textContent = (effective(g.slug).multiplier || 1) + '×';
    syncFavBtn();
    renderList(); renderRecent(); renderFields();
    setBridge('wait', 'loading ' + g.slug + '…');
    $('overlayMsg').textContent = 'Loading ' + g.title + '…';
    $('overlayDirect').href = gameUrl(g, {});
    $('stageOverlay').hidden = false;
    clearTimeout(readyTimer);
    readyTimer = setTimeout(function () {
      if (!bridgeReady) {
        setBridge('err', 'no bridge response');
        $('overlayMsg').textContent = 'Game did not answer the panel bridge. ' +
          'Serve over HTTP (not file://) or open it direct.';
        $('stageOverlay').hidden = false;
      }
    }, 8000);
    stage.src = studio ? scene.url : gameUrl(g, { panel: true, sim: !!effective(g.slug).sim });
  }
  function syncNowMeta() {
    if (!current) return;
    if (studio) {
      $('nowMeta').textContent = '#' + String(current.num).padStart(3, '0') + '   ·   ' + current.family +
        (hasOverrides(current.slug) ? '   ·   Custom settings' : '');
      return;
    }
    $('nowMeta').textContent = current.slug + ' · ' + current.family +
      (hasOverrides(current.slug) ? ' · has overrides' : '');
  }
  // Shuffle pool = currently visible/filtered list (search + family,
  // incl. ★ Favorites), excluding current. Empty / current-only is a
  // no-op with a status message, never a jump outside the filter.
  function shuffle() {
    var shown = filtered();
    var pool = shown.filter(function (g) { return !current || g.slug !== current.slug; });
    if (!pool.length) {
      $('copyMsg').textContent = shown.length
        ? 'Shuffle: only the current game matches the filter.'
        : 'Shuffle: no games match the filter.';
      return false;
    }
    $('copyMsg').textContent = '';
    loadGame(pool[Math.floor(Math.random() * pool.length)]);
    return true;
  }
  function syncShuffleBtn(shownCount) {
    var b = $('btnShuffle');
    var label = 'Random game from ' + shownCount + ' shown (r)';
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  function step(dir) {
    if (!current) return;
    var i = CAT.indexOf(current);
    loadGame(CAT[(i + dir + CAT.length) % CAT.length]);
  }
  function fitStage() {
    var wrap = $('stageWrap');
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    var box = $('stageScale');
    if (stageMode === 'actual') {
      // True 1080x1920; wrap keeps its height and scrolls internally,
      // so the phone first screen is unchanged.
      wrap.classList.add('actual');
      box.style.width = '1080px';
      box.style.height = '1920px';
      stage.style.transform = 'scale(1)';
      return;
    }
    wrap.classList.remove('actual');
    var s = Math.min(w / 1080, h / 1920);
    box.style.width = Math.floor(1080 * s) + 'px';
    box.style.height = Math.floor(1920 * s) + 'px';
    stage.style.transform = 'scale(' + s + ')';
  }
  function syncStageFitBtn() {
    if (studio) studio.fit(stageMode);
    else $('btnStageFit').textContent = stageMode === 'actual' ? 'Stage: actual ⤢' : 'Stage: fit';
    $('btnStageFit').classList.toggle('on', stageMode === 'actual');
  }
  if (window.ResizeObserver) new ResizeObserver(fitStage).observe($('stageWrap'));
  window.addEventListener('resize', fitStage);
  document.addEventListener('fullscreenchange', fitStage);

  // ------------------------------------------------------------ browser
  function filtered() {
    var q = $('q').value.trim().toLowerCase();
    var fam = $('familySel').value;
    var list = CAT.filter(function (g) {
      if (fam === 'recent' && store.recent.indexOf(g.slug) < 0) return false;
      if (fam === 'favorites' && store.favorites.indexOf(g.slug) < 0) return false;
      if (!['all','favorites','recent'].includes(fam) && g.family !== fam) return false;
      if (!q) return true;
      return (String(g.num).padStart(3, '0') + ' ' + g.title + ' ' + g.slug + ' ' + g.family)
        .toLowerCase().indexOf(q) >= 0;
    });
    var sort = fam === 'recent' ? 'recent' : $('sortSel').value;
    if (sort === 'title') list.sort(function (a, b) { return a.title.localeCompare(b.title); });
    else if (sort === 'fav') list.sort(function (a, b) {
      return (store.favorites.indexOf(b.slug) >= 0) - (store.favorites.indexOf(a.slug) >= 0) || a.num - b.num;
    });
    else if (sort === 'recent') list.sort(function (a, b) {
      var ra = store.recent.indexOf(a.slug), rb = store.recent.indexOf(b.slug);
      return (ra < 0 ? 999 : ra) - (rb < 0 ? 999 : rb) || a.num - b.num;
    });
    else list.sort(function (a, b) { return a.num - b.num; });
    return list;
  }
  function renderList() {
    var list = filtered();
    if (studio) studio.list(list,current);
    $('count').textContent = 'Showing ' + list.length + ' of ' + CAT.length + ' games';
    syncShuffleBtn(list.length);
    $('emptyState').hidden = list.length > 0;
    var box = $('gameList');
    box.innerHTML = '';
    list.forEach(function (g) {
      var row = document.createElement('div');
      row.className = 'game' + (current && g.slug === current.slug ? ' current' : '');
      row.setAttribute('role', 'option');
      row.dataset.slug = g.slug;
      var fav = store.favorites.indexOf(g.slug) >= 0;
      row.innerHTML = '<span class="num">' + String(g.num).padStart(3, '0') + '</span>' +
        '<span class="gt"><b></b><span>' + g.family + '</span></span>' +
        (hasOverrides(g.slug) ? '<span class="ovr">overrides</span>' : '') +
        '<button class="star' + (fav ? ' on' : '') + '" aria-pressed="' + fav +
        '" aria-label="Favorite ' +
        g.title.replace(/"/g, '') + '">' + (fav ? '★' : '☆') + '</button>';
      row.setAttribute('aria-selected',String(g.slug===current?.slug));
      row.querySelector('b').textContent = studio ? studio.title(g.slug) : g.title;
      if(studio)studio.row(row,g);
      var thumb = document.createElement('img');
      thumb.src = 'gallery/covers/' + g.num + '.webp';
      thumb.loading = 'lazy'; thumb.alt = ''; thumb.className = 'coverThumb';
      row.prepend(thumb);
      row.tabIndex = 0;
      row.addEventListener('keydown', function (e) {
        if (e.target === row && (e.key === 'Enter' || e.key === ' ')) {e.preventDefault();row.click();}
      });
      row.addEventListener('click', function (e) {
        if (e.target.closest('.star')) { toggleFav(g.slug); return; }
        if (!current || g.slug !== current.slug) loadGame(g);
      });
      box.appendChild(row);
    });
  }
  function renderRecent() {
    var wrap = $('recentWrap'), box = $('recent');
    var items = store.recent.map(bySlug).filter(Boolean);
    wrap.hidden = !items.length;
    box.innerHTML = '';
    items.forEach(function (g) {
      var c = document.createElement('button');
      c.className = 'chip';
      c.textContent = String(g.num).padStart(3, '0') + ' ' + g.title;
      c.addEventListener('click', function () { loadGame(g); });
      box.appendChild(c);
    });
  }
  function toggleFav(slug) {
    var i = store.favorites.indexOf(slug);
    if (i >= 0) store.favorites.splice(i, 1); else store.favorites.push(slug);
    save(); renderList(); syncFavBtn();
  }
  function syncFavBtn() {
    var option = $('familySel').querySelector('option[value="favorites"]');
    if (option) option.textContent = '★ Favorites (' + store.favorites.length + ')';
    if (!current) return;
    var fav = store.favorites.indexOf(current.slug) >= 0;
    if (!studio) $('btnFav').textContent = fav ? '★' : '☆';
    $('btnFav').classList.toggle('on', fav);
    $('btnFav').setAttribute('aria-pressed', String(fav));
  }
  // The library shares the saved games list. Keep an open panel in sync
  // without changing the active game or interrupting the stage.
  window.addEventListener('storage', function (event) {
    if (event.key !== STORE_KEY) return;
    try {
      var latest = JSON.parse(event.newValue || '{}').favorites;
      if (!Array.isArray(latest) || JSON.stringify(latest) === JSON.stringify(store.favorites)) return;
      store.favorites = latest;
      renderList();
      syncFavBtn();
    } catch (e) { /* Ignore incomplete settings written by another window. */ }
  });

  // ------------------------------------------------------------ settings UI
  // field key -> read/write against a settings layer object
  var FIELDS = [
    { key: 'smallMax', id: 'f-smallMax', get: function (s) { return s.tierThresholds.smallMax; },
      set: function (s, v) { s.tierThresholds = Object.assign({}, s.tierThresholds, { smallMax: Math.max(1, Number(v) || 99) }); },
      layerKey: 'tierThresholds' },
    { key: 'mediumMax', id: 'f-mediumMax', get: function (s) { return s.tierThresholds.mediumMax; },
      set: function (s, v) { s.tierThresholds = Object.assign({}, s.tierThresholds, { mediumMax: Math.max(2, Number(v) || 499) }); },
      layerKey: 'tierThresholds' },
    { key: 'remapSmall', id: 'f-remapSmall', get: function (s) { return remapName(s, 'small'); },
      set: function (s, v) { s.giftTierRemap = setRemap(s, 'small', v); }, layerKey: 'giftTierRemap' },
    { key: 'remapMedium', id: 'f-remapMedium', get: function (s) { return remapName(s, 'medium'); },
      set: function (s, v) { s.giftTierRemap = setRemap(s, 'medium', v); }, layerKey: 'giftTierRemap' },
    { key: 'remapLarge', id: 'f-remapLarge', get: function (s) { return remapName(s, 'large'); },
      set: function (s, v) { s.giftTierRemap = setRemap(s, 'large', v); }, layerKey: 'giftTierRemap' },
    { key: 'roundSeconds', id: 'f-roundSeconds', get: function (s) { return s.roundSeconds; },
      set: function (s, v) { s.roundSeconds = Math.max(0, Math.min(3600, Number(v) || 0)); } },
    { key: 'goal', id: 'f-goal',
      get: function (s) { return s.goalTargets && s.goalTargets.length ? s.goalTargets.join(',') : s.goalTarget; },
      set: function (s, v) {
        var raw = String(v || '').trim();
        if (raw.indexOf(',') >= 0) {
          s.goalTargets = raw.split(',').map(function (x) { return Math.round(Number(x.trim())); })
            .filter(function (x) { return isFinite(x) && x >= 0; });
          s.goalTarget = 0;
        } else { s.goalTarget = Math.max(0, Math.round(Number(raw) || 0)); s.goalTargets = []; }
      }, layerKey: 'goalTarget' },
    { key: 'keyword', id: 'f-keyword', get: function (s) { return s.keyword; },
      set: function (s, v) { s.keyword = String(v || '').trim(); } },
    { key: 'cdComment', id: 'f-cdComment', get: function (s) { return s.cooldowns.commentDedupeMs / 1000; },
      set: function (s, v) { s.cooldowns = Object.assign({}, s.cooldowns, { commentDedupeMs: Math.max(0, (Number(v) || 0) * 1000) }); },
      layerKey: 'cooldowns' },
    { key: 'cdGift', id: 'f-cdGift', get: function (s) { return s.cooldowns.giftMs / 1000; },
      set: function (s, v) { s.cooldowns = Object.assign({}, s.cooldowns, { giftMs: Math.max(0, (Number(v) || 0) * 1000) }); },
      layerKey: 'cooldowns' },
    { key: 'cdLike', id: 'f-cdLike', get: function (s) { return s.cooldowns.likeMs / 1000; },
      set: function (s, v) { s.cooldowns = Object.assign({}, s.cooldowns, { likeMs: Math.max(0, (Number(v) || 0) * 1000) }); },
      layerKey: 'cooldowns' },
    { key: 'profanity', id: 'f-profanity', get: function (s) { return s.profanity; },
      set: function (s, v) { s.profanity = v; } },
    { key: 'blockedWords', id: 'f-blockedWords', get: function (s) { return (s.blockedWords || []).join(', '); },
      set: function (s, v) { s.blockedWords = String(v || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); } },
    { key: 'dedupe', id: 'f-dedupe', check: true, get: function (s) { return s.dedupe; },
      set: function (s, v) { s.dedupe = !!v; } },
    { key: 'emojiSpam', id: 'f-emojiSpam', check: true, get: function (s) { return s.emojiSpam; },
      set: function (s, v) { s.emojiSpam = !!v; } },
    { key: 'platformBadges', id: 'f-platformBadges', get: function (s) { return s.platformBadges; },
      set: function (s, v) { s.platformBadges = v; } },
    { key: 'tts', id: 'f-tts', check: true, get: function (s) { return s.tts; },
      set: function (s, v) { s.tts = !!v; } },
    { key: 'safe', id: 'f-safe', check: true, get: function (s) { return s.safe; },
      set: function (s, v) { s.safe = !!v; } },
    { key: 'sim', id: 'f-sim', check: true, get: function (s) { return s.sim; },
      set: function (s, v) { s.sim = !!v; } }
  ];
  function remapName(s, tier) {
    var names = Object.keys(s.giftTierRemap || {});
    for (var i = 0; i < names.length; i++) if (s.giftTierRemap[names[i]] === tier) return names[i];
    return '';
  }
  function setRemap(s, tier, name) {
    var out = {};
    Object.keys(s.giftTierRemap || {}).forEach(function (n) {
      if (s.giftTierRemap[n] !== tier) out[n] = s.giftTierRemap[n];
    });
    name = String(name || '').trim();
    if (name) out[name] = tier;
    return out;
  }
  function layer() {
    if (scope === 'global') return store.global;
    if (!store.perGame[current.slug]) store.perGame[current.slug] = {};
    return store.perGame[current.slug];
  }
  function renderFields() {
    if (!current) return;
    var eff = effective(current.slug);
    var ov = overrides(current.slug);
    FIELDS.forEach(function (f) {
      var el = $(f.id);
      var v = f.get(eff);
      if (f.check) el.checked = !!v; else el.value = v == null ? '' : v;
      var badge = document.querySelector('[data-badge="' + f.key + '"]');
      if (badge) badge.hidden = !(scope === 'game' && (f.layerKey || f.key) in ov);
    });
    document.querySelectorAll('.mult').forEach(function (b) {
      b.classList.toggle('on', Number(b.dataset.mult) === eff.multiplier);
      b.setAttribute('aria-pressed', String(Number(b.dataset.mult) === eff.multiplier));
    });
    var mb = document.querySelector('[data-badge="multiplier"]');
    if (mb) mb.hidden = !(scope === 'game' && 'multiplier' in ov);
    $('scopeGlobal').classList.toggle('on', scope === 'global');
    $('scopeGame').classList.toggle('on', scope === 'game');
    $('scopeGlobal').setAttribute('aria-pressed', String(scope === 'global'));
    $('scopeGame').setAttribute('aria-pressed', String(scope === 'game'));
    $('btnClearOverrides').hidden = scope !== 'game' || !hasOverrides(current.slug);
    syncNowMeta();
    $('scopeNote').textContent = scope === 'global'
      ? 'Editing global defaults — applies to every game without an override.'
      : 'Editing overrides for ' + current.title + ' only. Badged fields override global; the rest inherit.';
  }
  function onFieldChange(f) {
    if (!current) return;
    var el = $(f.id);
    var before = effective(current.slug);
    // Write through a full effective copy so nested layer keys
    // (tierThresholds/cooldowns/remap) start from inherited values.
    var target = scope === 'global' ? store.global : layer();
    var working = scope === 'global' ? target : Object.assign(clone(before), target);
    f.set(working, f.check ? el.checked : el.value);
    var lk = f.layerKey || f.key;
    if (lk === 'goalTarget') { target.goalTarget = working.goalTarget; target.goalTargets = working.goalTargets; }
    else target[lk] = working[lk];
    save(); renderFields(); renderList();
    var after = effective(current.slug);
    if (!!before.sim !== !!after.sim) { loadGame(current); return; }
    var msgSeq = ++settingsMsgSeq, title = current.title, sc = scope;
    applyEffective().then(function () {
      if (msgSeq === settingsMsgSeq)
        $('settingsMsg').textContent = 'Applied to ' + title + ' (' + sc + ').';
    }).catch(function (e) {
      if (msgSeq === settingsMsgSeq)
        $('settingsMsg').textContent = 'Saved; apply pending: ' + e.message;
    });
  }
  FIELDS.forEach(function (f) {
    $(f.id).addEventListener('change', function () { onFieldChange(f); });
  });
  document.querySelectorAll('.mult').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!current) return;
      layer().multiplier = Number(b.dataset.mult);
      save(); renderFields();
      applyEffective().catch(function () { /* queued on ready */ });
    });
  });
  $('scopeGlobal').addEventListener('click', function () { scope = 'global'; renderFields(); });
  $('scopeGame').addEventListener('click', function () { scope = 'game'; renderFields(); });
  $('btnClearOverrides').addEventListener('click', function () {
    if (!current) return;
    if(studio) return studio.confirmAction('Clear custom settings?',current.title+' will use the global settings.','Clear settings',clearOverrides);
    clearOverrides();
  });
  function clearOverrides(){
    delete store.perGame[current.slug];
    save(); renderFields(); renderList();
    var eff = effective(current.slug);
    if (!!eff.sim !== (stage.src.indexOf('sim=1') >= 0)) loadGame(current);
    else applyEffective().catch(function () { /* queued */ });
    $('settingsMsg').textContent = 'Overrides cleared for ' + current.title + '.';
  }
  $('btnResetGlobal').addEventListener('click', function () {
    if(studio) return studio.confirmAction('Restore global settings?','This resets the shared settings for all games. Per-game changes are kept.','Restore defaults',resetGlobal);
    resetGlobal();
  });
  function resetGlobal(){
    store.global = defaults();
    save(); renderFields();
    applyEffective().catch(function () { /* queued */ });
    $('settingsMsg').textContent = 'Global reset to engine defaults.';
  }

  // presets (engine-owned; load target = global layer or this game's
  // override layer, chosen in the UI. Bridge preset load applies the
  // preset to the engine, configGet reads it back, panel stores it in
  // the chosen layer, then applyEffective re-applies the effective set
  // so the other layer still wins where it should.)
  function syncPresetScopeBtn() {
    $('btnPresetLoad').textContent = $('presetScope').value === 'game'
      ? 'Load → this game' : 'Load → global';
  }
  $('presetScope').addEventListener('change', function () {
    store.ui.presetScope = $('presetScope').value; save(); syncPresetScopeBtn();
  });
  function refreshPresets() {
    if (!bridgeReady) return;
    bridge('preset', { verb: 'list' }).then(function (names) {
      var sel = $('presetSel');
      sel.innerHTML = '';
      if (!names || !names.length) {
        var o = document.createElement('option');
        o.value = ''; o.textContent = '(no presets)';
        sel.appendChild(o);
      }
      (names || []).forEach(function (n) {
        var o = document.createElement('option');
        o.value = n; o.textContent = n;
        sel.appendChild(o);
      });
    }).catch(function () { /* bridge warming up */ });
  }
  function presetName() { return ($('presetName').value.trim() || $('presetSel').value || '').trim(); }
  $('btnPresetSave').addEventListener('click', function () {
    var name = presetName();
    if (!name) { $('settingsMsg').textContent = 'Name the preset first.'; return; }
    applyEffective()
      .then(function () { return bridge('preset', { verb: 'save', name: name }); })
      .then(function () { $('presetName').value = ''; refreshPresets();
        $('settingsMsg').textContent = 'Preset "' + name + '" saved.'; })
      .catch(function (e) { $('settingsMsg').textContent = 'Preset save failed: ' + e.message; });
  });
  $('btnPresetLoad').addEventListener('click', function () {
    var name = presetName();
    if (!name || !current) { $('settingsMsg').textContent = 'Pick a preset first.'; return; }
    var msgSeq = ++settingsMsgSeq;
    var target = $('presetScope').value === 'game' ? 'game' : 'global';
    var slug = current.slug, title = current.title;
    bridge('preset', { verb: 'load', name: name })
      .then(function (ok) {
        if (!ok) throw new Error('preset not found');
        return bridge('configGet', {});
      })
      .then(function (cfg) {
        var g = defaults();
        ['tierThresholds', 'keyword', 'roundSeconds', 'goalTarget', 'goalTargets',
         'cooldowns', 'multiplier', 'profanity', 'blockedWords', 'dedupe',
         'emojiSpam', 'platformBadges'].forEach(function (k) {
          if (cfg && cfg[k] !== undefined) g[k] = cfg[k];
        });
        g.giftTierRemap = (cfg && cfg.giftTierRemap) || {};
        g.tts = !!(cfg && cfg.ttsEnabled);
        if (target === 'game') {
          // Preset becomes this game's overrides; safe/sim are panel-only
          // and keep whatever override (if any) the game already had.
          var ov = {};
          ['tierThresholds', 'giftTierRemap', 'keyword', 'roundSeconds',
           'goalTarget', 'goalTargets', 'cooldowns', 'multiplier', 'profanity',
           'blockedWords', 'dedupe', 'emojiSpam', 'platformBadges', 'tts'
          ].forEach(function (k) { ov[k] = g[k]; });
          var prev = overrides(slug);
          if ('safe' in prev) ov.safe = prev.safe;
          if ('sim' in prev) ov.sim = prev.sim;
          store.perGame[slug] = ov;
          scope = 'game';
        } else {
          g.safe = store.global.safe; g.sim = store.global.sim;
          store.global = g;
          scope = 'global';
        }
        save(); renderFields(); renderList();
        return applyEffective();
      })
      .then(function () {
        if (msgSeq !== settingsMsgSeq) return;
        $('settingsMsg').textContent = target === 'game'
          ? 'Preset "' + name + '" loaded into this game (' + title + ') only; global unchanged.'
          : 'Preset "' + name + '" loaded into global.';
      })
      .catch(function (e) {
        if (msgSeq === settingsMsgSeq)
          $('settingsMsg').textContent = 'Preset load failed: ' + e.message;
      });
  });
  $('btnPresetDelete').addEventListener('click', function () {
    var name = presetName();
    if (!name) return;
    bridge('preset', { verb: 'delete', name: name })
      .then(function () { refreshPresets(); $('settingsMsg').textContent = 'Preset "' + name + '" deleted.'; })
      .catch(function (e) { $('settingsMsg').textContent = 'Preset delete failed: ' + e.message; });
  });

  // ------------------------------------------------------------ simulate
  function simViewer() {
    var name = $('simName').value.trim() || SIM_NAMES[simSeq % SIM_NAMES.length];
    simSeq++;
    return { name: name, photoUrl: '' };
  }
  function inject(ev) {
    window.dispatchEvent(
  new CustomEvent('livemini:practice-event', {
    detail: {
      event: ev,
      game: current ? current.slug : null,
      timestamp: Date.now()
    }
    })
  );
    if (studio) return Promise.resolve(studio.sample(ev));
    return bridge('inject', { event: ev }).then(function (ok) {
      $('simMsg').textContent = ok === false
        ? 'Event held/suppressed by engine gate (paused or cooldown).'
        : 'Sent ' + ev.type + ' to ' + current.title + '.';
      return ok;
    }).catch(function (e) {
      $('simMsg').textContent = 'Sim failed: ' + e.message;
      return false;
    });
  }
  document.querySelectorAll('.sim').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!current) return;
      var kind = b.dataset.sim, eff = effective(current.slug);
      var th = eff.tierThresholds;
      if (kind === 'comment') inject({ type: 'comment', viewer: simViewer(), text: $('simText').value || 'A' });
      else if (kind === 'like10') inject({ type: 'like', viewer: simViewer(), count: 10 });
      else if (kind === 'like100') inject({ type: 'like', viewer: simViewer(), count: 100 });
      else if (kind === 'join') inject({ type: 'join', viewer: simViewer() });
      else if (kind === 'follow') inject({ type: 'follow', viewer: simViewer() });
      else if (kind === 'share') inject({ type: 'share', viewer: simViewer() });
      else if (kind === 'gift-small') inject({ type: 'gift', viewer: simViewer(), coins: Math.min(10, th.smallMax), giftName: remapName(eff, 'small') });
      else if (kind === 'gift-medium') inject({ type: 'gift', viewer: simViewer(), coins: th.smallMax + 100, giftName: remapName(eff, 'medium') });
      else if (kind === 'gift-large') inject({ type: 'gift', viewer: simViewer(), coins: th.mediumMax + 500, giftName: remapName(eff, 'large') });
      else if (kind === 'flood') {
        var seq = [];
        for (var i = 0; i < 3; i++) seq.push({ type: 'gift', viewer: { name: SIM_NAMES[i], photoUrl: '' }, coins: 999, giftName: remapName(eff, 'large') });
        seq.push({ type: 'like', viewer: simViewer(), count: 100 });
        seq.push({ type: 'comment', viewer: simViewer(), text: $('simText').value || 'A' });
        seq.push({ type: 'join', viewer: simViewer() });
        seq.reduce(function (p, ev, idx) {
          return p.then(function () {
            return new Promise(function (r) { setTimeout(r, idx * 180); }).then(function () { return inject(ev); });
          });
        }, Promise.resolve());
      }
    });
  });

  // ------------------------------------------------------------ status + log
  var logCount = 0;
  function logCategory(ev) {
    if (ev.type === 'gift') return 'gift';
    if (ev.type === 'comment') return 'comment';
    return 'system'; // like/join/follow/share/anything else
  }
  function applyLogFilter() {
    var shown = 0, items = $('eventLog').children;
    for (var i = 0; i < items.length; i++) {
      var show = logFilter === 'all' || items[i].dataset.cat === logFilter;
      items[i].hidden = !show;
      if (show) shown++;
    }
    document.querySelectorAll('.logfilter').forEach(function (b) {
      b.classList.toggle('on', b.dataset.logfilter === logFilter);
      b.setAttribute('aria-pressed', String(b.dataset.logfilter === logFilter));
    });
    $('logCount').textContent = items.length
      ? 'Showing ' + shown + ' of ' + items.length + ' (' + logFilter + ')'
      : 'No events logged.';
  }
  document.querySelectorAll('.logfilter').forEach(function (b) {
    b.addEventListener('click', function () {
      logFilter = b.dataset.logfilter;
      store.ui.logFilter = logFilter; save(); applyLogFilter();
    });
  });
  function logEvent(ev) {
    if (!ev) return;
    logCount++;
    var li = document.createElement('li');
    li.dataset.cat = logCategory(ev);
    var bits = [ev.viewer || 'Viewer'];
    if (ev.type === 'comment') bits.push('"' + ev.text + '"');
    if (ev.type === 'gift') bits.push((ev.giftName || 'gift') + ' ' + ev.coins + ' coins' + (ev.tier ? ' (' + ev.tier + ')' : ''));
    if (ev.type === 'like') bits.push('×' + ev.count);
    li.innerHTML = '<span class="et"></span> ';
    li.querySelector('.et').textContent = ev.type;
    li.appendChild(document.createTextNode(bits.join(' ')));
    if (studio) {
      const clock=document.createElement('time');
      clock.textContent=new Date(ev.at||Date.now()).toTimeString().slice(0,8);
      li.prepend(clock);
    }
    var log = $('eventLog');
    log.insertBefore(li, log.firstChild);
    while (log.children.length > 50) log.removeChild(log.lastChild);
    applyLogFilter();
  }
  $('btnClearLog').addEventListener('click', function () {
    $('eventLog').innerHTML = ''; logCount = 0; applyLogFilter();
  });
  function refreshStatus() {
    if (!bridgeReady || !current) return Promise.resolve();
    return bridge('status', {}, 3000).then(function (st) {
      if (!st) return;
      var rows = [
        ['Game', current.title + ' (' + (st.gameId || current.slug) + ')'],
        ['Engine', st.version || '—'],
        ['Paused', st.paused ? 'yes' : 'no'],
        ['Multiplier', (st.multiplier || 1) + '×'],
        ['TTS', st.tts ? 'on' : 'off'],
        ['Safe guide', st.safe == null ? '—' : (st.safe ? 'on' : 'off')],
        ['Game engine', st.connected ? 'connected' : 'disconnected'],
        ['Gifts', st.tally ? st.tally.totalGifts + ' · ' + st.tally.totalCoins + ' coins' : '—'],
        ['Top gifter', st.tally && st.tally.top && st.tally.top[0]
          ? st.tally.top[0].name + ' (' + st.tally.top[0].coins + ')' : '—'],
        ['Events seen', String(logCount)],
        ['Gate', st.gateStats ? Object.keys(st.gateStats)
          .filter(function (k) { return st.gateStats[k]; })
          .map(function (k) { return k + ' ' + st.gateStats[k]; }).join(', ') || 'clean' : '—']
      ];
      $('statusList').innerHTML = rows.map(function (r) {
        return '<dt>' + r[0] + '</dt><dd></dd>';
      }).join('');
      Array.prototype.forEach.call($('statusList').querySelectorAll('dd'), function (dd, i) {
        dd.textContent = rows[i][1];
      });
      if (studio) studio.playback(st);
      else $('btnPause').textContent = st.paused ? '▶ Resume' : '⏸ Pause';
      $('stripPaused').textContent = st.paused ? 'paused yes' : 'paused no';
      $('stripTally').textContent = st.tally
        ? st.tally.totalGifts + (st.tally.totalGifts === 1 ? ' gift · ' : ' gifts · ') +
          st.tally.totalCoins + ' coins' : 'tally —';
      $('stripMult').textContent = (st.multiplier || 1) + '×';
      var c = st.collection;
      $('collectionInfo').textContent = c
        ? (c.collectLabel || c.themeTitle || 'Collection') + ': ' + c.rolesSeen + '/' + c.rolesTotal +
          ' roles · No. ' + c.no + (c.ceremonyVisible ? ' · ceremony showing' : '') +
          (c.cerQueued ? ' · ' + c.cerQueued + ' queued' : '') + (c.suppressed ? ' · own ID system' : '')
        : '— (no collection layer)';
      var s = st.state ? JSON.stringify(st.state, null, 1) : '—';
      $('stateInfo').textContent = s.length > 1500 ? s.slice(0, 1500) + '\n…' : s;
    }).catch(function () { /* transient; next poll */ });
  }
  setInterval(refreshStatus, 1500);

  // ------------------------------------------------------------ chrome
  $('btnPrev').addEventListener('click', function () { step(-1); });
  $('btnShuffle').addEventListener('click', shuffle);
  $('btnStageFit').addEventListener('click', function () {
    stageMode = stageMode === 'actual' ? 'fit' : 'actual';
    store.ui.stageMode = stageMode; save();
    syncStageFitBtn(); fitStage();
  });
  $('btnNext').addEventListener('click', function () { step(1); });
  $('btnFav').addEventListener('click', function () { if (current) toggleFav(current.slug); });
  $('btnReload').addEventListener('click', function () { if (current) loadGame(current); });
  $('btnRetry').addEventListener('click', function () { if (current) loadGame(current); });
  $('btnPause').addEventListener('click', function () {
    bridge('status', {}, 3000).then(function (st) {
      return bridge(st && st.paused ? 'resume' : 'pause', {});
    }).then(refreshStatus).catch(function () { /* not ready */ });
  });
  $('btnReset').addEventListener('click', function () {
    const reset=()=>bridge('reset', {}).then(refreshStatus).catch(function () { /* not ready */ });
    if (studio) studio.reset(reset);else reset();
  });
  $('btnFull').addEventListener('click', function () {
    var wrap = $('stageWrap');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (wrap.requestFullscreen) wrap.requestFullscreen();
  });
  $('btnObsOpen').addEventListener('click', function () {
    if (!current) return;
    const open=()=>window.open(obsUrl(current), '_blank', 'noopener');
    if(studio)studio.openOutput(open);else open();
  });
  function copyLink(url, msg) {
    function fallback() {
      var f = $('copyFallback');
      f.hidden = false; f.value = url; f.select();
      $('copyMsg').textContent = 'Copy manually:';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        $('copyFallback').hidden = true;
        $('copyMsg').textContent = msg;
      }).catch(fallback);
    } else fallback();
  }
  $('btnObsCopy').addEventListener('click', function () {
    if (current) copyLink(obsUrl(current), 'OBS link copied.');
  });
  $('btnObsSimCopy').addEventListener('click', function () {
    if (current) copyLink(obsUrl(current, true), 'OBS+sim link copied.');
  });
  $('btnClearFilters').addEventListener('click', function () {
    $('q').value = '';
    $('familySel').value = 'all';
    store.ui.family = 'all'; save();
    $('copyMsg').textContent = '';
    renderList();
    $('q').focus();
  });
  function toggleHelp(force) {
    var el = $('helpOverlay');
    el.hidden = typeof force === 'boolean' ? !force : !el.hidden;
    $('btnHelp').setAttribute('aria-expanded', String(!el.hidden));
    if (!el.hidden) $('btnHelpClose').focus();
  }
  $('btnHelp').addEventListener('click', function () { toggleHelp(); });
  $('btnHelpClose').addEventListener('click', function () { toggleHelp(false); });
  $('helpOverlay').addEventListener('click', function (e) {
    if (e.target === $('helpOverlay')) toggleHelp(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('helpOverlay').hidden) { toggleHelp(false); return; }
    if (!$('helpOverlay').hidden || document.querySelector('dialog[open]')) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === '/') { e.preventDefault(); studio?.showLibrary(); $('q').focus(); }
    else if (e.key === '?') toggleHelp();
    else if (e.key.toLowerCase() === 'f') $('btnFull').click();
    else if (e.key.toLowerCase() === 'r') shuffle();
  });
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      if(studio)return studio.tab(tab.dataset.tab);
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === tab); });
      ['games', 'manage', 'status'].forEach(function (name) {
        // Mid-width band tabs only switch Manage/Status; Games stays put.
        if (name === 'games' && window.innerWidth > 900) return;
        $(name + 'Col').classList.toggle('on', name === tab.dataset.tab);
      });
    });
  });
  $('q').addEventListener('input', renderList);
  $('familySel').addEventListener('change', function () {
    store.ui.family = $('familySel').value; save(); renderList();
  });
  $('sortSel').addEventListener('change', function () {
    store.ui.sort = $('sortSel').value; save(); renderList();
  });

  // ------------------------------------------------------------ init
  (function init() {
    var famSel = $('familySel');
    var opts = [['all', 'All (' + CAT.length + ')'],
      ['favorites', '★ Favorites (' + store.favorites.length + ')']];
    if (studio) opts.push(['recent','Recent']);
    Object.keys(FAMILIES).sort().forEach(function (f) {
      opts.push([f, f + ' (' + FAMILIES[f] + ')']);
    });
    opts.forEach(function (o) {
      var el = document.createElement('option');
      el.value = o[0]; el.textContent = o[1];
      famSel.appendChild(el);
    });
    famSel.value = store.ui.family || 'all';
    if (!famSel.value) famSel.value = 'all';
    $('sortSel').value = store.ui.sort || 'num';
    $('presetScope').value = store.ui.presetScope === 'game' ? 'game' : 'global';
    syncPresetScopeBtn(); syncStageFitBtn(); applyLogFilter();
    var start = bySlug((location.hash || '').slice(1)) || bySlug(store.last) || CAT[0];
    fitStage();
    if (studio) {
      renderList();
      studio.init(start, receive, scene => loadGame(bySlug(scene.slug), false, scene));
    } else if (start) loadGame(start, true);
    else setBridge('err', 'catalogue empty — run tools/build-catalogue.mjs');
    // Test/debug surface (read-only snapshot; panel works without it).
    window.__tlPanel = {
      catalogue: CAT, current: function () { return current; },
      effective: effective, store: function () { return clone(store); },
      bridgeReady: function () { return bridgeReady; },
      loadGame: function (slug) { var g = bySlug(slug); if (g) loadGame(g); return !!g; },
      bridge: bridge, shuffle: shuffle,
      filtered: function () { return filtered().map(function (g) { return g.slug; }); },
      stageMode: function () { return stageMode; },
      logFilter: function () { return logFilter; }
    };
  })();
})();
