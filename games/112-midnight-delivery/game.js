/* Midnight Delivery — 2 AM horror chase. Chat picks HAUNT (send the
   ghosts) or PROTECT (keep the rider alive). Rider delivers = PROTECT
   wins the round; ghosts catch him = HAUNT wins. First side to 3
   round wins takes the night. Canvas stand-in for the 3D chase. */
(function () {
  'use strict';

  // PASS9: canvas floats <-> TikLive.floats registry (cross-system vs DOM
  // juice floats; stage-px coords via main canvas rect). Claim at spawn
  // nudges the draw spot to a free rect, update() tracks the rise,
  // release() at death, spawn/draw yield while a recap card is up.
  function tl9Recap() { return !!(window.TikLive && TikLive.floats && TikLive.floats.recapUp()); }
  function tl9Fade() { return (window.TikLive && TikLive.floats && TikLive.floats.fadeFactor) ? TikLive.floats.fadeFactor() : 1; } /*PASS10*/
  function tl9Canvas() { return document.querySelector('#stage canvas'); }
  function tl9Rect(f, yOverride) {
    var c = tl9Canvas();
    var w = Math.max(170, Math.min(780, String(f.text || '').length * (f.size || 40) * 0.6));
    var h = (f.size || 40) * 1.3, y = (yOverride != null ? yOverride : f.y);
    if (!c || !window.TikLive || !TikLive.floats) return { x: f.x - w / 2, y: y - h / 2, w: w, h: h };
    var r = c.getBoundingClientRect();
    var sx = r.width / (c.width || 1032), sy = r.height / (c.height || 1000);
    return TikLive.floats.fromClientRect({ left: r.left + (f.x - w / 2) * sx, top: r.top + (y - h / 2) * sy, width: w * sx, height: h * sy });
  }
  function tl9Claim(f) {
    if (!window.TikLive || !TikLive.floats || tl9Recap()) return;
    var r = tl9Rect(f);
    var spot = TikLive.floats.claim(r.x, r.y, r.w, r.h, { ttl: 2200, source: 'canvas', text: String(f.text || '') || null }); /*PASS10 merge*/
    if (spot.merged) { /*PASS10: same-text survivor absorbs spawn, bump its label*/
      var _surv = (window.__tl10FloatByText || {})[String(f.text || '')];
      if (_surv && _surv !== f) { if (!_surv._tl10base) _surv._tl10base = _surv.text;
        _surv.text = _surv._tl10base + ' \u00d7' + spot.count;
        if (_surv.life > 0 && _surv.life <= 1) _surv.life = 1;
        if (_surv.born) _surv.born = Date.now(); }
      f.life = 0; f._tl10merged = true; return; }
    (window.__tl10FloatByText = window.__tl10FloatByText || {})[String(f.text || '')] = f; /*PASS10*/
    f._tl9id = spot.id;
    var c = tl9Canvas(), stage = document.getElementById('stage');
    if (c && stage) { // map claimed stage spot back to canvas coords (modest nudge only)
      var cr = c.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      var scale = stage.offsetWidth ? sr.width / stage.offsetWidth : 1;
      var cx = ((sr.left + (spot.x + r.w / 2) * scale) - cr.left) / (cr.width / (c.width || 1032));
      var cy = ((sr.top + (spot.y + r.h / 2) * scale) - cr.top) / (cr.height / (c.height || 1000));
      if (Math.abs(cx - f.x) < 330) f.x = cx;
      if (Math.abs(cy - f.y) < 270) f.y = cy;
      f.x = Math.max(175, Math.min(857, f.x)); /*PASS9 clamp*/
    }
  }
  function tl9Update(f, yOverride) {
    if (f && f._tl9id && window.TikLive && TikLive.floats) TikLive.floats.update(f._tl9id, tl9Rect(f, yOverride));
  }
  function tl9Release(f) {
    if (f && f._tl9id && window.TikLive && TikLive.floats) TikLive.floats.release(f._tl9id);
    if (f) { f._tl9id = null; var _m = window.__tl10FloatByText; /*PASS10*/
      if (_m && _m[String(f._tl10base || f.text || '')] === f) delete _m[String(f._tl10base || f.text || '')]; }
  }

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '112-midnight-delivery',
    // Round structure (suggested defaults — distance/catch rules are
    // not stated on the source page).
    deliveryDistance: 400,        // metres to the delivery point
    baseSpeed: 38,                // TEST SCALE m/s (real: ~2.4, so a
                                  // 400 m run fills the 3 min timer)
    roundTimerMs: 25000,          // TEST-SHORTENED (real: 180000)
    sidePickMs: 2500,             // TEST-SHORTENED (real: 30000)
    resultsMs: 5000,              // TEST-SHORTENED (real: 12000)
    seriesWins: 3,                // first to 3 round wins takes the night
    autoStart: true,              // unattended fallback: chase starts
                                  // itself; streamer S/button pre-empts
    // Rider / ghosts.
    riderHealth: 100,             // "scare" points; 0 = caught
    scareDamage: 16,              // per unshielded ghost contact
    ghostCap: 15,                 // concurrent ghosts; excess queues
    ghostBaseSpeed: 150,          // px/s closing before rider speed
    bigGhostSpeedBonus: 34,
    ambientGhostFloor: 2,         // baseline ghosts so one-sided rooms
    ambientGhostIntervalMs: 4000, // TEST-SHORTENED (real: 9000) still chase
    horrorIntensity: 1,           // 0..2 fog / flicker / vignette scale
    // Side rules.
    sideSwitchAllowed: true,      // comment the other word to switch
    commentCooldownMs: 1200,      // per-viewer keyword effect cooldown
    // GIFT SIDE MAPPING (judgment call — the source page does not say
    // which side a gift helps). Default: a gift helps the gifter's
    // own side. Flip giftSideMode to 'protect' or 'haunt' to make
    // every gift help that side instead. A gifter with no side is
    // auto-backed (paid gifts never drop, nobody is prompted away):
    // unjoinedGiftSide 'protect' | 'haunt' | 'balance' (smaller side).
    giftSideMode: 'gifter',
    unjoinedGiftSide: 'protect',
    followJoinSide: 'balance',    // sideless follower joins smaller side
    giftGapMs: 450,               // FIFO gift queue, overflow carries
    // Effects (suggested defaults).
    protectCommentSpeedPct: 2,    // +2% speed per PROTECT comment…
    protectCommentMs: 5000,       // …for 5 s, stacking to the cap
    protectCommentRepair: 2,      // …and repairs 2 scare points
    protectSpeedCapPct: 20,
    likesPerStreetlight: 100,     // every 100 likes: +5% speed…
    likeSpeedPct: 5,
    likeSpeedMs: 5000,            // TEST-SHORTENED (real: 10000)
    likeSpeedCapPct: 20,
    shieldMs: 8000,               // light-barrier lifetime
    fogMs: 5000,                  // haunt large-gift fog slow
    fogSpeedFactor: 0.75,
    // Streamer steering: autopilot dodges unattended; arrow/W/S keys
    // pre-empt it. Gifts never trigger the fallback.
    autopilot: true,
    hornCooldownMs: 6000,
    leaderboardRows: 5,
    rngSeed: 112,
    saveIntervalMs: 30000
  };

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshState() {
    return {
      phase: 'sidepick',          // sidepick -> chase -> results -> …
      round: 1,
      series: { haunt: 0, protect: 0 },
      nightWinner: null,
      outcome: null,              // delivered | caught | survived
      roundWinner: null,
      distance: 0,
      health: SETTINGS.riderHealth,
      speed: 0,
      shieldCharges: 0, shieldUntil: 0, shieldBy: null,
      boosts: [],                 // {pct, until, kind}
      fogUntil: 0, lightUntil: 0,
      ghosts: [], ghostQueue: [], // queue carries across rounds
      pendingEffects: [],         // protect effects banked off-chase
      sides: {},                  // name -> 'haunt' | 'protect'
      roundPoints: { haunt: 0, protect: 0 },
      contrib: {},                // name -> {haunt, protect} session
      viewers: {},
      rider: { x: 640, y: 560, manualUntil: 0 },
      keys: {},
      scroll: 0,
      sidePickEndsAt: Date.now() + SETTINGS.sidePickMs,
      chaseEndsAt: 0, resultsEndsAt: 0,
      nextAmbientAt: 0,
      lastHitAt: 0, lastBeatAt: 0, hornReadyAt: 0,
      giftQueue: [], nextGiftAt: 0,
      likeProgress: 0,
      ghostsSpawned: 0, ghostsRepelled: 0, scares: 0,
      lastEvent: null,
      rngState: SETTINGS.rngSeed,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var hauntBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var protectBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var distBar = TikLive.progressBar('📦 DELIVERY');
  var healthBar = TikLive.progressBar('❤️ RIDER NERVE');
  var $ = function (id) { return document.getElementById(id); };
  $('md-feed').appendChild(feed.root);
  $('md-haunters').appendChild(hauntBoard.root);
  $('md-protectors').appendChild(protectBoard.root);
  $('md-dist-bar').appendChild(distBar.root);
  $('md-health-bar').appendChild(healthBar.root);
  var canvas = $('md-canvas');
  var ctx = canvas.getContext('2d');
  var photoCache = {};
  // Pass-2 juice (presentation only).
  var shakeUntil = 0, shakeAmp = 0, hitStopUntil = 0, riderFlinchAt = 0, wheelieAt = 0;
  var chain = 0, chainUntil = 0, lastChainAt = 0, chainSide = null;
  var canvasFloats = [], shownScore = { haunt: 0, protect: 0 };
  var prevOrder = { haunt: [], protect: [] };
  var attractStep = 0, lastAttractAt = 0;
  function addShake(amp, ms) { shakeAmp = Math.max(shakeAmp, amp); shakeUntil = now() + ms; }
  function canvasFloat(text, x, y, color, size) { if (tl9Recap()) return; /*PASS9 recap-yield*/
    canvasFloats = canvasFloats.filter(function (f) { if (f.text === text) { tl9Release(f); return false; } return true; }); /*PASS9*/ for(var _l8=0;_l8<3;_l8++){var _hit8=false;for(var _j8=0;_j8<canvasFloats.length;_j8++){if(Math.abs(canvasFloats[_j8].y-y)<56&&Math.abs(canvasFloats[_j8].x-x)<460){_hit8=true;break;}}if(!_hit8)break;y-=58;} /*PASS8 lane*/ // PASS6
    canvasFloats.push({ text: text, x: Math.max(190, Math.min(842, x)), y: y, vy: -145, born: now(), life: 1700,
      color: color || '#fff', size: size || 40 }); tl9Claim(canvasFloats[canvasFloats.length - 1]); /*PASS9 claim*/
    while (canvasFloats.length > 3) tl9Release(canvasFloats.shift()); /*PASS9*/
  }
  function bumpChain(side) {
    chain = (side === chainSide && now() - lastChainAt < 4500) ? chain + 1 : 1;
    chainSide = side; lastChainAt = now(); chainUntil = now() + 4500;
    if (chain >= 3) canvasFloat((side === 'haunt' ? '👻 HAUNT' : '🛡️ PROTECT') +
      ' CHAIN x' + chain, 516, 196, side === 'haunt' ? '#d8b4fe' : '#a5f3fc', 52);
  }

  // ------------------------------------------------------------ helpers
  function now() { return Date.now(); }
  function rng() {
    state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
    var t = state.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function setStatus(t) { $('md-status').textContent = t; }
  function setMoment(t) { $('md-moment').textContent = t; }
  function setBanner(t, cls) {
    var b = $('md-banner');
    b.textContent = t;
    b.className = cls || '';
  }
  function rememberViewer(viewer) {
    state.viewers[viewer.name] = { name: viewer.name,
      photoUrl: viewer.photoUrl || '', color: TikLive.colorFor(viewer.name) };
    if (viewer.photoUrl && !photoCache[viewer.name]) {
      var img = new Image();
      img.src = viewer.photoUrl;
      photoCache[viewer.name] = img;
    }
    return state.viewers[viewer.name];
  }
  function sideCount(side) {
    return Object.keys(state.sides).filter(function (n) {
      return state.sides[n] === side;
    }).length;
  }
  function smallerSide() {
    return sideCount('haunt') <= sideCount('protect') ? 'haunt' : 'protect';
  }
  function score(name, side, pts) {
    if (!state.contrib[name]) state.contrib[name] = { haunt: 0, protect: 0 };
    state.contrib[name][side] += pts;
    state.roundPoints[side] += pts;
  }
  function joinSide(viewer, side, via) {
    var prev = state.sides[viewer.name];
    if (prev === side) return false;
    if (prev && !SETTINGS.sideSwitchAllowed) {
      feed.push({ viewer: viewer, text: '🚫 side-switching is off tonight' });
      return false;
    }
    state.sides[viewer.name] = side;
    state.lastEvent = 'side:' + side + ':' + viewer.name;
    feed.push({ viewer: viewer, text: (side === 'haunt' ? '👻 HAUNT' : '🛡️ PROTECT') +
      (prev ? ' (switched sides!)' : ' joined') + (via ? ' · ' + via : '') });
    floatText((side === 'haunt' ? '👻 ' : '🛡️ ') + viewer.name);
    return true;
  }
  function autoSide(viewer, rule, via) {
    var side = rule === 'balance' ? smallerSide() : rule;
    joinSide(viewer, side, via);
    return side;
  }
  function floatText(text, xPct, yPct) {
    var el = document.createElement('div');
    el.className = 'md-float';
    el.textContent = text;
    el.style.left = (xPct != null ? xPct : 26 + rng() * 48) + '%';
    el.style.top = (yPct != null ? yPct : 34 + rng() * 30) + '%';
    var olds6 = document.querySelectorAll('.md-float'); olds6.forEach(function (o) { if (o.textContent === text) o.remove(); }); olds6 = document.querySelectorAll('.md-float'); for (var oi6 = 0; oi6 < olds6.length; oi6++) olds6[oi6].remove(); /*PASS8 dedupe+cap1*/
    $('md-scene').appendChild(el);
    setTimeout(function () { el.remove(); }, 3300);
  }
  function burst(n, glyphs) {
    var fx = $('md-fx');
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      d.className = 'md-fall';
      d.textContent = glyphs[Math.floor(rng() * glyphs.length)];
      d.style.left = (rng() * 94) + '%';
      d.style.top = '-40px';
      d.style.animationDelay = (rng() * 0.5) + 's';
      fx.appendChild(d);
      (function (el) { setTimeout(function () { el.remove(); }, 2900); })(d);
    }
  }
  function boostPct(kind) {
    var t = now();
    var sum = 0;
    state.boosts.forEach(function (b) {
      if (b.until > t && (!kind || b.kind === kind)) sum += b.pct;
    });
    return sum;
  }
  function addBoost(pct, ms, kind) {
    state.boosts.push({ pct: pct, until: now() + ms, kind: kind || 'protect' });
  }
  function repair(n) {
    state.health = Math.min(SETTINGS.riderHealth, state.health + n);
  }
  function addShield(charges, by) {
    state.shieldCharges += charges;
    state.shieldUntil = Math.max(state.shieldUntil, now() + SETTINGS.shieldMs);
    state.shieldBy = by;
  }

  // ------------------------------------------------------------ ghosts
  function spawnGhost(by, big) {
    var ghost = {
      by: by, big: !!big,
      x: 40 + rng() * 200,
      y: Math.max(300, Math.min(800,
        state.rider.y + (rng() - 0.5) * 520)),
      vx: 0, seed: rng() * 1000, repelled: false
    };
    state.ghosts.push(ghost);
    state.ghostsSpawned++;
    return ghost;
  }
  function queueGhost(by, big) {
    // Cap + spawn queue: overflow (incl. paid wave ghosts) carries
    // over into the chase / next round — never dropped.
    if (state.phase === 'chase' && state.ghosts.length < SETTINGS.ghostCap) {
      spawnGhost(by, big);
    } else {
      state.ghostQueue.push({ by: by, big: !!big });
    }
  }
  function drainGhostQueue() {
    while (state.phase === 'chase' && state.ghostQueue.length &&
           state.ghosts.length < SETTINGS.ghostCap) {
      var q = state.ghostQueue.shift();
      spawnGhost(q.by, q.big);
    }
  }
  function repelGhost(ghost) {
    ghost.repelled = true;
    ghost.vx = -300;
    state.ghostsRepelled++;
  }

  // ------------------------------------------------------------ round flow
  function startChase(byStreamer) {
    if (state.phase !== 'sidepick') return;
    state.phase = 'chase';
    state.distance = 0;
    state.health = SETTINGS.riderHealth;
    state.outcome = null;
    state.roundWinner = null;
    state.chaseEndsAt = now() + TikLive.roundSeconds(SETTINGS.roundTimerMs / 1000) * 1000 /*pass13 host round*/;
    state.nextAmbientAt = now() + SETTINGS.ambientGhostIntervalMs;
    setBanner('👻 THE CHASE IS ON — ' + SETTINGS.deliveryDistance +
      ' m to delivery! 🛵', 'chase');
    setStatus('🛵 2 AM. The rider floors it — HAUNT sends ghosts, PROTECT keeps him alive!');
    setMoment('👻 HAUNT = ghost · 🛡️ PROTECT = shield/speed · 🎁 gifts help YOUR side');
    feed.push({ text: '🛵 round ' + state.round + ' chase started' +
      (byStreamer ? ' (streamer)' : '') });
    // Banked protect effects land now; queued ghosts pour in.
    var pending = state.pendingEffects.splice(0, state.pendingEffects.length);
    pending.forEach(function (fn) { fn(); });
    if (typeof applyDepthBanked === 'function') applyDepthBanked(); // depth banked haunt benefits land too
    drainGhostQueue();
    if (typeof checkComeback === 'function') checkComeback(); // depth MOONRISE watch
    TikLive.audio.beep(392, 300);
    TikLive.audio.beep(392, 300);
    render();
  }
  function endRound(outcome) {
    // Delivery is checked before a catch in the tick, so reaching the
    // door on the same tick a ghost touches him counts as delivered.
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.torch = null; D.hazardUntil = 0; D.chantBy = {}; D.chantVotes = 0; } // depth: no blackout bite in results
    state.phase = 'results';
    state.outcome = outcome;
    var winner = outcome === 'caught' ? 'haunt' : 'protect';
    state.roundWinner = winner;
    state.series[winner]++;
    state.resultsEndsAt = now() + SETTINGS.resultsMs;
    state.ghosts = [];
    var night = state.series[winner] >= SETTINGS.seriesWins;
    if (night) state.nightWinner = winner;
    var topH = boardRows('haunt')[0];
    var topP = boardRows('protect')[0];
    if (outcome === 'caught') {
      $('md-ceremony-emoji').textContent = '👻🌙😱';
      $('md-ceremony-title').textContent = 'CAUGHT!';
      $('md-ceremony-sub').textContent = 'The ghosts got him ' +
        Math.max(0, Math.round(SETTINGS.deliveryDistance - state.distance)) +
        ' m from the door — HAUNT wins round ' + state.round + '!';
      setBanner('👻 CAUGHT — HAUNT WINS THE ROUND 👻', 'danger');
      burst(18, ['👻', '🌙', '🦇']);
      TikLive.audio.sad();
      TikLive.audio.thud();
    } else {
      $('md-ceremony-emoji').textContent = outcome === 'survived' ? '🌅🛵🎉' : '📦🛵🎉';
      $('md-ceremony-title').textContent =
        outcome === 'survived' ? 'HE SURVIVED THE NIGHT!' : 'DELIVERED!';
      $('md-ceremony-sub').textContent = outcome === 'survived'
        ? 'Timer out, rider still rolling — PROTECT wins round ' + state.round + '!'
        : 'Package delivered at 2 AM — PROTECT wins round ' + state.round + '!';
      setBanner('📦 DELIVERED — PROTECT WINS THE ROUND 🛡️', 'delivered');
      burst(22, ['🎉', '✨', '📦', '💡']);
      TikLive.audio.fanfare();
    }
    $('md-ceremony-stand').innerHTML =
      (night ? '🏆 <b>' + winner.toUpperCase() +
        ' TAKES THE NIGHT ' + state.series.haunt + '–' +
        state.series.protect + '!</b><br>' : '') +
      'Series: 👻 ' + state.series.haunt + ' — ' + state.series.protect +
      ' 🛡️ (first to ' + SETTINGS.seriesWins + ')<br>' +
      '👻 Top haunter: <b>' + TikLive.escapeHtml(topH ? topH.name : '—') +
      '</b> (' + (topH ? topH.value : 0) + ')<br>' +
      '🛡️ Top protector: <b>' + TikLive.escapeHtml(topP ? topP.name : '—') +
      '</b> (' + (topP ? topP.value : 0) + ')';
    $('md-ceremony-recap').textContent = '📊 Round recap: ' + state.scares +
      ' scares · ' + state.ghostsRepelled + ' ghosts repelled · ' +
      state.ghostsSpawned + ' ghosts sent · nerve left ' +
      Math.max(0, Math.round(state.health));
    addShake(outcome === 'caught' ? 14 : 8, 500);
    $('md-ceremony').classList.remove('hidden');
    setStatus(outcome === 'caught'
      ? '👻 The delivery box goes dark… next rider, next round.'
      : '📦 Doorbell rung. Somewhere, a ghost is furious.');
    feed.push({ text: (winner === 'haunt' ? '👻 HAUNT' : '🛡️ PROTECT') +
      ' wins round ' + state.round + ' (' + outcome + ')' });
    state.lastEvent = 'round:' + outcome + ':' + winner;
    save();
    render();
  }
  function nextRound() {
    if (state.nightWinner) {
      state.series = { haunt: 0, protect: 0 };
      state.nightWinner = null;
      state.round = 1;
      feed.push({ text: '🌙 a new night begins — series reset' });
    } else {
      state.round++;
    }
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.comebackUsed = false; D.torch = null; D.hazardUntil = 0; D.chantBy = {}; D.chantVotes = 0; } // depth MOONRISE re-arms per round
    state.phase = 'sidepick';
    state.distance = 0;
    state.health = SETTINGS.riderHealth;
    state.shieldCharges = 0;
    state.boosts = [];
    state.fogUntil = 0;
    state.roundPoints = { haunt: 0, protect: 0 };
    state.sidePickEndsAt = now() + SETTINGS.sidePickMs;
    $('md-ceremony').classList.add('hidden');
    setBanner('🌙 ROUND ' + state.round +
      ' — comment HAUNT or PROTECT!');
    setStatus('🛵 A new delivery, a new street. Sides carry over — switch by commenting the other word.');
    feed.push({ text: '🌙 round ' + state.round + ' — pick a side' });
    render();
  }
  function boardRows(side) {
    return Object.keys(state.contrib).map(function (name) {
      var v = state.viewers[name] || { name: name, photoUrl: '' };
      return { name: name, photoUrl: v.photoUrl,
        value: Math.round(state.contrib[name][side]) };
    }).filter(function (r) { return r.value > 0; })
      .sort(function (a, b) { return b.value - a.value; });
  }

  // ------------------------------------------------------------ effects
  function protectEffect(fn) {
    // Off-chase protect effects bank and land at chase start.
    if (state.phase === 'chase') fn();
    else state.pendingEffects.push(fn);
  }
  function hauntGift(viewer, tier, coins) {
    if (tier === 'small') {
      queueGhost(viewer.name, true);
      setStatus('👻 ' + viewer.name + ' sent a BIG ghost!');
      feed.push({ viewer: viewer, text: '🎁 big ghost!' });
      TikLive.audio.beep(220, 320);
    } else if (tier === 'medium') {
      for (var i = 0; i < 3; i++) queueGhost(viewer.name, false);
      setStatus('👻👻👻 ' + viewer.name + ' sent a ghost wave!');
      feed.push({ viewer: viewer, text: '🎁 ghost wave ×3' });
      TikLive.audio.beep(196, 380);
    } else {
      for (var j = 0; j < 6; j++) queueGhost(viewer.name, j === 0);
      state.fogUntil = now() + SETTINGS.fogMs;
      setStatus('🌫️ ' + viewer.name + ' unleashed the HORDE + fog — rider slowed!');
      setBanner('🌫️ HORDE + FOG — RIDER SLOWED 🌫️', 'danger');
      feed.push({ viewer: viewer, text: '🎁 HORDE ×6 + fog!' });
      burst(12, ['👻', '🦇', '🌫️']);
      TikLive.audio.sad();
    }
    score(viewer.name, 'haunt', Math.max(5, Math.round(coins / 10)));
  }
  function protectGift(viewer, tier, coins) {
    if (tier === 'small') {
      protectEffect(function () { addBoost(20, 4000, 'gift'); repair(6); });
      setStatus('💨 ' + viewer.name + ' boosted the rider — speed + nerve!');
      feed.push({ viewer: viewer, text: '🎁 speed boost' });
      TikLive.audio.beep(880, 180);
    } else if (tier === 'medium') {
      protectEffect(function () { addShield(2, viewer.name); repair(10); });
      setStatus('🛡️ ' + viewer.name + ' raised a light barrier around the rider!');
      feed.push({ viewer: viewer, text: '🎁 light barrier ×2' });
      TikLive.audio.chaChing();
    } else {
      protectEffect(function () {
        var blasted = 0;
        state.ghosts.forEach(function (g) {
          if (!g.repelled) { repelGhost(g); blasted++; }
        });
        addBoost(30, 4000, 'gift');
        repair(18);
        if (!blasted) addShield(2, viewer.name); // never wasted
        setMoment('✨ HOLY LIGHT! ' + blasted + ' ghosts repelled!');
      });
      setStatus('✨ ' + viewer.name + ' called down HOLY LIGHT!');
      setBanner('✨ HOLY LIGHT BLAST ✨', 'delivered');
      feed.push({ viewer: viewer, text: '🎁 HOLY LIGHT blast!' });
      burst(16, ['✨', '💡', '⭐']);
      TikLive.audio.fanfare();
    }
    score(viewer.name, 'protect', Math.max(5, Math.round(coins / 10)));
  }
  function applyGift(g) {
    var viewer = rememberViewer(g.viewer);
    var side;
    if (SETTINGS.giftSideMode === 'protect' || SETTINGS.giftSideMode === 'haunt') {
      side = SETTINGS.giftSideMode;
      if (!state.sides[viewer.name]) joinSide(viewer, side, 'gift');
    } else {
      side = state.sides[viewer.name] ||
        autoSide(viewer, SETTINGS.unjoinedGiftSide, 'gift auto-back');
    }
    state.lastEvent = 'gift:' + side + ':' + g.tier + ':' + viewer.name;
    if (side === 'haunt') hauntGift(viewer, g.tier, g.coins);
    else protectGift(viewer, g.tier, g.coins);
    bumpChain(side);
    if (g.tier === 'large') { addShake(10, 420); hitStopUntil = now() + 70; }
    if (side === 'protect') wheelieAt = now();
    canvasFloat((side === 'haunt' ? '👻 ' : '🛡️ ') + viewer.name,
      state.rider.x, state.rider.y - 240, side === 'haunt' ? '#d8b4fe' : '#a5f3fc',
      g.tier === 'large' ? 50 : 38);
    render();
    save();
  }
  function sideBurst(viewer, side, why) {
    if (side === 'haunt') {
      queueGhost(viewer.name, false);
      queueGhost(viewer.name, false);
      setStatus('👻 ' + viewer.name + ' ' + why + ' — two ghosts join the hunt!');
    } else {
      protectEffect(function () { addShield(1, viewer.name); addBoost(10, 3000, 'burst'); });
      setStatus('🛡️ ' + viewer.name + ' ' + why + ' — barrier + speed for the rider!');
    }
    score(viewer.name, side, 15);
  }


  /* ---- DEPTH PASS (bespoke midnight-delivery; HAUNT/PROTECT chase
     unchanged): LANTERN moon-charge — LANTERN pumps (+6, 5s per-viewer
     gate), plain chat (+3, 5s gate), gifts (+6/+10/+14 by tier),
     likes (+1 per 10), shares/follows (+5) raise it; at 60-99 LANTERN
     claims it for the CLAIMER'S side (a sideless claimer auto-backs
     exactly like a sideless gifter — unjoinedGiftSide, or the forced
     giftSideMode side — and joins that roster only on the claim):
     PROTECT = repair 20 nerve + light barrier x2 (banked off-chase
     via protectEffect, like protect gifts); HAUNT = nerve drain 12
     floored at 20 (never a catch by itself) + strip 1 barrier charge
     (banked off-chase, lands at chase start). At 100 unspent a
     MOONBURST: the leading side is checked — protect ahead: nerve
     -12 floored at 25 + strip 1 barrier; haunt ahead: nerve +15
     repaired + fog cleared; tied: nerve -6 floored at 25. Penalties
     never touch series/distance, the paid gift queue, queued ghosts
     or banked protect effects, and can never end the round.
     DASH vs SNEAK tactic vote, first to 3 distinct, switchable, 45s
     (dash: rider speed x1.18 but ghosts track x1.25; sneak: rider
     x0.88 but ghosts track x0.55). BLACKOUT hazard: 3 distinct
     chanting BLACKOUT (or the periodic blackout during a chase) vs
     TORCH x3 distinct in 8s (+10 charge, repair 6) or it bites
     (charge -15, nerve -8 floored at 20, strip 1 barrier). MOONRISE
     x3 comeback: opens for the trailing side — series down 2+, or in
     the chase nerve <=45 (protect trailing) / distance >=260m with
     nerve >=60 (haunt trailing) — MOONRISE x3 distinct pays that
     side its benefit (protect repair 18 + barrier x1 banked; haunt
     drain 10 floored at 20 + strip 1), once per round, re-armed each
     round. A MOONKEY to claim every 5 gifts (MOONKEY: moon shield vs
     the next moonburst/blackout bite + the claimer's side benefit,
     small: repair 10 + barrier x1 / drain 6 floored at 20 + strip 1;
     sideless claimer auto-backs like a gift). Night Crew XP ranks
     persisted in localStorage. All depth words exact-match
     (case-insensitive) and are intercepted BEFORE the HAUNT/PROTECT
     substring matching — and no depth word (LANTERN/DASH/SNEAK/
     BLACKOUT/TORCH/MOONRISE/MOONKEY) contains HAUNT or PROTECT — so
     a depth word never joins/switches a side, spawns a ghost or adds
     rider speed by itself; only a successful LANTERN/MOONKEY claim
     auto-backs a sideless claimer, like a gift. Inactive TORCH/
     MOONRISE/MOONKEY are no-ops with no XP. ---- */
  var CREW_KEY = TikLive.roomKey('112-midnight-delivery-crew');
  var D = { charge: 0, lanternClaims: 0, overflows: 0, overflowUntil: 0,
    dashVotes: 0, sneakVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, torch: null,
    torchWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    goldenPending: 0, moonkeyClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0, banked: [],
    fans: {}, rankUps: 0, chatAt: {}, lanternAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans = savedCrew; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Night Owl', 'Lantern Bearer', 'Moon Courier', 'Ghost Whisperer', 'Midnight Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the night crew.' }); }
    saveCrew();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  function depthDelta() {
    var d = { speedMult: 1, ghostTrackMult: 1 };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'dash') { d.speedMult = 1.18; d.ghostTrackMult = 1.25; }
    else if (D.mode === 'sneak') { d.speedMult = 0.88; d.ghostTrackMult = 0.55; }
    return d;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '🗝️ The moonkey shield absorbs the ' + reason + '.' });
    renderDepth();
    return true;
  }
  function leadingSide() {
    if (state.series.haunt !== state.series.protect)
      return state.series.haunt > state.series.protect ? 'haunt' : 'protect';
    if (state.roundPoints.haunt !== state.roundPoints.protect)
      return state.roundPoints.haunt > state.roundPoints.protect ? 'haunt' : 'protect';
    if (state.phase === 'chase' && state.health <= 45) return 'haunt';
    if (state.phase === 'chase' && state.distance >= 280) return 'protect';
    return null;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🏮💨 Moon-charge hit 100 unspent — MOONBURST!' });
      if (!consumeShield('moonburst')) {
        var lead = leadingSide();
        if (lead === 'protect') {
          state.health = Math.max(25, state.health - 12);
          if (state.shieldCharges > 0) state.shieldCharges--;
        } else if (lead === 'haunt') { repair(15); state.fogUntil = 0; }
        else state.health = Math.max(25, state.health - 6);
        setBanner('🌕 MOONBURST! The leading side is checked — claim LANTERN at 60-99!');
        feed.push({ viewer: null, text: '🌕 Moonburst: ' + (lead ? lead.toUpperCase() +
          ' was leading and is checked (nerve floored, never a catch)' : 'tied night, nerve -6 floored at 25') +
          '. Queued paid gifts/ghosts and banked effects safe.' });
        TikLive.audio.sad();
        render();
      }
    } else D.charge += n;
    renderDepth();
  }
  function claimSide(viewer, via) {
    // Side-aware claim: the claimer's own side; sideless auto-backs
    // exactly like a sideless gifter (forced giftSideMode included).
    if (SETTINGS.giftSideMode === 'protect' || SETTINGS.giftSideMode === 'haunt') {
      if (!state.sides[viewer.name]) joinSide(viewer, SETTINGS.giftSideMode, via);
      return SETTINGS.giftSideMode;
    }
    return state.sides[viewer.name] || autoSide(viewer, SETTINGS.unjoinedGiftSide, via);
  }
  function sideBenefit(viewer, side, kind) {
    var repairAmt = kind === 'lantern' ? 20 : kind === 'comeback' ? 18 : 10;
    var barrierAmt = kind === 'lantern' ? 2 : 1;
    var drainAmt = kind === 'lantern' ? 12 : kind === 'comeback' ? 10 : 6;
    if (side === 'protect') {
      protectEffect(function () { repair(repairAmt); addShield(barrierAmt, viewer.name); });
    } else {
      var fn = function () {
        state.health = Math.max(20, state.health - drainAmt); // floored: never a catch
        if (state.shieldCharges > 0) state.shieldCharges--;
      };
      if (state.phase === 'chase') fn(); else D.banked.push(fn);
    }
  }
  function applyDepthBanked() {
    if (typeof D === 'undefined' || !D) return;
    var banked = D.banked.splice(0, D.banked.length);
    banked.forEach(function (fn) { fn(); });
  }
  function trailingSide() {
    if (state.phase === 'results') return null;
    if (Math.abs(state.series.haunt - state.series.protect) >= 2)
      return state.series.haunt < state.series.protect ? 'haunt' : 'protect';
    if (state.phase !== 'chase') return null;
    if (state.health <= 45) return 'protect';
    if (state.distance >= 260 && state.health >= 60) return 'haunt';
    return null;
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback || D.comebackUsed) return;
    var target = trailingSide();
    if (!target) return;
    D.comeback = { by: {}, count: 0, voters: [], target: target };
    feed.push({ viewer: null, text: '🌅 ' + target.toUpperCase() +
      ' is trailing — chat comeback: MOONRISE x3 to lift them!' });
    setStatus('🌅 MOONRISE x3 to lift trailing ' + target.toUpperCase() + '!');
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.torch = { by: {}, count: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    setStatus('🌑 BLACKOUT! Every streetlight dies — chat TORCH x3 in 8s!');
    feed.push({ viewer: null, text: '🌑 BLACKOUT' +
      (caller ? ' (called in by ' + caller + ')' : '') +
      ' — chat: TORCH x3 in 8s or the dark bites!' });
    renderDepth();
  }
  function hazardBite() {
    D.torch = null; D.hazardWins++;
    if (consumeShield('blackout')) return;
    D.charge = Math.max(0, D.charge - 15);
    state.health = Math.max(20, state.health - 8); // floored: never a catch
    if (state.shieldCharges > 0) state.shieldCharges--;
    setStatus('🌑 The blackout bites — charge -15, nerve -8 (floored at 20)!');
    feed.push({ viewer: null, text: '🌑 Blackout bite: moon-charge -15, nerve -8 floored at 20, barrier -1. Queued paid gifts/ghosts and banked effects safe.' });
    TikLive.audio.sad();
    render();
  }
  function resetDepthAll() {
    D.charge = 0; D.lanternClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.dashVotes = 0; D.sneakVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.torch = null;
    D.torchWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.goldenPending = 0; D.moonkeyClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0; D.banked = [];
    D.fans = {}; D.rankUps = 0; D.chatAt = {}; D.lanternAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { lantern: document.getElementById('d-lantern'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.lantern, '🌕 MOONBURST!', 'd-bad');
    else set(dEls.lantern, D.charge >= 60 ? '🏮 LANTERN ' + D.charge + '!' : '🏮 lantern ' + D.charge + '/60',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, '💨DASH ' + D.dashVotes + '·🌑SNEAK ' + D.sneakVotes +
      (D.mode === 'dash' ? ' 💨' : D.mode === 'sneak' ? ' 🌑' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🔦 TORCH ' + (D.torch ? D.torch.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context, '🌅 MOONRISE ' + D.comeback.count + '/3', 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🌑 BLACKOUT ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🗝️ MOONKEY ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🗝️ moon shield up', 'd-ready');
    else set(dEls.context, '🗝️ moonkey ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Night Crew XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    var viewer = rememberViewer(ev.viewer);
    if (word === 'LANTERN') {
      if (D.charge >= 60) {
        D.charge = 0; D.lanternClaims++; awardXP(ev.viewer, 10);
        var side = claimSide(viewer, 'lantern auto-back');
        sideBenefit(viewer, side, 'lantern');
        burst('🏮', 8);
        feed.push({ viewer: null, text: '🏮 LANTERN! ' + name + ' claims the moon-charge for ' +
          side.toUpperCase() + (side === 'protect' ? ' — repair 20 + barrier x2!' :
            ' — nerve drain 12 (floored at 20) + barrier stripped!') });
        setStatus('🏮 LANTERN! ' + name + ' lights up the street for ' + side.toUpperCase() + '!');
        TikLive.audio.fanfare();
        render();
        checkComeback();
      } else if (Date.now() - (D.lanternAt[name] || 0) >= 5000) {
        D.lanternAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🏮 pumps the moon-charge — ' +
          (D.charge + 6) + '/60 (LANTERN claims at 60-99).' });
        addCharge(6);
      }
    } else if (word === 'DASH' || word === 'SNEAK') {
      var vside = word === 'DASH' ? 'dash' : 'sneak';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'dash') D.dashVotes--; else if (prev === 'sneak') D.sneakVotes--;
        D.voters[name] = vside;
        if (vside === 'dash') D.dashVotes++; else D.sneakVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (vside === 'dash' ? '💨 DASH' : '🌑 SNEAK') +
          ' — DASH ' + D.dashVotes + ' · SNEAK ' + D.sneakVotes +
          ' (first to 3 sets the tactic).' });
        if (D.dashVotes >= 3 || D.sneakVotes >= 3) {
          D.mode = D.dashVotes >= 3 ? 'dash' : 'sneak';
          D.modeUntil = Date.now() + 45000;
          D.dashVotes = 0; D.sneakVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'dash'
            ? '💨 DASH tactic for 45s — rider speed x1.18, but ghosts track x1.25!'
            : '🌑 SNEAK tactic for 45s — rider speed x0.88, but ghosts track x0.55!' });
          render();
        }
      }
    } else if (word === 'BLACKOUT') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 15000)
        feed.push({ viewer: ev.viewer, text: '🌑 the streetlights hold — no blackout right now.' });
      else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else feed.push({ viewer: ev.viewer, text: '🌑 BLACKOUT ' + D.chantVotes +
          '/3 — the streetlights flicker…' });
      }
    } else if (word === 'TORCH') {
      if (Date.now() < D.hazardUntil && D.torch && !D.torch.by[name]) {
        D.torch.by[name] = 1; D.torch.count++;
        awardXP(ev.viewer, 5);
        if (D.torch.count >= 3) {
          D.hazardUntil = 0; D.torch = null; D.torchWins++;
          setStatus('🔦 TORCH — chat relights the street, chase on!');
          feed.push({ viewer: null, text: '🔦 TORCH — chat relights the street, +10 moon-charge, repair 6.' });
          protectEffect(function () { repair(6); });
          addCharge(10);
        } else feed.push({ viewer: ev.viewer, text: '🔦 TORCH ' + D.torch.count + '/3 — relight the street!' });
      }
    } else if (word === 'MOONRISE') {
      if (D.comeback && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var voters = D.comeback.voters;
          var target = D.comeback.target;
          D.comeback = null; D.comebackUsed = true; D.comebackWins++;
          sideBenefit(viewer, target, 'comeback');
          burst('🌅', 8);
          feed.push({ viewer: null, text: '🌅 MOONRISE — chat comeback! ' +
            voters.join(', ') + ' lift trailing ' + target.toUpperCase() +
            (target === 'protect' ? ': repair 18 + barrier x1!' :
              ': nerve drain 10 (floored at 20) + barrier stripped!') });
          setStatus('🌅 MOONRISE! Trailing ' + target.toUpperCase() + ' finds a second wind!');
          TikLive.audio.fanfare();
          render();
        } else feed.push({ viewer: ev.viewer, text: '🌅 MOONRISE ' + D.comeback.count + '/3 — keep shouting…' });
      }
    } else if (word === 'MOONKEY') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.moonkeyClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var mside = claimSide(viewer, 'moonkey auto-back');
        sideBenefit(viewer, mside, 'moonkey');
        burst('🗝️', 8);
        feed.push({ viewer: null, text: '🗝️ ' + name +
          ' claims the MOONKEY for ' + mside.toUpperCase() +
          (mside === 'protect' ? ' — repair 10 + barrier x1, and' :
            ' — nerve drain 6 (floored at 20) + barrier stripped, and') +
          ' its shine shields the night from the next moonburst or blackout.' });
        setStatus('🗝️ MOONKEY! ' + name + ' takes the golden moonkey!');
        TikLive.audio.fanfare();
        render();
        checkComeback();
      }
    }
    renderDepth();
  }
  function depthGift(ev) {
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '🗝️ A MOONKEY glints on the wet road — chat: MOONKEY to claim it!' });
    }
    awardXP(ev.viewer, ev.tier === 'small' ? 5 : ev.tier === 'medium' ? 8 : 20);
    addCharge(ev.tier === 'small' ? 6 : ev.tier === 'medium' ? 10 : 14);
    checkComeback();
  }
  renderDepth();
  // depth: periodic blackout, hazard expiry, tactic expiry, comeback watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var t = Date.now();
    if (state.phase === 'chase' && t >= D.nextHazardAt && t >= D.hazardUntil &&
        t - D.lastHazardAt >= 15000) startHazard(null);
    if (D.torch && t >= D.hazardUntil) hazardBite();
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    // depth words exact-match, intercepted BEFORE HAUNT/PROTECT substring
    // matching (none contains HAUNT/PROTECT), so a depth word never
    // joins/switches a side, spawns a ghost or adds rider speed
    if (['LANTERN', 'DASH', 'SNEAK', 'BLACKOUT', 'TORCH', 'MOONRISE', 'MOONKEY'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); render(); return;
    }
    var text = (ev.text || '').toUpperCase();
    var wantsHaunt = /\bHAUNT\b/.test(text);
    var wantsProtect = /\bPROTECT\b/.test(text);
    var side = wantsHaunt ? 'haunt' : (wantsProtect ? 'protect' : null);
    if (side) {
      if (joinSide(viewer, side, 'comment')) awardXP(ev.viewer, 2); // depth night-crew XP
      if (state.sides[viewer.name] === side &&
          state.cooldowns.check('kw:' + viewer.name, SETTINGS.commentCooldownMs)) {
        score(viewer.name, side, 10);
        bumpChain(side);
        state.lastEvent = 'keyword:' + side + ':' + viewer.name;
        if (side === 'haunt') {
          queueGhost(viewer.name, false);
          setStatus('👻 ' + viewer.name + ' haunts the rider — a ghost drifts in!');
          feed.push({ viewer: viewer, text: '👻 sent a ghost' });
          TikLive.audio.beep(262, 240);
        } else {
          protectEffect(function () {
            if (boostPct('protect') < SETTINGS.protectSpeedCapPct) {
              addBoost(SETTINGS.protectCommentSpeedPct,
                SETTINGS.protectCommentMs, 'protect');
            }
            repair(SETTINGS.protectCommentRepair);
          });
          setStatus('🛡️ ' + viewer.name + ' protects the rider — speed + nerve!');
          feed.push({ viewer: viewer, text: '🛡️ shielded the rider' });
          TikLive.audio.beep(740, 160);
        }
      }
    } else if (state.sides[viewer.name]) {
      if (Date.now() - (D.chatAt[viewer.name] || 0) >= 5000) { // depth: plain chat raises moon-charge
        D.chatAt[viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3);
      }
      score(viewer.name, state.sides[viewer.name], 2);
      floatText((state.sides[viewer.name] === 'haunt' ? '👻 ' : '💡 ') + viewer.name);
      feed.push({ viewer: viewer, text: '💬 ' + (ev.text || '').slice(0, 42) });
    } else {
      if (Date.now() - (D.chatAt[viewer.name] || 0) >= 5000) { // depth: plain chat raises moon-charge
        D.chatAt[viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3);
      }
      setMoment('🌙 ' + viewer.name + ' — comment HAUNT or PROTECT to pick a side!');
      feed.push({ viewer: viewer, text: '💬 ' + (ev.text || '').slice(0, 42) });
    }
    render();
  });
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    state.totalLikes += batch;
    addCharge(Math.floor(batch / 10)); // depth: likes raise moon-charge
    state.likeProgress += batch;
    while (state.likeProgress >= SETTINGS.likesPerStreetlight) {
      state.likeProgress -= SETTINGS.likesPerStreetlight;
      protectEffect(function () {
        if (boostPct('likes') < SETTINGS.likeSpeedCapPct) {
          addBoost(SETTINGS.likeSpeedPct, SETTINGS.likeSpeedMs, 'likes');
        }
        state.lightUntil = now() + SETTINGS.likeSpeedMs;
      });
      setMoment('💡 Streetlights flare — rider speed up!');
      feed.push({ text: '❤️ likes lit the street!' });
      TikLive.audio.beep(1047, 150);
    }
    render();
  });
  TikLive.on('like', function (ev) {
    rememberViewer(ev.viewer);
    likeMeter.add(ev.count || 1);
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    rememberViewer(ev.viewer);
    depthGift(ev); // depth: gifts raise charge, earn XP, drop moonkeys
    state.giftQueue.push({ viewer: ev.viewer, coins: ev.coins, tier: ev.tier });
    render();
  });
  TikLive.on('follow', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalFollows++;
    var side = state.sides[viewer.name] ||
      autoSide(viewer, SETTINGS.followJoinSide, 'follow');
    score(viewer.name, side, 5);
    state.lastEvent = 'follow:' + side + ':' + viewer.name;
    floatText((side === 'haunt' ? '👻 ' : '💡 ') + viewer.name + ' followed');
    setMoment('➕ ' + viewer.name + ' followed — riding with ' +
      side.toUpperCase() + '!');
    feed.push({ viewer: viewer, text: '➕ followed → ' + side.toUpperCase() });
    awardXP(ev.viewer, 5); addCharge(5); // depth: follows raise moon-charge
    TikLive.audio.chaChing();
    render();
  });
  TikLive.on('share', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalShares++;
    var side = state.sides[viewer.name] ||
      autoSide(viewer, SETTINGS.unjoinedGiftSide, 'share auto-back');
    state.lastEvent = 'share:' + side + ':' + viewer.name;
    sideBurst(viewer, side, 'shared');
    feed.push({ viewer: viewer, text: '🔁 shared — ' + side + ' burst' });
    awardXP(ev.viewer, 3); addCharge(5); // depth: shares raise moon-charge
    TikLive.audio.pop();
    render();
  });
  TikLive.on('join', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalJoins++;
    state.lastEvent = 'join:' + viewer.name;
    floatText('👋 ' + viewer.name);
    setMoment('👋 ' + viewer.name + ' — HAUNT or PROTECT? Comment to pick!');
    feed.push({ viewer: viewer, text: '👋 joined the night' });
    render();
  });

  // ------------------------------------------------------------ streamer
  function horn() {
    if (state.phase !== 'chase' || now() < state.hornReadyAt) return;
    state.hornReadyAt = now() + SETTINGS.hornCooldownMs;
    var scared = 0;
    state.ghosts.forEach(function (g) {
      var d = Math.sqrt((g.x - state.rider.x) * (g.x - state.rider.x) +
        (g.y - state.rider.y) * (g.y - state.rider.y));
      if (!g.repelled && d < 300) { repelGhost(g); scared++; }
    });
    setStatus('📯 HORN! ' + scared + ' ghosts scatter!');
    feed.push({ text: '📯 streamer horn scattered ' + scared + ' ghosts' });
    TikLive.audio.beep(440, 260);
    render();
  }
  function resetNight() {
    state = freshState();
    if (typeof resetDepthAll === 'function') resetDepthAll(); // depth + crew XP (fresh night)
    store.clear();
    $('md-ceremony').classList.add('hidden');
    setBanner('🌙 PICK A SIDE — comment HAUNT or PROTECT!');
    setStatus('🛵 The rider waits under a flickering streetlight. Whose side are you on?');
    feed.push({ text: '↺ night reset by streamer' });
    render();
  }
  $('md-btn-start').addEventListener('click', function () { startChase(true); });
  $('md-btn-horn').addEventListener('click', horn);
  $('md-btn-reset').addEventListener('click', resetNight);
  var muteBtn = $('md-btn-mute');
  function syncMute() { muteBtn.textContent = TikLive.audio.isMuted() ? '🔇 Sound off' : '🔊 Sound on'; }
  muteBtn.addEventListener('click', function () {
    TikLive.audio.setMuted(!TikLive.audio.isMuted()); syncMute();
  });
  syncMute();
  $('md-btn-auto').addEventListener('click', function () {
    SETTINGS.autopilot = !SETTINGS.autopilot;
    this.textContent = '🤖 Autopilot: ' + (SETTINGS.autopilot ? 'ON' : 'OFF');
    setMoment(SETTINGS.autopilot
      ? '🤖 Autopilot dodging for the rider'
      : '🛵 Manual steering — ↑/↓ or W/S');
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    state.keys[e.code] = true;
    if (e.code === 'Space') { horn(); e.preventDefault(); }
    else if (e.key === 's' || e.key === 'S') startChase(true);
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' ||
        e.code === 'KeyW' || e.code === 'KeyS') {
      state.rider.manualUntil = now() + 2500; // streamer pre-empts
      if (e.code.indexOf('Arrow') === 0) e.preventDefault();
    }
  });
  window.addEventListener('keyup', function (e) { state.keys[e.code] = false; });

  // ------------------------------------------------------------ simulation
  function currentSpeed() {
    var pct = boostPct();
    var speed = SETTINGS.baseSpeed * (1 + pct / 100);
    if (typeof depthDelta === 'function') speed *= depthDelta().speedMult; // depth DASH/SNEAK
    if (now() < state.fogUntil) speed *= SETTINGS.fogSpeedFactor;
    return speed;
  }
  function stepChase(dt) {
    var t = now();
    state.speed = currentSpeed();
    state.distance += state.speed * dt;
    state.scroll += state.speed * dt * 9;
    // Delivery wins a same-tick tie with a catch.
    if (state.distance >= SETTINGS.deliveryDistance) {
      state.distance = SETTINGS.deliveryDistance;
      endRound('delivered');
      return;
    }
    if (state.health <= 0) { endRound('caught'); return; }
    if (t >= state.chaseEndsAt) { endRound('survived'); return; }
    // Ambient baseline ghosts (one-sided rooms still chase).
    if (t >= state.nextAmbientAt) {
      state.nextAmbientAt = t + SETTINGS.ambientGhostIntervalMs;
      if (state.ghosts.length + state.ghostQueue.length <
          SETTINGS.ambientGhostFloor) {
        queueGhost('the night', false);
        feed.push({ text: '👻 something drifts out of the fog…' });
      }
    }
    drainGhostQueue();
    if (state.shieldCharges > 0 && t > state.shieldUntil) {
      state.shieldCharges = 0;
      feed.push({ text: '🛡️ light barrier faded' });
    }
    // Steering: streamer keys pre-empt the autopilot fallback.
    var manual = t < state.rider.manualUntil;
    if (manual) {
      if (state.keys.ArrowUp || state.keys.KeyW) state.rider.y -= 340 * dt;
      if (state.keys.ArrowDown || state.keys.KeyS) state.rider.y += 340 * dt;
    } else if (SETTINGS.autopilot) {
      var nearest = null, nd = 1e9;
      state.ghosts.forEach(function (g) {
        if (g.repelled) return;
        var d = Math.abs(g.x - state.rider.x) + Math.abs(g.y - state.rider.y);
        if (d < nd) { nd = d; nearest = g; }
      });
      var targetY = 560;
      if (nearest && nd < 620) {
        targetY = nearest.y < 560 ? 740 : 380;
      }
      var dy = targetY - state.rider.y;
      state.rider.y += Math.max(-260 * dt, Math.min(260 * dt, dy));
    }
    state.rider.y = Math.max(360, Math.min(770, state.rider.y));
    // Ghosts close in; rider speed pushes them back.
    var nearestDist = 1e9;
    state.ghosts.forEach(function (g) {
      if (g.repelled) {
        g.x += g.vx * dt;
        g.y += Math.sin(t / 300 + g.seed) * 40 * dt;
        return;
      }
      var closing = SETTINGS.ghostBaseSpeed +
        (g.big ? SETTINGS.bigGhostSpeedBonus : 0) - state.speed * 1.3;
      g.vx = Math.max(26, closing);
      g.x += g.vx * dt;
      var gy = state.rider.y - g.y;
      var track = (g.big ? 78 : 56) * (typeof depthDelta === 'function' ? depthDelta().ghostTrackMult : 1); // depth DASH/SNEAK
      g.y += Math.max(-track * dt, Math.min(track * dt, gy)) +
        Math.sin(t / 420 + g.seed) * 26 * dt;
      var d = Math.sqrt((g.x - state.rider.x) * (g.x - state.rider.x) +
        (g.y - state.rider.y) * (g.y - state.rider.y));
      nearestDist = Math.min(nearestDist, d);
      var bite = g.big ? 108 : 86;
      if (d < bite) {
        if (state.shieldCharges > 0) {
          state.shieldCharges--;
          repelGhost(g);
          setStatus('🛡️ Barrier flash! ' + (state.shieldBy || 'A protector') +
            '’s light repelled ' + g.by + '’s ghost!');
          feed.push({ text: '🛡️ barrier repelled a ghost (' +
            state.shieldCharges + ' charges left)' });
          TikLive.audio.chaChing();
          addShake(5, 220);
          canvasFloat('🛡️ REPELLED!', state.rider.x - 60, state.rider.y - 200, '#a5f3fc', 42);
        } else {
          state.health -= SETTINGS.scareDamage;
          state.scares++;
          state.lastHitAt = t;
          g.repelled = true;
          g.vx = -190;
          addBoost(15, 2000, 'panic');
          setBanner('😱 SCARED! Nerve ' + Math.max(0, Math.round(state.health)) +
            ' — PROTECT him!', 'danger');
          setStatus('👻 ' + g.by + '’s ghost grabbed the rider — nerve ' +
            Math.max(0, Math.round(state.health)) + '/' + SETTINGS.riderHealth + '!');
          feed.push({ text: '😱 ghost contact — nerve ' +
            Math.max(0, Math.round(state.health)) });
          floatText('😱 SCARED!', 62, 44);
          addShake(13, 420); hitStopUntil = now() + 90; riderFlinchAt = now();
          canvasFloat('-' + SETTINGS.scareDamage + ' NERVE', state.rider.x, state.rider.y - 210, '#fca5a5', 46);
          TikLive.audio.thud();
          TikLive.audio.sad();
          setTimeout(function () {
            if (state.phase === 'chase' && now() >= state.fogUntil) {
              setBanner('👻 THE CHASE IS ON — ' +
                Math.max(0, Math.round(SETTINGS.deliveryDistance - state.distance)) +
                ' m to go! 🛵', 'chase');
            }
          }, 2200);
          if (state.health <= 0 && state.distance < SETTINGS.deliveryDistance) {
            endRound('caught');
          }
        }
      }
    });
    state.ghosts = state.ghosts.filter(function (g) { return g.x > -120; });
    // Heartbeat quickens as ghosts close in.
    if (nearestDist < 340 && t - state.lastBeatAt >
        320 + nearestDist * 1.6) {
      state.lastBeatAt = t;
      TikLive.audio.thud();
    }
  }

  // ------------------------------------------------------------ drawing
  // Presentation only: detailed vector rider/ghosts + layered street.
  // No state is mutated here except the cosmetic particle list.
  var fxParts = [];
  var fxLastT = 0;
  var fxLastEvent = null;
  var fxLastScares = 0;
  var fxExhaustAt = 0;
  function spawnFx(x, y, n, colors, power, grav) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.3 + Math.random() * 0.7) * (power || 160);
      fxParts.push({ x: x, y: y, vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60, life: 0, max: 0.9 + Math.random() * 0.9,
        r: 3 + Math.random() * 6, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 9, grav: grav == null ? 200 : grav,
        c: colors[Math.floor(Math.random() * colors.length)],
        rect: Math.random() < 0.45 });
    }
    if (fxParts.length > 420) fxParts.splice(0, fxParts.length - 420);
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  function ell(x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function wrapX(x, span) {
    return ((x % span) + span) % span;
  }

  function drawNamePill(x, y, name, big) {
    ctx.font = '900 24px system-ui';
    var w = ctx.measureText(name).width + 58;
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = big ? 'rgba(76,29,149,.88)' : 'rgba(30,27,75,.84)';
    rr(x - w / 2, y - 20, w, 40, 20); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = big ? 'rgba(216,180,254,.9)' : 'rgba(165,180,252,.65)';
    ctx.lineWidth = 2.4;
    rr(x - w / 2, y - 20, w, 40, 20); ctx.stroke();
    var ax = x - w / 2 + 22;
    // pass12: shared avatar for every pill (was photo only when big)
    TikLive.drawAvatar(ctx, { name: name }, ax, y, 19);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.2;
    circ(ax, y, 19); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 24px system-ui';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, ax + 22, y + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // ---- ghost: sheet body, reaching arms, expressive face ----
  function drawGhost(g, t) {
    var size = g.big ? 196 : 132;
    // Anticipation: ghosts stretch toward the rider as they close in.
    var gDist = Math.sqrt(Math.pow(state.rider.x - g.x, 2) +
      Math.pow(state.rider.y - g.y, 2));
    var windup = (!g.repelled && gDist < 330)
      ? (1 - gDist / 330) * 0.22 : 0;
    var wob = Math.sin(t / 380 + g.seed) * 12;
    var x = g.x, y = g.y + wob;
    var bw = size * 0.42;              // half width
    var top = y - size * 0.52;
    var hem = y + size * 0.48;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.scale(1 + windup, 1 - windup * 0.55);
    ctx.translate(-g.x, -g.y);
    ctx.globalAlpha = g.repelled ? 0.5 : 0.97;
    // eerie aura
    var aura = ctx.createRadialGradient(x, y, 8, x, y, size * 0.85);
    aura.addColorStop(0, g.big
      ? 'rgba(192,132,252,.42)' : 'rgba(165,180,252,.34)');
    aura.addColorStop(1, 'rgba(129,140,248,0)');
    ctx.fillStyle = aura;
    circ(x, y, size * 0.85); ctx.fill();
    // reaching arms (toward the rider, +x)
    var reach = Math.sin(t / 300 + g.seed) * 8;
    ctx.strokeStyle = g.big ? '#e9d5ff' : '#e0e7ff';
    ctx.lineCap = 'round';
    [[-0.16, 1], [0.14, -1]].forEach(function (arm) {
      ctx.lineWidth = size * 0.13;
      ctx.beginPath();
      ctx.moveTo(x + bw * 0.55, y + size * arm[0]);
      ctx.quadraticCurveTo(x + bw + size * 0.2,
        y + size * arm[0] + arm[1] * 14 + reach,
        x + bw + size * 0.34, y + size * arm[0] + arm[1] * 26 + reach);
      ctx.stroke();
      // claw fingers
      ctx.lineWidth = size * 0.045;
      for (var fg = -1; fg <= 1; fg++) {
        ctx.beginPath();
        ctx.moveTo(x + bw + size * 0.34,
          y + size * arm[0] + arm[1] * 26 + reach);
        ctx.lineTo(x + bw + size * 0.44,
          y + size * arm[0] + arm[1] * 26 + reach + fg * size * 0.07);
        ctx.stroke();
      }
    });
    // trailing arm behind
    ctx.lineWidth = size * 0.12;
    ctx.beginPath();
    ctx.moveTo(x - bw * 0.7, y);
    ctx.quadraticCurveTo(x - bw - size * 0.18, y + 18 - reach,
      x - bw - size * 0.26, y + size * 0.2 - reach);
    ctx.stroke();
    // sheet body with wavy hem
    var body = ctx.createLinearGradient(0, top, 0, hem);
    if (g.big) {
      body.addColorStop(0, '#faf5ff');
      body.addColorStop(0.55, '#d8b4fe');
      body.addColorStop(1, 'rgba(147,51,234,.55)');
    } else {
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.55, '#dbeafe');
      body.addColorStop(1, 'rgba(147,197,253,.5)');
    }
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x - bw, hem);
    ctx.lineTo(x - bw, y - size * 0.1);
    ctx.bezierCurveTo(x - bw, top, x - bw * 0.4, top - size * 0.06,
      x, top - size * 0.06);
    ctx.bezierCurveTo(x + bw * 0.4, top - size * 0.06, x + bw, top,
      x + bw, y - size * 0.1);
    ctx.lineTo(x + bw, hem);
    var waves = 5;
    for (var wv = 0; wv < waves; wv++) {
      var wx0 = x + bw - (wv / waves) * bw * 2;
      var wx1 = x + bw - ((wv + 1) / waves) * bw * 2;
      var dip = Math.sin(t / 260 + g.seed + wv * 1.7) * size * 0.045;
      ctx.quadraticCurveTo((wx0 + wx1) / 2, hem + size * 0.11 + dip,
        wx1, hem + dip * 0.4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = g.big ? 'rgba(126,34,206,.55)' : 'rgba(99,102,241,.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // sheet shading folds
    ctx.strokeStyle = 'rgba(129,140,248,.35)';
    ctx.lineWidth = size * 0.035;
    [-0.45, 0, 0.45].forEach(function (fx) {
      ctx.beginPath();
      ctx.moveTo(x + bw * fx, y + size * 0.05);
      ctx.quadraticCurveTo(x + bw * fx * 1.15, y + size * 0.3,
        x + bw * fx, hem - size * 0.04);
      ctx.stroke();
    });
    // big ghost crown
    if (g.big) {
      ctx.save();
      ctx.translate(x, top - size * 0.1);
      ctx.rotate(Math.sin(t / 500 + g.seed) * 0.08);
      var cg = ctx.createLinearGradient(0, -30, 0, 12);
      cg.addColorStop(0, '#fef08a'); cg.addColorStop(1, '#d97706');
      ctx.fillStyle = cg;
      ctx.strokeStyle = 'rgba(120,53,15,.7)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-30, 10);
      ctx.lineTo(-34, -20); ctx.lineTo(-16, -4);
      ctx.lineTo(0, -30); ctx.lineTo(16, -4);
      ctx.lineTo(34, -20); ctx.lineTo(30, 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a855f7';
      circ(0, 2, 6); ctx.fill();
      ctx.fillStyle = '#ef4444';
      circ(-18, 4, 4.6); ctx.fill();
      circ(18, 4, 4.6); ctx.fill();
      ctx.restore();
    }
    // face
    var eyeY = y - size * 0.2;
    var eyeDx = size * 0.17;
    if (g.repelled) {
      // dizzy spiral eyes
      ctx.strokeStyle = '#312e81';
      ctx.lineWidth = 3.4;
      [-eyeDx, eyeDx].forEach(function (ex) {
        ctx.beginPath();
        for (var sa = 0; sa < Math.PI * 4.4; sa += 0.35) {
          var sr = 1.5 + sa * size * 0.008;
          var px = x + ex + Math.cos(sa) * sr;
          var py = eyeY + Math.sin(sa) * sr;
          if (sa === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      // wobbly mouth
      ctx.beginPath();
      for (var mx = -3; mx <= 3; mx++) {
        var mxx = x + mx * size * 0.05;
        var myy = y + size * 0.06 + Math.sin(mx * 1.8 + t / 140) * 4;
        if (mx === -3) ctx.moveTo(mxx, myy); else ctx.lineTo(mxx, myy);
      }
      ctx.stroke();
    } else {
      // glowing eyes with angry brows
      [-eyeDx, eyeDx].forEach(function (ex, i) {
        var eg = ctx.createRadialGradient(x + ex, eyeY, 1,
          x + ex, eyeY, size * 0.11);
        eg.addColorStop(0, '#fef9c3');
        eg.addColorStop(0.5, g.big ? '#e879f9' : '#818cf8');
        eg.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = eg;
        ell(x + ex, eyeY, size * 0.075, size * 0.105, 0); ctx.fill();
        ctx.fillStyle = '#0f172a';
        circ(x + ex + size * 0.02, eyeY + size * 0.015, size * 0.032);
        ctx.fill();
        ctx.fillStyle = '#fff';
        circ(x + ex + size * 0.035, eyeY - size * 0.02, size * 0.014);
        ctx.fill();
        ctx.strokeStyle = '#312e81';
        ctx.lineWidth = size * 0.035;
        ctx.beginPath();
        ctx.moveTo(x + ex + (i ? size * 0.1 : -size * 0.1),
          eyeY - size * 0.17);
        ctx.lineTo(x + ex + (i ? -size * 0.05 : size * 0.05),
          eyeY - size * 0.1);
        ctx.stroke();
      });
      // mouth: big grin with tongue / small spooky O
      if (g.big) {
        ctx.fillStyle = '#4c1d95';
        ctx.beginPath();
        ctx.arc(x, y + size * 0.02, size * 0.16, 0.1, Math.PI - 0.1);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f472b6';
        ell(x, y + size * 0.13, size * 0.085, size * 0.055, 0); ctx.fill();
        ctx.fillStyle = '#fff';
        [-0.09, 0.02].forEach(function (tx) {
          ctx.beginPath();
          ctx.moveTo(x + size * tx, y + size * 0.035);
          ctx.lineTo(x + size * (tx + 0.045), y + size * 0.1);
          ctx.lineTo(x + size * (tx + 0.09), y + size * 0.035);
          ctx.closePath(); ctx.fill();
        });
      } else {
        var oo = 0.07 + Math.sin(t / 340 + g.seed) * 0.016;
        ctx.fillStyle = '#312e81';
        ell(x, y + size * 0.07, size * oo * 0.8, size * oo, 0); ctx.fill();
        ctx.fillStyle = 'rgba(244,114,182,.8)';
        ell(x, y + size * 0.105, size * oo * 0.45, size * oo * 0.32, 0);
        ctx.fill();
      }
      // cheeks
      ctx.fillStyle = 'rgba(244,114,182,.45)';
      ell(x - size * 0.3, y + size * 0.02, size * 0.075, size * 0.05, -0.2);
      ctx.fill();
      ell(x + size * 0.3, y + size * 0.02, size * 0.075, size * 0.05, 0.2);
      ctx.fill();
    }
    ctx.restore();
    if (g.by !== 'the night') {
      drawNamePill(x, top - (g.big ? 74 : 40), g.by, g.big);
    }
  }

  // ---- rider + scooter ----
  function drawRider(t) {
    var x = state.rider.x + (state.phase === 'results' ? 185 : 0);
    var chase = state.phase === 'chase';
    var bob = Math.sin(t / 150) * (chase ? 4.5 : 1.8);
    var y = state.rider.y + bob + (state.phase === 'results' ? 96 : 0);
    var scared = chase && (state.health <= 40 ||
      state.ghosts.some(function (g) {
        return !g.repelled && Math.abs(g.x - x) < 330 &&
          Math.abs(g.y - state.rider.y) < 240;
      }));
    var happy = state.phase === 'results' && state.outcome !== 'caught';
    var lean = chase ? 0.045 + boostPct() * 0.0016 : 0;
    // ground shadow
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#000';
    ell(x + 6, y - bob + 96, 168, 20, 0); ctx.fill();
    ctx.restore();
    // headlight beam
    var beam = ctx.createLinearGradient(x + 120, y - 26, x + 470, y + 60);
    beam.addColorStop(0, 'rgba(254,240,138,.5)');
    beam.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x + 118, y - 40);
    ctx.lineTo(x + 480, y - 6);
    ctx.lineTo(x + 480, y + 118);
    ctx.lineTo(x + 118, y - 8);
    ctx.closePath(); ctx.fill();
    // speed lines
    if (chase && boostPct() > 6) {
      ctx.strokeStyle = 'rgba(224,242,254,.75)';
      ctx.lineCap = 'round';
      for (var sl = 0; sl < 6; sl++) {
        var sly = y - 130 + sl * 44 + Math.sin(t / 90 + sl * 3) * 7;
        var slx = x - 210 - ((t / 3 + sl * 130) % 190);
        ctx.lineWidth = 5 - (sl % 3);
        ctx.beginPath();
        ctx.moveTo(slx, sly);
        ctx.lineTo(slx + 74 + boostPct() * 2, sly);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(x, y);
    var flinch = (t - riderFlinchAt < 480)
      ? Math.sin((t - riderFlinchAt) / 480 * Math.PI) : 0;
    var wheelie = (t - wheelieAt < 700)
      ? Math.sin((t - wheelieAt) / 700 * Math.PI) : 0;
    ctx.rotate(lean - flinch * 0.09 - wheelie * 0.13);
    ctx.scale(1 + flinch * 0.05, 1 - flinch * 0.07);
    ctx.translate(0, -wheelie * 16);
    // scarf flowing behind
    var scarfWave = Math.sin(t / 170) * 13;
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(-6, -148);
    ctx.bezierCurveTo(-70, -158 + scarfWave, -128, -138 - scarfWave,
      -176, -150 + scarfWave * 1.5);
    ctx.lineTo(-168, -122 + scarfWave);
    ctx.bezierCurveTo(-116, -112 - scarfWave, -62, -126, -4, -126);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(136,19,55,.6)';
    ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 3;
    [-172, -162].forEach(function (fx) {
      ctx.beginPath();
      ctx.moveTo(fx, -146 + scarfWave * 1.4);
      ctx.lineTo(fx - 12, -132 + scarfWave * 1.4);
      ctx.stroke();
    });
    // delivery box (behind rider)
    ctx.save();
    ctx.translate(-118, -96);
    ctx.rotate(-0.03);
    var boxGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 92);
    boxGlow.addColorStop(0, 'rgba(251,191,36,.5)');
    boxGlow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = boxGlow;
    circ(0, 0, 92); ctx.fill();
    var bg2 = ctx.createLinearGradient(0, -52, 0, 52);
    bg2.addColorStop(0, '#f59e0b');
    bg2.addColorStop(1, '#b45309');
    ctx.fillStyle = bg2;
    rr(-54, -54, 108, 108, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,.75)';
    ctx.lineWidth = 3.4; ctx.stroke();
    ctx.fillStyle = '#fff7ed';
    rr(-54, -54, 108, 30, 14); ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.font = '900 21px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('2 AM', 0, -31);
    // parcel icon
    ctx.fillStyle = '#fff7ed';
    rr(-24, -8, 48, 40, 5); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, 6); ctx.lineTo(24, 6);
    ctx.moveTo(0, -8); ctx.lineTo(0, 32);
    ctx.stroke();
    ctx.fillStyle = '#e11d48';
    circ(30, -16, 9); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 15px system-ui';
    ctx.fillText('!', 30, -11);
    ctx.restore();
    // rear rack + taillight
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-96, -38); ctx.lineTo(-58, -30); ctx.stroke();
    ctx.fillStyle = '#ef4444';
    circ(-104, -16, 8); ctx.fill();
    ctx.fillStyle = 'rgba(239,68,68,.35)';
    circ(-104, -16, 17); ctx.fill();
    // wheels
    var spin = state.scroll * 0.09;
    [[-82, 62], [104, 62]].forEach(function (wh) {
      ctx.fillStyle = '#111827';
      circ(wh[0], wh[1], 37); ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      circ(wh[0], wh[1], 21); ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4.4;
      for (var sp = 0; sp < 5; sp++) {
        var sa = spin + sp * Math.PI * 2 / 5;
        ctx.beginPath();
        ctx.moveTo(wh[0], wh[1]);
        ctx.lineTo(wh[0] + Math.cos(sa) * 19, wh[1] + Math.sin(sa) * 19);
        ctx.stroke();
      }
      ctx.fillStyle = '#f59e0b';
      circ(wh[0], wh[1], 7); ctx.fill();
    });
    // scooter body
    var bodyG = ctx.createLinearGradient(0, -70, 0, 70);
    bodyG.addColorStop(0, '#fbbf24');
    bodyG.addColorStop(0.55, '#f59e0b');
    bodyG.addColorStop(1, '#b45309');
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = 'rgba(120,53,15,.7)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();   // rear cowl + floorboard
    ctx.moveTo(-112, 8);
    ctx.bezierCurveTo(-116, -34, -78, -52, -38, -46);
    ctx.bezierCurveTo(-6, -41, 4, -22, 16, 6);
    ctx.bezierCurveTo(34, 30, 62, 40, 92, 44);
    ctx.lineTo(96, 66);
    ctx.bezierCurveTo(40, 74, -30, 72, -72, 62);
    ctx.bezierCurveTo(-100, 55, -110, 34, -112, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();   // front leg shield
    ctx.moveTo(58, 52);
    ctx.bezierCurveTo(52, -6, 66, -58, 96, -84);
    ctx.bezierCurveTo(122, -92, 136, -66, 132, -22);
    ctx.bezierCurveTo(129, 18, 118, 44, 104, 58);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.4)';
    ell(92, -52, 13, 30, 0.22); ctx.fill();
    ell(-66, -30, 30, 9, -0.15); ctx.fill();
    // seat
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.moveTo(-84, -48);
    ctx.bezierCurveTo(-80, -66, -30, -70, 2, -62);
    ctx.bezierCurveTo(18, -58, 16, -44, -2, -42);
    ctx.lineTo(-66, -40);
    ctx.bezierCurveTo(-80, -40, -86, -42, -84, -48);
    ctx.closePath(); ctx.fill();
    // handlebar + mirror + headlight
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(104, -82);
    ctx.quadraticCurveTo(112, -112, 96, -124);
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(96, -124);
    ctx.lineTo(72, -118);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(100, -120);
    ctx.quadraticCurveTo(124, -142, 138, -146);
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ell(146, -150, 15, 10, 0.5); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.4; ctx.stroke();
    var lampG = ctx.createRadialGradient(124, -34, 3, 124, -34, 26);
    lampG.addColorStop(0, '#fffbeb');
    lampG.addColorStop(0.6, '#fde047');
    lampG.addColorStop(1, '#d97706');
    ctx.fillStyle = lampG;
    circ(124, -34, 17); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3.4; ctx.stroke();
    // exhaust pipe
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-52, 66);
    ctx.quadraticCurveTo(-96, 72, -118, 62);
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ell(-120, 61, 8, 6, 0.4); ctx.fill();

    // ---- rider body ----
    // far leg
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 21;
    ctx.beginPath();
    ctx.moveTo(-22, -52);
    ctx.quadraticCurveTo(28, -34, 44, 8);
    ctx.stroke();
    // near leg: jeans + sneaker
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 23;
    ctx.beginPath();
    ctx.moveTo(-16, -56);
    ctx.quadraticCurveTo(38, -40, 52, 12);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.save();
    ctx.translate(58, 20);
    ctx.rotate(0.12);
    rr(-8, -9, 44, 18, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(30,41,59,.55)'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-8, 3, 44, 6);
    ctx.restore();
    // jacket torso leaning forward
    var jackG = ctx.createLinearGradient(-40, -160, 40, -40);
    jackG.addColorStop(0, '#2dd4bf');
    jackG.addColorStop(1, '#0f766e');
    ctx.fillStyle = jackG;
    ctx.strokeStyle = 'rgba(19,78,74,.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-38, -52);
    ctx.bezierCurveTo(-48, -104, -34, -146, -2, -158);
    ctx.bezierCurveTo(30, -166, 52, -140, 48, -104);
    ctx.bezierCurveTo(45, -76, 30, -56, 4, -50);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // reflective stripe + zipper
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-42, -92);
    ctx.quadraticCurveTo(0, -80, 47, -98);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(19,78,74,.8)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(16, -156);
    ctx.quadraticCurveTo(26, -104, 14, -54);
    ctx.stroke();
    // arm to handlebar (sleeve + glove)
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(30, -138);
    ctx.quadraticCurveTo(66, -128, 84, -118);
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(58, -130);
    ctx.quadraticCurveTo(70, -126, 80, -120);
    ctx.stroke();
    ctx.fillStyle = '#7c2d12';
    circ(88, -117, 11); ctx.fill();
    // head: face, hair, helmet
    var hx = 18, hy = -188;
    ctx.fillStyle = '#f2c29b';
    circ(hx, hy, 34); ctx.fill();
    ctx.strokeStyle = 'rgba(124,45,18,.45)';
    ctx.lineWidth = 2.6; ctx.stroke();
    // ear
    ctx.fillStyle = '#eab086';
    circ(hx - 30, hy + 4, 8); ctx.fill();
    // hair tuft under helmet
    ctx.fillStyle = '#3b2314';
    ctx.beginPath();
    ctx.arc(hx - 6, hy - 14, 30, Math.PI * 0.95, Math.PI * 1.62);
    ctx.quadraticCurveTo(hx - 34, hy + 12, hx - 30, hy + 22);
    ctx.quadraticCurveTo(hx - 20, hy - 2, hx - 14, hy - 16);
    ctx.closePath(); ctx.fill();
    // eyes
    if (happy) {
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 3.6;
      [8, 26].forEach(function (ex) {
        ctx.beginPath();
        ctx.arc(hx + ex, hy - 2, 6.5, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      });
    } else {
      [8, 26].forEach(function (ex) {
        ctx.fillStyle = '#fff';
        ell(hx + ex, hy - 4, scared ? 7.5 : 6, scared ? 9 : 7, 0);
        ctx.fill();
        ctx.fillStyle = '#431407';
        circ(hx + ex + (scared ? -2.5 : 2), hy - 4, scared ? 3 : 3.6);
        ctx.fill();
        ctx.fillStyle = '#fff';
        circ(hx + ex + (scared ? -1.4 : 3.2), hy - 5.6, 1.4); ctx.fill();
      });
      // brows: raised when scared, determined otherwise
      ctx.strokeStyle = '#3b2314';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      if (scared) {
        ctx.moveTo(hx + 1, hy - 20); ctx.lineTo(hx + 14, hy - 16);
        ctx.moveTo(hx + 20, hy - 16); ctx.lineTo(hx + 33, hy - 20);
      } else {
        ctx.moveTo(hx + 1, hy - 16); ctx.lineTo(hx + 14, hy - 13);
        ctx.moveTo(hx + 20, hy - 13); ctx.lineTo(hx + 33, hy - 16);
      }
      ctx.stroke();
    }
    // nose + cheeks
    ctx.strokeStyle = 'rgba(160,90,50,.8)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(hx + 30, hy + 2);
    ctx.quadraticCurveTo(hx + 35, hy + 8, hx + 29, hy + 11);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,114,182,.5)';
    ell(hx + 2, hy + 12, 7.5, 4.8, -0.2); ctx.fill();
    // mouth
    if (scared) {
      ctx.fillStyle = '#7f1d1d';
      ell(hx + 20, hy + 20, 7, 9.5, 0); ctx.fill();
      ctx.fillStyle = '#f472b6';
      ell(hx + 20, hy + 25, 4.4, 3.4, 0); ctx.fill();
    } else if (happy) {
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(hx + 18, hy + 13, 11, 0.1, Math.PI - 0.35);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(hx + 8, hy + 13, 19, 5);
    } else {
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(hx + 16, hy + 12, 9, 0.25, 1.65);
      ctx.stroke();
    }
    // sweat drops when scared
    if (scared) {
      ctx.fillStyle = 'rgba(125,211,252,.95)';
      [[-38, -16], [-46, 4]].forEach(function (sd, i) {
        var dropY = hy + sd[1] + ((t / 14 + i * 26) % 34);
        ctx.beginPath();
        ctx.moveTo(hx + sd[0], dropY - 9);
        ctx.quadraticCurveTo(hx + sd[0] + 6, dropY + 2, hx + sd[0], dropY + 6);
        ctx.quadraticCurveTo(hx + sd[0] - 6, dropY + 2, hx + sd[0], dropY - 9);
        ctx.fill();
      });
    }
    // helmet dome + stripe + strap
    var helmG = ctx.createLinearGradient(hx - 38, hy - 46, hx + 38, hy);
    helmG.addColorStop(0, '#fda4af');
    helmG.addColorStop(0.5, '#e11d48');
    helmG.addColorStop(1, '#881337');
    ctx.fillStyle = helmG;
    ctx.strokeStyle = 'rgba(80,7,36,.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 40, Math.PI * 0.98, Math.PI * 2.04);
    ctx.quadraticCurveTo(hx + 30, hy - 14, hx + 12, hy - 16);
    ctx.lineTo(hx - 26, hy - 16);
    ctx.quadraticCurveTo(hx - 38, hy - 12, hx - 40, hy - 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff7ed';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(hx, hy - 4, 34, Math.PI * 1.28, Math.PI * 1.72);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ell(hx - 18, hy - 32, 14, 6, -0.6); ctx.fill();
    ctx.strokeStyle = '#881337';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hx - 34, hy - 8);
    ctx.quadraticCurveTo(hx - 30, hy + 22, hx - 6, hy + 30);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    circ(hx - 20, hy + 22, 5); ctx.fill();
    ctx.restore();

    // shield bubble
    if (state.shieldCharges > 0) {
      var pulse = 1 + Math.sin(t / 260) * 0.025;
      var sg = ctx.createRadialGradient(x, y - 70, 60, x, y - 70, 205);
      sg.addColorStop(0, 'rgba(103,232,249,0)');
      sg.addColorStop(0.82, 'rgba(103,232,249,.14)');
      sg.addColorStop(1, 'rgba(103,232,249,.34)');
      ctx.fillStyle = sg;
      circ(x, y - 70, 205 * pulse); ctx.fill();
      ctx.strokeStyle = 'rgba(165,243,252,.95)';
      ctx.lineWidth = 5;
      ctx.setLineDash([26, 18]);
      ctx.lineDashOffset = -t / 22;
      circ(x, y - 70, 198 * pulse); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(103,232,249,.5)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 26]);
      ctx.lineDashOffset = t / 16;
      circ(x, y - 70, 182 * pulse); ctx.stroke();
      ctx.setLineDash([]);
      // shield badge with charges
      ctx.save();
      ctx.translate(x + 168, y - 238);
      ctx.fillStyle = '#0891b2';
      ctx.strokeStyle = '#a5f3fc';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.quadraticCurveTo(26, -20, 26, -6);
      ctx.quadraticCurveTo(26, 22, 0, 34);
      ctx.quadraticCurveTo(-26, 22, -26, -6);
      ctx.quadraticCurveTo(-26, -20, 0, -30);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 30px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(state.shieldCharges), 0, 2);
      ctx.restore();
      ctx.textBaseline = 'alphabetic';
    }
  }

  // ---- scenery pieces ----
  function drawMoon(t) {
    var x = 872, y = 138;
    var glow = ctx.createRadialGradient(x, y, 20, x, y, 190);
    glow.addColorStop(0, 'rgba(254,249,195,.5)');
    glow.addColorStop(1, 'rgba(254,249,195,0)');
    ctx.fillStyle = glow;
    circ(x, y, 190); ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32 + Math.sin(t / 4000) * 0.03);
    var mg = ctx.createRadialGradient(-16, -20, 10, 0, 0, 66);
    mg.addColorStop(0, '#fffbeb');
    mg.addColorStop(1, '#facc15');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, 62, Math.PI * 0.42, Math.PI * 1.58);
    ctx.bezierCurveTo(6, -34, 6, 34, Math.cos(Math.PI * 0.42) * 62,
      Math.sin(Math.PI * 0.42) * 62);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(180,120,20,.5)';
    ctx.lineWidth = 3; ctx.stroke();
    // sleepy face on the crescent
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-30, -12, 9, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-22, 16, 8, Math.PI * 0.15, Math.PI * 0.75);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,114,182,.55)';
    ell(-38, 6, 8, 5, -0.3); ctx.fill();
    ctx.fillStyle = 'rgba(202,138,4,.4)';
    circ(-44, -30, 7); ctx.fill();
    circ(-18, 34, 5.5); ctx.fill();
    ctx.restore();
  }
  function drawBat(x, y, s, t, seed) {
    var flap = Math.sin(t / 130 + seed) * 0.65;
    ctx.save();
    ctx.translate(x, y + Math.sin(t / 700 + seed) * 10);
    ctx.scale(s, s);
    ctx.fillStyle = '#1e1b4b';
    [-1, 1].forEach(function (side) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-flap * 0.55);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(20, -15, 40, -7);
      ctx.quadraticCurveTo(31, 2, 24, -2);
      ctx.quadraticCurveTo(18, 6, 11, 1);
      ctx.quadraticCurveTo(6, 7, 0, 4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    });
    ell(0, 1, 8.5, 10, 0); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -7); ctx.lineTo(-9, -17); ctx.lineTo(-2, -10);
    ctx.moveTo(7, -7); ctx.lineTo(9, -17); ctx.lineTo(2, -10);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    circ(-3.4, -2, 1.9); ctx.fill();
    circ(3.4, -2, 1.9); ctx.fill();
    ctx.restore();
  }
  function drawHouse(x, baseY, s, hue, t, seed, lit) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(s, s);
    // body
    ctx.fillStyle = hue;
    rr(-86, -150, 172, 150, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(2,6,23,.6)';
    ctx.lineWidth = 3.4; ctx.stroke();
    // siding lines
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 3;
    for (var sy = -128; sy < -14; sy += 24) {
      ctx.beginPath(); ctx.moveTo(-86, sy); ctx.lineTo(86, sy); ctx.stroke();
    }
    // roof + chimney + smoke
    ctx.fillStyle = '#2a1e4a';
    ctx.beginPath();
    ctx.moveTo(-104, -146);
    ctx.lineTo(0, -224);
    ctx.lineTo(104, -146);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(165,180,252,.35)';
    ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#312e4a';
    ctx.fillRect(44, -216, 26, 52);
    for (var puff = 0; puff < 3; puff++) {
      var pt = ((t / 2400 + seed + puff / 3) % 1);
      ctx.fillStyle = 'rgba(203,213,225,' + (0.34 * (1 - pt)) + ')';
      circ(57 + pt * 34, -226 - pt * 62, 8 + pt * 15); ctx.fill();
    }
    // attic round window
    ctx.fillStyle = lit ? '#fde68a' : '#1e293b';
    circ(0, -178, 17); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-17, -178); ctx.lineTo(17, -178);
    ctx.moveTo(0, -195); ctx.lineTo(0, -161);
    ctx.stroke();
    // windows with curtains / spooky silhouette
    [[-52, -118], [34, -118], [-52, -58]].forEach(function (win, i) {
      var on = lit && (i + Math.floor(seed * 10)) % 3 !== 2;
      ctx.fillStyle = on ? '#fde68a' : '#16213c';
      rr(win[0], win[1], 40, 50, 5); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4; ctx.stroke();
      if (on) {
        ctx.fillStyle = 'rgba(217,119,6,.75)';
        ctx.beginPath();
        ctx.moveTo(win[0], win[1]);
        ctx.lineTo(win[0] + 15, win[1]);
        ctx.quadraticCurveTo(win[0] + 6, win[1] + 26, win[0], win[1] + 50);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(win[0] + 40, win[1]);
        ctx.lineTo(win[0] + 25, win[1]);
        ctx.quadraticCurveTo(win[0] + 34, win[1] + 26, win[0] + 40,
          win[1] + 50);
        ctx.closePath(); ctx.fill();
        if (i === 0 && Math.sin(t / 2600 + seed * 9) > 0.55) {
          // a watcher in the window
          ctx.fillStyle = 'rgba(30,27,75,.85)';
          circ(win[0] + 20, win[1] + 24, 10); ctx.fill();
          ell(win[0] + 20, win[1] + 46, 13, 10, 0); ctx.fill();
          ctx.fillStyle = '#facc15';
          circ(win[0] + 16, win[1] + 22, 2.2); ctx.fill();
          circ(win[0] + 24, win[1] + 22, 2.2); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(15,23,42,.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(win[0] + 20, win[1]); ctx.lineTo(win[0] + 20, win[1] + 50);
      ctx.moveTo(win[0], win[1] + 25); ctx.lineTo(win[0] + 40, win[1] + 25);
      ctx.stroke();
    });
    // door + porch light
    ctx.fillStyle = '#3b2a1a';
    rr(28, -72, 46, 72, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#facc15';
    circ(64, -36, 4.6); ctx.fill();
    ctx.fillStyle = lit ? 'rgba(253,224,71,.9)' : 'rgba(100,116,139,.8)';
    circ(88, -84, 6); ctx.fill();
    if (lit) {
      var pg = ctx.createRadialGradient(88, -84, 3, 88, -84, 54);
      pg.addColorStop(0, 'rgba(253,224,71,.5)');
      pg.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = pg;
      circ(88, -84, 54); ctx.fill();
    }
    ctx.restore();
  }
  function drawTree(x, baseY, s, t, seed) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(s, s);
    ctx.strokeStyle = '#17102b';
    ctx.lineCap = 'round';
    function limb(x0, y0, ang, len, wid, depth) {
      if (depth === 0 || len < 9) return;
      var sway = Math.sin(t / 1900 + seed + depth * 1.6) * 0.018;
      var ex = x0 + Math.cos(ang + sway) * len;
      var ey = y0 + Math.sin(ang + sway) * len;
      ctx.lineWidth = wid;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + Math.cos(ang) * len * 0.5,
        y0 + Math.sin(ang) * len * 0.5, ex, ey);
      ctx.stroke();
      limb(ex, ey, ang - 0.46, len * 0.74, wid * 0.68, depth - 1);
      limb(ex, ey, ang + 0.4, len * 0.7, wid * 0.66, depth - 1);
    }
    limb(0, 0, -Math.PI / 2 + 0.08, 96, 17, 4);
    ctx.restore();
  }
  function drawStreetlight(x, baseY, t, lit, seed) {
    var flicker = lit ? 1
      : 0.62 + (Math.sin(t / 85 + seed * 13) > 0.74 ? -0.4 : 0.3);
    flicker = Math.max(0.16, flicker);
    // light cone
    var cone = ctx.createLinearGradient(0, baseY - 308, 0, baseY + 30);
    cone.addColorStop(0, 'rgba(253,224,71,' + 0.34 * flicker + ')');
    cone.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(x + 34, baseY - 300);
    ctx.lineTo(x - 96, baseY + 34);
    ctx.lineTo(x + 176, baseY + 34);
    ctx.closePath(); ctx.fill();
    var glow = ctx.createRadialGradient(x + 40, baseY - 302, 5,
      x + 40, baseY - 302, 150);
    glow.addColorStop(0, 'rgba(254,240,138,' + 0.75 * flicker + ')');
    glow.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = glow;
    circ(x + 40, baseY - 302, 150); ctx.fill();
    // pole + arm + lamp housing
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - 296);
    ctx.quadraticCurveTo(x, baseY - 322, x + 38, baseY - 318);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    rr(x - 13, baseY - 4, 26, 12, 4); ctx.fill();
    ctx.fillStyle = '#334155';
    rr(x + 16, baseY - 330, 52, 22, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(165,180,252,.5)';
    ctx.lineWidth = 2.6; ctx.stroke();
    var bulb = ctx.createRadialGradient(x + 42, baseY - 304, 2,
      x + 42, baseY - 304, 17);
    bulb.addColorStop(0, '#fffbeb');
    bulb.addColorStop(1, 'rgba(250,204,21,' + flicker + ')');
    ctx.fillStyle = bulb;
    ell(x + 42, baseY - 304, 17, 11, 0); ctx.fill();
    // moths around the lamp
    if (flicker > 0.5) {
      ctx.fillStyle = 'rgba(254,249,195,.9)';
      for (var m = 0; m < 3; m++) {
        var ma = t / (210 + m * 60) + seed + m * 2.1;
        ell(x + 42 + Math.cos(ma) * (26 + m * 7),
          baseY - 304 + Math.sin(ma * 1.4) * 15, 4.4, 2.8, ma);
        ctx.fill();
      }
    }
  }
  function drawDeliveryHouse(prog, t) {
    // Grows in from the right as the rider nears the door.
    var s = 0.55 + (prog - 0.55) * 1.5;
    var x = 990 - (prog - 0.55) * 230;
    drawHouse(x, 648, s, '#3d2b52', t, 5.5, true);
    // welcome mat + parcel + mailbox
    ctx.save();
    ctx.translate(x, 648);
    ctx.scale(s, s);
    ctx.fillStyle = '#7f1d1d';
    rr(16, -4, 72, 13, 4); ctx.fill();
    ctx.fillStyle = '#d6a55c';
    rr(-64, -34, 42, 34, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(120,53,15,.7)';
    ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-64, -20); ctx.lineTo(-22, -20);
    ctx.moveTo(-43, -34); ctx.lineTo(-43, 0);
    ctx.stroke();
    // mailbox with flag up
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-118, 0); ctx.lineTo(-118, -52); ctx.stroke();
    ctx.fillStyle = '#2563eb';
    rr(-142, -84, 50, 34, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(2,6,23,.6)';
    ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-96, -104, 6, 30);
    ctx.beginPath();
    ctx.moveTo(-90, -104); ctx.lineTo(-72, -97); ctx.lineTo(-90, -90);
    ctx.closePath(); ctx.fill();
    // house number balloon
    var bobY = Math.sin(t / 640) * 6;
    ctx.strokeStyle = 'rgba(226,232,240,.7)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(66, -96);
    ctx.quadraticCurveTo(84, -150 + bobY, 78, -196 + bobY);
    ctx.stroke();
    var balG = ctx.createRadialGradient(64, -232 + bobY, 6, 78, -222 + bobY, 42);
    balG.addColorStop(0, '#fda4af');
    balG.addColorStop(1, '#e11d48');
    ctx.fillStyle = balG;
    ell(78, -222 + bobY, 34, 40, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 30px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('2AM', 78, -212 + bobY);
    ctx.restore();
  }
  function drawOrb(name, x, y, t, i) {
    var glow = ctx.createRadialGradient(x, y, 3, x, y, 52);
    glow.addColorStop(0, 'rgba(254,240,138,.8)');
    glow.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = glow;
    circ(x, y, 52); ctx.fill();
    // paper lantern body
    var lg = ctx.createRadialGradient(x - 7, y - 9, 4, x, y, 27);
    lg.addColorStop(0, '#fffbeb');
    lg.addColorStop(0.6, '#fde68a');
    lg.addColorStop(1, '#f59e0b');
    ctx.fillStyle = lg;
    ell(x, y, 23, 27, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(180,83,9,.65)';
    ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(217,119,6,.5)';
    ctx.lineWidth = 2;
    [-13, 0, 13].forEach(function (ox) {
      ctx.beginPath();
      ctx.ellipse(x, y, Math.abs(ox) + 4, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = '#b45309';
    rr(x - 10, y - 33, 20, 8, 3); ctx.fill();
    rr(x - 10, y + 25, 20, 8, 3); ctx.fill();
    // tassel
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x, y + 33);
    ctx.quadraticCurveTo(x + Math.sin(t / 300 + i) * 7, y + 48, x, y + 58);
    ctx.stroke();
    // happy face
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    [-8, 8].forEach(function (ex) {
      ctx.beginPath();
      ctx.arc(x + ex, y - 3, 4.6, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(x, y + 3, 7, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,114,182,.6)';
    ell(x - 14, y + 6, 5, 3.4, -0.2); ctx.fill();
    ell(x + 14, y + 6, 5, 3.4, 0.2); ctx.fill();
    // name
    ctx.font = '900 21px system-ui';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,.85)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(name, x, y + 84);
    ctx.shadowBlur = 0;
  }

  function draw() {
    var w = canvas.width, h = canvas.height, t = now();
    var dt = Math.min(0.1, (t - fxLastT) / 1000 || 0.016);
    fxLastT = t;
    // cosmetic bursts keyed off the existing event stream
    if (state.lastEvent !== fxLastEvent) {
      fxLastEvent = state.lastEvent;
      var ev = fxLastEvent || '';
      if (ev.indexOf('gift:protect:large') === 0) {
        spawnFx(state.rider.x, state.rider.y - 90, 46,
          ['#fef9c3', '#fde047', '#fff'], 380, 60);
      } else if (ev.indexOf('gift:') === 0) {
        spawnFx(state.rider.x, state.rider.y - 120, 20,
          ['#a5f3fc', '#fef9c3', '#fff'], 220, 90);
      } else if (ev.indexOf('keyword:protect') === 0) {
        spawnFx(state.rider.x, state.rider.y - 150, 10,
          ['#a5f3fc', '#fff'], 150, -40);
      } else if (ev.indexOf('round:') === 0 &&
          ev.indexOf('haunt') < 0) {
        spawnFx(state.rider.x, state.rider.y - 160, 60,
          ['#fde047', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fff'], 420, 260);
      }
    }
    if (state.scares !== fxLastScares) {
      fxLastScares = state.scares;
      spawnFx(state.rider.x, state.rider.y - 170, 22,
        ['#fca5a5', '#fff', '#fde047'], 300, 160);
    }
    if (state.phase === 'results' && state.outcome !== 'caught' &&
        Math.random() < 0.5) {
      spawnFx(Math.random() * w, 80, 3,
        ['#fde047', '#f9a8d4', '#7dd3fc', '#fff'], 60, 240);
    }
    if (state.phase === 'chase' && t > fxExhaustAt) {
      fxExhaustAt = t + 90;
      fxParts.push({ x: state.rider.x - 128, y: state.rider.y + 58,
        vx: -90 - Math.random() * 60, vy: -16 - Math.random() * 22,
        life: 0, max: 0.8 + Math.random() * 0.5, r: 7 + Math.random() * 8,
        rot: 0, vr: 0, grav: -60, c: 'rgba(203,213,225,.55)', rect: false,
        puff: true });
    }

    ctx.save();
    if (t < shakeUntil) {
      var shP = Math.min(1, (shakeUntil - t) / 450);
      ctx.translate((Math.random() - 0.5) * 2 * shakeAmp * shP,
        (Math.random() - 0.5) * 2 * shakeAmp * 0.6 * shP);
    } else shakeAmp = 0;
    // Sky
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#030712');
    sky.addColorStop(0.42, '#171233');
    sky.addColorStop(0.72, '#241a4d');
    sky.addColorStop(1, '#111827');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // stars, twinkling
    for (var s = 0; s < 70; s++) {
      var sx = (s * 149 + 40) % w;
      var sy = 36 + (s * 83) % 330;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + s * 1.7));
      ctx.globalAlpha = tw * (sy < 200 ? 0.95 : 0.55);
      ctx.fillStyle = s % 5 ? '#e0e7ff' : '#fde68a';
      var sr = 1.6 + (s % 3);
      if (s % 7 === 0) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.beginPath();
        ctx.moveTo(0, -sr * 3.2); ctx.lineTo(sr * 0.9, -sr * 0.9);
        ctx.lineTo(sr * 3.2, 0); ctx.lineTo(sr * 0.9, sr * 0.9);
        ctx.lineTo(0, sr * 3.2); ctx.lineTo(-sr * 0.9, sr * 0.9);
        ctx.lineTo(-sr * 3.2, 0); ctx.lineTo(-sr * 0.9, -sr * 0.9);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else {
        circ(sx, sy, sr); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    drawMoon(t);
    // drifting clouds
    ctx.fillStyle = 'rgba(30,27,75,.82)';
    for (var cl = 0; cl < 5; cl++) {
      var clx = wrapX(cl * 330 - t / 90, w + 460) - 230;
      var cly = 86 + (cl % 3) * 74;
      ell(clx, cly, 118, 30, 0); ctx.fill();
      ell(clx - 66, cly + 12, 76, 24, 0); ctx.fill();
      ell(clx + 72, cly + 10, 84, 26, 0); ctx.fill();
      ell(clx + 6, cly - 20, 72, 26, 0); ctx.fill();
    }
    drawBat(wrapX(300 - t / 22, w + 300) - 150, 190, 1, t, 1.2);
    drawBat(wrapX(820 - t / 30, w + 300) - 150, 268, 0.72, t, 4.4);
    drawBat(wrapX(560 - t / 17, w + 300) - 150, 128, 0.55, t, 8.1);

    // Far skyline silhouette (depth layer 1)
    ctx.fillStyle = '#0d0a26';
    for (var b = 0; b < 8; b++) {
      var bw2 = 168;
      var bx = wrapX(b * 196 - state.scroll * 0.16, w + 392) - 196;
      var bh = 250 + (b % 4) * 74;
      ctx.fillRect(bx, 648 - bh, bw2, bh);
      if (b % 3 === 0) {   // water tower
        ctx.fillRect(bx + 58, 648 - bh - 44, 52, 40);
        ctx.beginPath();
        ctx.moveTo(bx + 52, 648 - bh - 44);
        ctx.lineTo(bx + 84, 648 - bh - 72);
        ctx.lineTo(bx + 116, 648 - bh - 44);
        ctx.closePath(); ctx.fill();
      }
      if (b % 4 === 1) {   // antenna + blinking beacon
        ctx.fillRect(bx + 80, 648 - bh - 58, 5, 58);
        if (Math.sin(t / 620 + b) > 0.2) {
          ctx.fillStyle = '#ef4444';
          circ(bx + 82, 648 - bh - 62, 5); ctx.fill();
          ctx.fillStyle = 'rgba(239,68,68,.3)';
          circ(bx + 82, 648 - bh - 62, 13); ctx.fill();
          ctx.fillStyle = '#0d0a26';
        }
      }
      ctx.fillStyle = 'rgba(253,224,71,.5)';
      for (var wy = 0; wy < 6; wy++) {
        for (var wx = 0; wx < 4; wx++) {
          if ((b * 11 + wy * 5 + wx * 3) % 4 !== 0) {
            ctx.globalAlpha = 0.25 + ((b + wy + wx) % 3) * 0.22;
            ctx.fillRect(bx + 20 + wx * 38, 648 - bh + 26 + wy * 46, 17, 23);
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0d0a26';
    }
    // Mid houses + trees (depth layer 2)
    var houseHues = ['#3d2f63', '#46356b', '#382c5e', '#413a70'];
    for (var hs = 0; hs < 5; hs++) {
      var hx = wrapX(hs * 330 - state.scroll * 0.55, w + 660) - 330;
      drawHouse(hx, 652, 0.92, houseHues[hs % 4], t, hs * 1.37 + 0.4, true);
      drawTree(hx + 168, 652, 0.95, t, hs * 2.3);
    }
    // picket fence strip
    ctx.fillStyle = '#1c1740';
    for (var pk = 0; pk < 30; pk++) {
      var pkx = wrapX(pk * 44 - state.scroll * 0.85, w + 88) - 44;
      ctx.beginPath();
      ctx.moveTo(pkx, 656);
      ctx.lineTo(pkx + 8, 630);
      ctx.lineTo(pkx + 16, 656);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(pkx, 640, 16, 16);
    }
    ctx.fillRect(0, 642, w, 6);

    // Sidewalk + curb + road
    ctx.fillStyle = '#2a2f45';
    ctx.fillRect(0, 652, w, 34);
    ctx.strokeStyle = 'rgba(148,163,184,.35)';
    ctx.lineWidth = 3;
    for (var seam = 0; seam < 9; seam++) {
      var seamX = wrapX(seam * 150 - state.scroll * 1.6, w + 150) - 75;
      ctx.beginPath();
      ctx.moveTo(seamX, 654); ctx.lineTo(seamX - 12, 684); ctx.stroke();
    }
    var road = ctx.createLinearGradient(0, 686, 0, h);
    road.addColorStop(0, '#232838');
    road.addColorStop(1, '#12151f');
    ctx.fillStyle = road;
    ctx.fillRect(0, 686, w, h - 686);
    ctx.fillStyle = 'rgba(148,163,184,.4)';
    ctx.fillRect(0, 686, w, 7);
    // lane dashes
    ctx.strokeStyle = 'rgba(253,224,71,.75)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.setLineDash([58, 48]);
    ctx.lineDashOffset = -state.scroll * 2.4;
    [786, 900].forEach(function (ly) {
      ctx.beginPath();
      ctx.moveTo(-20, ly);
      ctx.lineTo(w + 20, ly);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    // puddles with shimmering reflections
    for (var pd = 0; pd < 5; pd++) {
      var pdx = wrapX(pd * 290 - state.scroll * 2.1, w + 420) - 210;
      var pdy = 726 + (pd % 3) * 66;
      ctx.fillStyle = 'rgba(56,89,150,.5)';
      ell(pdx, pdy, 86, 15, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(165,180,252,.55)';
      ctx.lineWidth = 2.6;
      for (var sh = 0; sh < 3; sh++) {
        var shy = pdy - 6 + sh * 6;
        var shx = pdx - 44 + Math.sin(t / 380 + pd * 3 + sh * 2) * 16;
        ctx.beginPath();
        ctx.moveTo(shx, shy);
        ctx.lineTo(shx + 34 + sh * 12, shy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(253,224,71,.5)';
      ell(pdx + 26, pdy, 20, 4.5, 0); ctx.fill();
    }
    // manhole
    var mhX = wrapX(700 - state.scroll * 2.1, w + 500) - 250;
    ctx.fillStyle = '#1a1e2c';
    ell(mhX, 846, 52, 14, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,.5)';
    ctx.lineWidth = 3;
    ell(mhX, 846, 40, 10, 0); ctx.stroke();

    // Foreground dressing rushing past: crosswalk, hydrant, bin, leaves
    var cwX = wrapX(240 - state.scroll * 2.1, w + 900) - 450;
    ctx.fillStyle = 'rgba(226,232,240,.34)';
    for (var cw = 0; cw < 5; cw++) {
      ctx.save();
      ctx.translate(cwX + cw * 64, 700);
      ctx.transform(1, 0, -0.24, 1, 0, 0);
      ctx.fillRect(0, 0, 38, 216);
      ctx.restore();
    }
    var hyX = wrapX(560 - state.scroll * 2.35, w + 700) - 350;
    ctx.save();
    ctx.translate(hyX, 742);
    ctx.fillStyle = '#b91c1c';
    rr(-17, -52, 34, 52, 9); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -52, 17, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#facc15';
    circ(0, -74, 7); ctx.fill();
    circ(-21, -34, 8); ctx.fill();
    circ(21, -34, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ell(-7, -40, 5, 16, 0.15); ctx.fill();
    ctx.restore();
    var binX = wrapX(60 - state.scroll * 2.35, w + 800) - 400;
    ctx.save();
    ctx.translate(binX, 748);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-30, -64); ctx.lineTo(30, -64);
    ctx.lineTo(24, 0); ctx.lineTo(-24, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,.55)';
    ctx.lineWidth = 3;
    [-16, 0, 16].forEach(function (lx) {
      ctx.beginPath(); ctx.moveTo(lx, -60); ctx.lineTo(lx * 0.8, -4); ctx.stroke();
    });
    ctx.fillStyle = '#475569';
    ell(0, -66, 34, 9, 0); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    circ(-12, -72, 9); ctx.fill();
    circ(8, -74, 11); ctx.fill();
    ctx.restore();
    for (var lf = 0; lf < 12; lf++) {
      var lfx = wrapX(lf * 173 - state.scroll * 2.5 + Math.sin(t / 800 + lf) * 22, w + 120) - 60;
      var lfy = 716 + (lf * 53) % 196 + Math.sin(t / 600 + lf * 2) * 5;
      ctx.save();
      ctx.translate(lfx, lfy);
      ctx.rotate(t / 900 + lf * 1.9);
      ctx.fillStyle = ['#b45309', '#92400e', '#a16207'][lf % 3];
      ell(0, 0, 11, 5.5, 0); ctx.fill();
      ctx.restore();
    }
    // Streetlights (foreground layer)
    var lit = t < state.lightUntil;
    for (var l = 0; l < 4; l++) {
      var lx = wrapX(l * 390 - state.scroll * 1.55, w + 520) - 260;
      drawStreetlight(lx, 692, t, lit, l * 1.71);
    }

    // Delivery house grows as he nears the door.
    var prog = state.distance / SETTINGS.deliveryDistance;
    if (prog > 0.55) drawDeliveryHouse(prog, t);

    // Protector lantern orbs orbiting the rider.
    var protectors = Object.keys(state.sides).filter(function (n) {
      return state.sides[n] === 'protect';
    }).slice(0, 6);
    protectors.forEach(function (name, i) {
      var ang = t / 980 + i * (Math.PI * 2 / Math.max(1, protectors.length));
      var ox = state.rider.x + (state.phase === 'results' ? 185 : 0) +
        Math.cos(ang) * 196;
      var oy = state.rider.y + (state.phase === 'results' ? 96 : 0) - 96 +
        Math.sin(ang) * 104;
      drawOrb(name, ox, oy, t, i);
    });

    drawRider(t);

    // Ghosts (biggest on top), sender name pills.
    state.ghosts.slice().sort(function (a, b) {
      return (a.big ? 1 : 0) - (b.big ? 1 : 0);
    }).forEach(function (g) { drawGhost(g, t); });

    // Fog banks, layered
    var fogBase = (t < state.fogUntil ? 0.30 : 0.13) *
      SETTINGS.horrorIntensity;
    for (var f = 0; f < 7; f++) {
      var fx = wrapX(f * 300 - state.scroll * 0.7 + t / 30, w + 560) - 280;
      var fy = 700 + (f % 3) * 74;
      var fg2 = ctx.createRadialGradient(fx, fy, 10, fx, fy, 270);
      fg2.addColorStop(0, 'rgba(203,213,225,' + fogBase + ')');
      fg2.addColorStop(1, 'rgba(203,213,225,0)');
      ctx.fillStyle = fg2;
      ell(fx, fy, 270, 52, 0); ctx.fill();
      ell(fx - 90, fy + 16, 170, 36, 0); ctx.fill();
    }
    // Low ground mist over the road
    var mist = ctx.createLinearGradient(0, h - 190, 0, h);
    mist.addColorStop(0, 'rgba(148,163,184,0)');
    mist.addColorStop(1, 'rgba(148,163,184,' + (0.16 *
      SETTINGS.horrorIntensity) + ')');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h - 190, w, 190);
    // Permanent soft vignette + scare flash
    var vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.34,
      w / 2, h / 2, h * 0.78);
    vg.addColorStop(0, 'rgba(2,6,23,0)');
    vg.addColorStop(1, 'rgba(2,6,23,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    if (t - state.lastHitAt < 650) {
      var flash = 0.55 * (1 - (t - state.lastHitAt) / 650);
      var rg = ctx.createRadialGradient(w / 2, h / 2, h * 0.26,
        w / 2, h / 2, h * 0.74);
      rg.addColorStop(0, 'rgba(185,28,28,0)');
      rg.addColorStop(1, 'rgba(185,28,28,' + flash + ')');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }

    // Particles on top
    fxParts = fxParts.filter(function (p) { return p.life < p.max; });
    fxParts.forEach(function (p) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.vx *= 0.985;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max) *
        (p.puff ? 0.55 : 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.rect) ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
      else { circ(0, 0, p.r * (p.puff ? 1 + p.life : 0.72)); ctx.fill(); }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    canvasFloats = canvasFloats.filter(function (f) { if (t - f.born >= f.life) { tl9Release(f); return false; } return true; }); /*PASS9*/
    canvasFloats.forEach(function (f) {
      var age = (t - f.born) / 1000;
      var fy = f.y + f.vy * age + 125 * age * age;
      tl9Update(f, fy); /*PASS10 fade*/
      var pop = age < 0.16 ? 0.6 + (age / 0.16) * 0.55 : 1.15 - Math.min(0.15, (age - 0.16) * 0.2);
      ctx.save();
      ctx.globalAlpha = (Math.max(0, 1 - Math.pow(age / (f.life / 1000), 2))) * tl9Fade(); /*PASS10*/
      ctx.translate(f.x, fy); ctx.scale(pop, pop);
      ctx.font = '900 ' + f.size + 'px system-ui';
      ctx.textAlign = 'center';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(2,6,23,.88)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0);
      ctx.restore();
    });
    if (chain >= 3 && t < chainUntil) {
      ctx.fillStyle = 'rgba(2,6,23,.75)';
      rr(w / 2 - 150, 228, 300, 20, 10); ctx.fill();
      ctx.fillStyle = chainSide === 'haunt' ? '#c084fc' : '#22d3ee';
      rr(w / 2 - 150, 228, 300 * Math.max(0, (chainUntil - t) / 4500), 20, 10); ctx.fill();
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------ render/tick
  function render() {
    ['haunt', 'protect'].forEach(function (side) {
      var target = Math.round(state.roundPoints[side]);
      shownScore[side] += (target - shownScore[side]) * 0.4;
      if (Math.abs(target - shownScore[side]) < 1) shownScore[side] = target;
      var el = $('md-' + side + '-score');
      el.textContent = TikLive.fmtNum(Math.round(shownScore[side]));
      el.style.transform = Math.abs(target - shownScore[side]) > 2 ? 'scale(1.18)' : 'scale(1)';
    });
    $('md-haunt-count').textContent = sideCount('haunt') + ' haunters';
    $('md-protect-count').textContent = sideCount('protect') + ' protectors';
    $('md-round').textContent = 'ROUND ' + state.round;
    $('md-series').textContent = '👻 ' + state.series.haunt + ' — ' +
      state.series.protect + ' 🛡️ · first to ' + SETTINGS.seriesWins +
      ' takes the night';
    var remain = Math.max(0, SETTINGS.deliveryDistance - state.distance);
    $('md-dist').textContent = Math.round(remain) + ' m';
    $('md-ghosts').textContent = state.ghosts.length +
      (state.ghostQueue.length ? ' (+' + state.ghostQueue.length + ' queued)' : '');
    $('md-speed').textContent = state.phase === 'chase'
      ? Math.round(state.speed) + ' m/s' : '—';
    if (state.phase === 'sidepick') {
      $('md-timer').textContent = 'side-pick ' +
        Math.max(0, Math.ceil((state.sidePickEndsAt - now()) / 1000)) + 's';
    } else if (state.phase === 'chase') {
      $('md-timer').textContent =
        Math.max(0, Math.ceil((state.chaseEndsAt - now()) / 1000)) + 's';
    } else {
      $('md-timer').textContent = state.roundWinner
        ? state.roundWinner.toUpperCase() + ' wins' : '—';
    }
    distBar.set(Math.round(state.distance), SETTINGS.deliveryDistance);
    distBar.setValueText(Math.round(state.distance) + ' / ' +
      SETTINGS.deliveryDistance + ' m');
    healthBar.set(Math.max(0, Math.round(state.health)), SETTINGS.riderHealth);
    healthBar.setValueText(Math.max(0, Math.round(state.health)) + ' / ' +
      SETTINGS.riderHealth + ' nerve' +
      (state.shieldCharges ? ' · 🛡️×' + state.shieldCharges : ''));
    var haunters = Object.keys(state.sides).filter(function (n) {
      return state.sides[n] === 'haunt';
    });
    var protectors = Object.keys(state.sides).filter(function (n) {
      return state.sides[n] === 'protect';
    });
    $('md-roster').textContent =
      '👻 ' + (haunters.join(', ') || '—') +
      '   ·   🛡️ ' + (protectors.join(', ') || '—');
    hauntBoard.render(boardRows('haunt'));
    protectBoard.render(boardRows('protect'));
    [['haunt', 'md-haunters'], ['protect', 'md-protectors']].forEach(function (pair) {
      var rows = boardRows(pair[0]);
      var els = $(pair[1]).querySelectorAll('.tl-lb-row');
      rows.forEach(function (r, i) {
        if (!els[i]) return;
        var prev = prevOrder[pair[0]].indexOf(r.name);
        if (prev > i) {
          els[i].style.background = pair[0] === 'haunt' ? 'rgba(192,132,252,.4)' : 'rgba(34,211,238,.35)';
          var rk = els[i].querySelector('.tl-lb-rank');
          if (rk) rk.textContent = (i + 1) + '▲';
        }
      });
      prevOrder[pair[0]] = rows.map(function (r) { return r.name; });
    });
    updateTensionAttractPrompt();
    if (typeof renderDepth === 'function') renderDepth();
  }
  function updateTensionAttractPrompt() {
    var remain = SETTINGS.deliveryDistance - state.distance;
    var msg = '';
    if (state.phase === 'chase') {
      if (state.health <= 25) msg = '😱 NERVE CRITICAL — one more grab ends it! PROTECT him!';
      else if (remain <= 60 && remain > 0) msg = '📦 ' + Math.ceil(remain) + ' m TO THE DOOR — HAUNT, stop him NOW!';
      else if (state.ghosts.length >= 8) msg = '👻 SWARM! ' + state.ghosts.length + ' ghosts on him!';
      else if (state.series.haunt === SETTINGS.seriesWins - 1 ||
               state.series.protect === SETTINGS.seriesWins - 1)
        msg = '🏆 MATCH POINT — this round could take the night!';
    }
    var tEl = $('md-tension');
    tEl.textContent = msg;
    tEl.style.display = msg ? 'block' : 'none';
    var cta = $('md-cta');
    if (state.phase === 'sidepick') cta.innerHTML = '💬 <b>HAUNT</b> 👻 / <b>PROTECT</b> 🛡️ pick a side · 🏮 LANTERN claims moon-charge 60-99 · 💨 DASH / 🌑 SNEAK vote · 🗝️ MOONKEY golden claim';
    else if (state.phase === 'chase' && state.health <= 40) cta.innerHTML = '🛡️ PROTECT him! · 🏮 LANTERN 60-99 · 🔦 TORCH vs BLACKOUT · 🌅 MOONRISE comeback · 🗝️ MOONKEY';
    else if (state.phase === 'chase') cta.innerHTML = '👻 HAUNT = ghost · 🛡️ PROTECT = shield/speed · 🎁 gifts boost YOUR side · 🏮 LANTERN · 💨 DASH/🌑 SNEAK · 🌑 BLACKOUT vs 🔦 TORCH';
    else cta.innerHTML = '🌙 Next round soon — HAUNT/PROTECT switch sides · 🏮 LANTERN · 🌅 MOONRISE · 🗝️ MOONKEY';
    var attract = $('md-attract');
    if (state.phase === 'sidepick' && !Object.keys(state.sides).length) {
      attract.style.display = 'flex';
      if (now() - lastAttractAt > 2600) {
        lastAttractAt = now();
        attractStep = (attractStep + 1) % 3;
        var lines = [['🛵', 'One rider. 400 m.', 'deliver the package before the ghosts drain his nerve'],
          ['👻', 'Comment HAUNT', 'send ghosts to grab him'],
          ['🛡️', 'Comment PROTECT', 'shield + speed him to the door']];
        $('md-attract-emoji').textContent = lines[attractStep][0];
        $('md-attract-big').textContent = lines[attractStep][1];
        $('md-attract-small').textContent = lines[attractStep][2];
      }
    } else attract.style.display = 'none';
  }
  var lastTick = now();
  var lastRender = 0;
  setInterval(function () {
    var t = now();
    var dtMs = Math.min(250, t - lastTick);
    var dt = dtMs / 1000;
    lastTick = t;
    if (state.giftQueue.length && t >= state.nextGiftAt) {
      state.nextGiftAt = t + SETTINGS.giftGapMs;
      applyGift(state.giftQueue.shift());
    }
    if (state.phase === 'sidepick') {
      state.speed = 0;
      state.scroll += dt * 14; // idle street drift
      if (SETTINGS.autoStart && t >= state.sidePickEndsAt) startChase(false);
    } else if (state.phase === 'chase') {
      if (t >= hitStopUntil) stepChase(dt);
    } else if (state.phase === 'results') {
      state.speed = 0;
      if (t >= state.resultsEndsAt) nextRound();
    }
    state.boosts = state.boosts.filter(function (b) { return b.until > t; });
    draw();
    if (t - lastRender > 250) { lastRender = t; render(); }
  }, 66);

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({
      round: state.round, series: state.series,
      sides: state.sides, contrib: state.contrib
    });
  }
  setInterval(save, SETTINGS.saveIntervalMs);
  var saved = store.load(30 * 60 * 1000);
  if (saved && saved.series) {
    state.round = saved.round || 1;
    state.series = saved.series;
    state.sides = saved.sides || {};
    state.contrib = saved.contrib || {};
    Object.keys(state.sides).forEach(function (name) {
      rememberViewer({ name: name, photoUrl: '' });
    });
    setStatus('🌙 Welcome back — series 👻 ' + state.series.haunt +
      ' — ' + state.series.protect + ' 🛡️, round ' + state.round + '.');
  }
  render();
  draw();

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    reset: resetNight,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        phase: state.phase,
        round: state.round,
        series: { haunt: state.series.haunt, protect: state.series.protect },
        nightWinner: state.nightWinner,
        outcome: state.outcome,
        roundWinner: state.roundWinner,
        distance: Math.round(state.distance),
        distanceLeft: Math.max(0,
          Math.round(SETTINGS.deliveryDistance - state.distance)),
        health: Math.max(0, Math.round(state.health)),
        speed: Math.round(state.speed),
        shieldCharges: state.shieldCharges,
        ghosts: state.ghosts.length,
        ghostQueue: state.ghostQueue.length,
        pendingEffects: state.pendingEffects.length,
        giftQueue: state.giftQueue.length,
        haunters: sideCount('haunt'),
        protectors: sideCount('protect'),
        roundPoints: { haunt: Math.round(state.roundPoints.haunt),
          protect: Math.round(state.roundPoints.protect) },
        ghostsSpawned: state.ghostsSpawned,
        ghostsRepelled: state.ghostsRepelled,
        scares: state.scares,
        fogActive: now() < state.fogUntil,
        likeProgress: Math.round(state.likeProgress),
        sides: state.sides,
        lastEvent: state.lastEvent,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        charge: D.charge, lanternClaims: D.lanternClaims, overflows: D.overflows,
        dashVotes: D.dashVotes, sneakVotes: D.sneakVotes,
        mode: D.mode && Date.now() < D.modeUntil ? D.mode : null,
        modeRemainingMs: Math.max(0, D.modeUntil - Date.now()),
        depthDelta: depthDelta(),
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        chantVotes: D.chantVotes, torch: D.torch ? D.torch.count : null,
        torchWins: D.torchWins, hazardWins: D.hazardWins,
        comeback: D.comeback ? D.comeback.count : null,
        comebackTarget: D.comeback ? D.comeback.target : null,
        comebackWins: D.comebackWins, comebackUsed: D.comebackUsed,
        goldenPending: D.goldenPending, moonkeyClaims: D.moonkeyClaims,
        giftsSeen: D.giftsSeen, shield: D.shield,
        shieldedPenalties: D.shieldedPenalties, bankedDepth: D.banked.length,
        fanXP: (function () { var o = {}; for (var n in D.fans)
          o[n] = { xp: D.fans[n].xp, rank: D.fans[n].rank }; return o; })(),
        topFan: topFan()
      };
    }
  });
})();

/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // house silhouettes with lit windows
  house(420,1645,1,'#1e293b',t); house(640,1645,.85,'#172554',t+2); house(985,1645,1.05,'#1e1b4b',t+4);
  C(1020,1470,34,'#fef9c3'); C(1005,1460,30,'rgba(2,6,23,.55)');
  for(var i=0;i<24;i++)C(330+((i*173)%720),1440+((i*61)%130),2.6,'rgba(255,255,255,'+(.35+.4*Math.abs(Math.sin(t+i)))+')');
  ground(1645,'#1e293b','#020617','rgba(148,163,184,.25)');
  for(var j=0;j<7;j++)for(var k=0;k<9;k++)E(350+k*86+(j%2)*40,1690+j*30,34,9,'rgba(71,85,105,.5)');
  streetlamp(365,1800,1.15,t); streetlamp(1015,1790,1,t+2);
  mailbox(520,1805); cat(905,1838,1,t);
  sign(640,1662,340,58,'🌙 2 AM DELIVERIES','#312e81','#e0e7ff');
  bike(720,1812,1,t); person(585,1822,.85,'#f2c49b','#7c3aed','#1e293b','#111',t,'cap');
  E(800,1862,120,15,'rgba(147,197,253,.22)'); E(470,1872,90,12,'rgba(147,197,253,.16)');
  }
  var stage=document.getElementById('stage'); if(!stage||document.getElementById('p21-scene'))return;
  var cv=document.createElement('canvas'); cv.id='p21-scene'; cv.width=1080; cv.height=1920;
  cv.style.cssText='position:absolute;inset:0;width:1080px;height:1920px;z-index:5;pointer-events:none;';
  stage.appendChild(cv);
  var x=cv.getContext('2d');
  function R(a,b,w,h,r,c){x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,r);x.fill();}
  function C(a,b,r,c){x.fillStyle=c;x.beginPath();x.arc(a,b,r,0,7);x.fill();}
  function E(a,b,rx,ry,c){x.fillStyle=c;x.beginPath();x.ellipse(a,b,rx,ry,0,0,7);x.fill();}
  function L(a,b,c2,d,w,col){x.strokeStyle=col;x.lineWidth=w;x.lineCap='round';x.beginPath();x.moveTo(a,b);x.lineTo(c2,d);x.stroke();}
  function poly(pts,c){x.fillStyle=c;x.beginPath();x.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)x.lineTo(pts[i][0],pts[i][1]);x.closePath();x.fill();}
  function T(txt,a,b,size,c){x.fillStyle=c;x.font='900 '+size+'px system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(txt,a,b);}
  function shadow(a,b,rx){E(a,b,rx,rx*.18,'rgba(0,0,0,.30)');}
  function ground(y,c1,c2,tex){var g=x.createLinearGradient(0,y,0,1920);g.addColorStop(0,c1);g.addColorStop(1,c2);x.fillStyle=g;x.fillRect(0,y,1080,1920-y);
    for(var i=0;i<130;i++){var gx=(i*167)%1080,gy=y+12+((i*89)%(1900-y));E(gx,gy,7+(i%4)*4,3,tex);}}
  function sign(cx,cy,w,h,txt,bg,fg){L(cx-w/3,cy+h/2,cx-w/3,cy+h/2+52,10,'rgba(0,0,0,.45)');L(cx+w/3,cy+h/2,cx+w/3,cy+h/2+52,10,'rgba(0,0,0,.45)');
    R(cx-w/2,cy-h/2,w,h,14,bg);x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=4;x.beginPath();x.roundRect(cx-w/2+5,cy-h/2+5,w-10,h-10,10);x.stroke();T(txt,cx,cy+2,Math.min(34,w/Math.max(6,txt.length)*1.55),fg);}
  function person(px,py,s,skin,shirt,pants,hair,t,hat){var bob=Math.abs(Math.sin(t*3.2))*7*s,sw=Math.sin(t*3.2)*16*s;shadow(px,py+6,52*s);
    L(px-14*s,py-78*s,px-16*s+sw,py,17*s,pants);L(px+14*s,py-78*s,px+16*s-sw,py,17*s,pants);
    R(px-34*s,py-158*s-bob,68*s,88*s,24*s,shirt);
    L(px-34*s,py-140*s-bob,px-58*s,py-88*s+sw*.6,15*s,shirt);L(px+34*s,py-140*s-bob,px+58*s,py-88*s-sw*.6,15*s,shirt);
    C(px-58*s,py-86*s+sw*.6,10*s,skin);C(px+58*s,py-86*s-sw*.6,10*s,skin);
    C(px,py-188*s-bob,33*s,skin);E(px,py-205*s-bob,34*s,20*s,hair);
    C(px-11*s,py-188*s-bob,4*s,'#1f2937');C(px+11*s,py-188*s-bob,4*s,'#1f2937');E(px,py-172*s-bob,9*s,5*s,'#b45309');
    if(hat==='cap'){E(px,py-212*s-bob,36*s,15*s,'#dc2626');R(px+8*s,py-216*s-bob,42*s,10*s,5*s,'#991b1b');}
    if(hat==='hat'){E(px,py-210*s-bob,52*s,12*s,'#d97706');R(px-26*s,py-238*s-bob,52*s,32*s,8*s,'#b45309');}
    if(hat==='helmet'){E(px,py-202*s-bob,38*s,26*s,'#facc15');R(px-42*s,py-208*s-bob,84*s,11*s,5*s,'#eab308');}}
  function dancer(px,py,s,dress,t){var bob=Math.abs(Math.sin(t*4))*10*s,sw=Math.sin(t*4)*20*s;shadow(px,py+6,54*s);
    L(px-12*s,py-70*s,px-24*s+sw,py,14*s,'#f2c49b');L(px+12*s,py-70*s,px+24*s-sw,py,14*s,'#f2c49b');
    poly([[px-22*s,py-160*s-bob],[px+22*s,py-160*s-bob],[px+52*s,py-62*s-bob],[px-52*s,py-62*s-bob]],dress);
    L(px-20*s,py-148*s-bob,px-62*s,py-196*s-bob+sw*.5,13*s,'#f2c49b');L(px+20*s,py-148*s-bob,px+62*s,py-196*s-bob-sw*.5,13*s,'#f2c49b');
    C(px,py-190*s-bob,31*s,'#f2c49b');E(px,py-208*s-bob,33*s,19*s,'#3f2d1e');C(px+30*s,py-222*s-bob,13*s,'#db2777');}
  function runner(px,py,s,shirt,t){var bob=Math.abs(Math.sin(t*7))*12*s,sw=Math.sin(t*7)*30*s;shadow(px,py+6,54*s);
    L(px-10*s,py-82*s,px-34*s+sw,py-8*s,16*s,'#111827');L(px+12*s,py-82*s,px+38*s-sw,py-26*s,16*s,'#111827');
    R(px-32*s,py-162*s-bob,64*s,88*s,22*s,shirt);
    L(px-30*s,py-142*s-bob,px-58*s,py-96*s+sw*.7,14*s,shirt);L(px+30*s,py-142*s-bob,px+58*s,py-96*s-sw*.7,14*s,shirt);
    C(px,py-192*s-bob,32*s,'#c68642');E(px,py-210*s-bob,34*s,17*s,'#111');R(px-36*s,py-206*s-bob,72*s,11*s,5*s,'#f8fafc');}
  function stringLights(x1,y1,x2,y2,n,t,cols){x.strokeStyle='rgba(0,0,0,.5)';x.lineWidth=4;x.beginPath();x.moveTo(x1,y1);
    x.quadraticCurveTo((x1+x2)/2,y1+95,x2,y2);x.stroke();
    for(var i=0;i<n;i++){var u=n===1?.5:i/(n-1),mx=(1-u)*(1-u)*x1+2*(1-u)*u*(x1+x2)/2+u*u*x2,my=(1-u)*(1-u)*y1+2*(1-u)*u*(y1+95)+u*u*y2;
      var tw=.65+.35*Math.sin(t*3+i*1.7);E(mx,my+16,17,17,'rgba(254,240,138,'+(.22*tw)+')');C(mx,my+16,8,cols[i%cols.length]);}}
  function pennants(x1,y1,x2,y2,t,cols){L(x1,y1,x2,y2,4,'rgba(0,0,0,.45)');
    for(var i=0;i<14;i++){var u=(i+.5)/14,px=x1+(x2-x1)*u,py=y1+(y2-y1)*u+Math.sin(u*3.14)*34+Math.sin(t*2+i)*3;
      poly([[px-21,py],[px+21,py],[px,py+42]],cols[i%cols.length]);}}
  function cactus(px,py,s){shadow(px,py+70*s,44*s);R(px-17*s,py-95*s,34*s,165*s,17*s,'#15803d');
    R(px-58*s,py-58*s,26*s,66*s,13*s,'#16a34a');R(px-58*s,py-58*s,52*s,24*s,12*s,'#16a34a');
    R(px+32*s,py-78*s,26*s,76*s,13*s,'#16a34a');R(px+6*s,py-78*s,52*s,24*s,12*s,'#16a34a');C(px,py-102*s,11*s,'#f472b6');}
  function rock(px,py,s){poly([[px-s,py],[px-s*.4,py-s*.75],[px+s*.35,py-s*.9],[px+s,py]],'#78716c');poly([[px-s*.4,py-s*.75],[px+s*.35,py-s*.9],[px+s*.2,py]],'#a8a29e');}
  function tent(px,py,s){shadow(px,py+8,105*s);poly([[px-100*s,py],[px,py-125*s],[px+100*s,py]],'#f59e0b');
    poly([[px-34*s,py],[px,py-82*s],[px+34*s,py]],'#7c2d12');L(px,py-125*s,px,py-162*s,6,'#7c2d12');poly([[px,py-162*s],[px+44*s,py-148*s],[px,py-134*s]],'#dc2626');}
  function camel(px,py,s,t){var bob=Math.sin(t*3)*5*s,sw=Math.sin(t*3)*17*s;shadow(px,py+8,105*s);
    L(px-62*s,py-82*s,px-70*s+sw,py,17*s,'#b45309');L(px-34*s,py-82*s,px-26*s-sw,py,17*s,'#92400e');
    L(px+52*s,py-82*s,px+60*s-sw,py,17*s,'#b45309');L(px+80*s,py-82*s,px+88*s+sw,py,17*s,'#92400e');
    E(px,py-112*s+bob,102*s,52*s,'#d97706');E(px-18*s,py-158*s+bob,44*s,34*s,'#b45309');
    R(px-52*s,py-176*s+bob,72*s,34*s,10*s,'#0891b2');R(px-52*s,py-176*s+bob,72*s,12*s,6*s,'#facc15');
    L(px+78*s,py-128*s+bob,px+128*s,py-196*s+bob,30*s,'#d97706');E(px+142*s,py-202*s+bob,34*s,21*s,'#d97706');
    C(px+132*s,py-210*s+bob,5*s,'#111');E(px+168*s,py-196*s+bob,15*s,10*s,'#b45309');L(px-98*s,py-122*s+bob,px-126*s,py-62*s,10*s,'#92400e');}
  function paperStack(px,py,s){shadow(px,py+8,72*s);for(var i=0;i<6;i++)R(px-62*s+(i%2)*7*s,py-(i+1)*17*s,124*s,16*s,3,i%2?'#ffffff':'#fef3c7');
    L(px-42*s,py-104*s,px+42*s,py-104*s,6*s,'#94a3b8');L(px-42*s,py-88*s,px+26*s,py-88*s,6*s,'#cbd5e1');}
  function inkBottle(px,py,c){shadow(px,py+34,34);R(px-27,py-38,54,72,12,c);R(px-16,py-58,32,24,6,'#1f2937');R(px-27,py-8,54,26,4,'rgba(255,255,255,.85)');}
  function scissors(px,py){L(px-38,py-24,px+42,py+22,9,'#94a3b8');L(px-38,py+24,px+42,py-22,9,'#cbd5e1');C(px-50,py-30,17,'rgba(0,0,0,0)');x.strokeStyle='#dc2626';x.lineWidth=9;x.beginPath();x.arc(px-52,py-30,16,0,7);x.stroke();x.beginPath();x.arc(px-52,py+30,16,0,7);x.stroke();}
  function barrier(px,py){shadow(px+130,py+74,150);for(var i=0;i<5;i++)R(px+i*54,py,52,58,4,i%2?'#f8fafc':'#dc2626');L(px,py+66,px+268,py+66,10,'#334155');L(px+18,py+58,px+4,py+82,9,'#334155');L(px+250,py+58,px+264,py+82,9,'#334155');}
  function cone(px,py,s){shadow(px,py+6,42*s);poly([[px-34*s,py],[px,py-88*s],[px+34*s,py]],'#f97316');R(px-21*s,py-52*s,42*s,17*s,3,'#f8fafc');R(px-44*s,py-8*s,88*s,12*s,4,'#c2410c');}
  function brickPile(px,py,s){shadow(px,py+8,86*s);var rows=[4,3,2];for(var r=0;r<3;r++)for(var i=0;i<rows[r];i++){R(px-(rows[r]*40*s)/2+i*40*s,py-(r+1)*27*s,37*s,24*s,3,(r+i)%2?'#b91c1c':'#dc2626');}}
  function mixer(px,py,s,t){shadow(px,py+62*s,82*s);E(px,py-38*s,66*s,58*s,'#f59e0b');E(px-18*s,py-52*s,30*s,24*s,'#fbbf24');
    L(px-52*s,py+8*s,px-70*s,py+58*s,13*s,'#334155');L(px+52*s,py+8*s,px+70*s,py+58*s,13*s,'#334155');
    C(px-72*s,py+62*s,20*s,'#1f2937');C(px+72*s,py+62*s,20*s,'#1f2937');
    x.save();x.translate(px,py-38*s);x.rotate(t*1.4);L(-44*s,0,44*s,0,10*s,'rgba(120,53,15,.7)');L(0,-40*s,0,40*s,10*s,'rgba(120,53,15,.7)');x.restore();}
  function stall(px,py,c,emoji){shadow(px,py+8,105);R(px-88,py-118,176,118,8,'#78350f');R(px-88,py-118,176,20,6,c);
    for(var i=0;i<6;i++)poly([[px-104+i*35,py-118],[px-70+i*35,py-118],[px-87+i*35,py-82]],i%2?'#fef3c7':c);
    L(px-88,py-118,px-88,py,10,'#451a03');L(px+88,py-118,px+88,py,10,'#451a03');T(emoji,px,py-52,54,'#fff');
    C(px-48,py-24,15,'#fbbf24');C(px,py-24,15,'#f472b6');C(px+48,py-24,15,'#2dd4bf');}
  function lantern(px,py,t,c){var sway=Math.sin(t*1.6+px)*8;L(px,py-78,px+sway,py-38,4,'rgba(0,0,0,.5)');
    E(px+sway,py,34,42,c);E(px+sway,py,20,42,'rgba(255,255,255,.28)');E(px+sway,py,48,54,'rgba(251,191,36,.16)');L(px+sway,py+42,px+sway,py+72,5,'#f59e0b');}
  function garlandBasket(px,py){shadow(px,py+8,72);poly([[px-66,py-58],[px+66,py-58],[px+46,py],[px-46,py]],'#b45309');
    for(var i=0;i<9;i++)C(px-48+(i%5)*24,py-66-Math.floor(i/5)*24,14,i%2?'#facc15':'#f8fafc');}
  function wheelchair(px,py,s){shadow(px,py+8,80*s);C(px-28*s,py-42*s,42*s,'rgba(0,0,0,0)');x.strokeStyle='#9ca3af';x.lineWidth=9*s;x.beginPath();x.arc(px-28*s,py-42*s,40*s,0,7);x.stroke();
    C(px+58*s,py-18*s,17*s,'rgba(0,0,0,0)');x.beginPath();x.arc(px+58*s,py-18*s,16*s,0,7);x.stroke();
    R(px-52*s,py-108*s,96*s,20*s,8*s,'#374151');R(px-58*s,py-178*s,22*s,82*s,9*s,'#1f2937');L(px+38*s,py-96*s,px+66*s,py-42*s,10*s,'#9ca3af');}
  function ivStand(px,py,t){shadow(px,py+6,48);L(px,py,px,py-215,8,'#9ca3af');L(px-42,py,px+42,py,8,'#9ca3af');
    R(px+8,py-212,44,66,12,'rgba(186,230,253,.9)');L(px+30,py-146,px+30,py-92+Math.sin(t*2)*4,4,'rgba(125,211,252,.8)');C(px+30,py-84,6,'#7dd3fc');}
  function nurse(px,py,s,t){person(px,py,s,'#f2c49b','#e0f2fe','#0369a1','#3f2d1e',t,null);
    R(px-30*s,py-242*s+Math.abs(Math.sin(t*3.2))*7*s,60*s,26*s,8*s,'#f8fafc');T('+',px,py-228*s+Math.abs(Math.sin(t*3.2))*7*s,30*s,'#dc2626');}
  function house(px,py,s,c,t){shadow(px,py+6,105*s);R(px-88*s,py-150*s,176*s,150*s,6,c);
    poly([[px-104*s,py-148*s],[px,py-218*s],[px+104*s,py-148*s]],'#0f172a');
    R(px-58*s,py-118*s,42*s,48*s,4,'rgba(254,240,138,.92)');R(px+18*s,py-118*s,42*s,48*s,4,'rgba(254,240,138,'+(.55+.3*Math.sin(t+px))+')');
    R(px-22*s,py-78*s,44*s,78*s,5,'#451a03');C(px+12*s,py-40*s,5*s,'#facc15');}
  function streetlamp(px,py,s,t){shadow(px,py+6,44*s);L(px,py,px,py-225*s,11*s,'#334155');
    E(px,py-242*s,58*s,58*s,'rgba(254,240,138,.20)');C(px,py-242*s,24*s,'#fef08a');R(px-30*s,py-272*s,60*s,16*s,7*s,'#1e293b');}
  function mailbox(px,py){shadow(px,py+6,58);L(px-30,py,px-30,py-58,10,'#334155');L(px+30,py,px+30,py-58,10,'#334155');
    R(px-58,py-138,116,86,34,'#2563eb');R(px-58,py-104,116,12,4,'#1d4ed8');C(px+34,py-82,8,'#facc15');T('✉',px,py-112,40,'#fff');}
  function cat(px,py,s,t){shadow(px,py+6,52*s);E(px,py-30*s,52*s,30*s,'#1f2937');C(px+46*s,py-58*s,27*s,'#1f2937');
    poly([[px+28*s,py-78*s],[px+36*s,py-104*s],[px+48*s,py-80*s]],'#1f2937');poly([[px+52*s,py-80*s],[px+66*s,py-102*s],[px+70*s,py-74*s]],'#1f2937');
    C(px+38*s,py-60*s,4*s,'#facc15');C(px+56*s,py-60*s,4*s,'#facc15');
    x.strokeStyle='#1f2937';x.lineWidth=11*s;x.lineCap='round';x.beginPath();x.moveTo(px-48*s,py-38*s);x.quadraticCurveTo(px-92*s,py-78*s+Math.sin(t*2.4)*12*s,px-76*s,py-112*s);x.stroke();}
  function bike(px,py,s,t){shadow(px,py+8,105*s);x.strokeStyle='#e2e8f0';x.lineWidth=8*s;
    x.beginPath();x.arc(px-66*s,py-38*s,37*s,0,7);x.stroke();x.beginPath();x.arc(px+70*s,py-38*s,37*s,0,7);x.stroke();
    L(px-66*s,py-38*s,px-8*s,py-96*s,9*s,'#f59e0b');L(px-8*s,py-96*s,px+70*s,py-38*s,9*s,'#f59e0b');L(px-8*s,py-96*s,px+4*s,py-38*s,9*s,'#d97706');
    R(px-34*s,py-118*s,58*s,16*s,7*s,'#1f2937');R(px+42*s,py-142*s,58*s,50*s,8*s,'#b45309');T('📦',px+71*s,py-116*s,36*s,'#fff');}
  function floodlight(px,py,t){L(px,py+70,px,py-72,11,'#334155');R(px-44,py-122,88,54,9,'#1e293b');
    for(var i=0;i<3;i++)C(px-26+i*26,py-95,11,'#fef9c3');E(px,py-95,74,54,'rgba(254,249,195,.20)');}
  function hurdle(px,py,s){shadow(px,py+6,86*s);R(px-82*s,py-86*s,164*s,30*s,5*s,'#f8fafc');
    for(var i=0;i<4;i++)R(px-82*s+i*42*s,py-86*s,21*s,30*s,3,'#111827');
    L(px-66*s,py-56*s,px-78*s,py,10*s,'#334155');L(px+66*s,py-56*s,px+78*s,py,10*s,'#334155');}
  function palm(px,py,s){shadow(px,py+8,58*s);x.strokeStyle='#78350f';x.lineWidth=17*s;x.lineCap='round';
    x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+18*s,py-110*s,px+8*s,py-205*s);x.stroke();
    for(var i=0;i<6;i++){var a=-2.7+i*.52;x.strokeStyle='#15803d';x.lineWidth=11*s;x.beginPath();x.moveTo(px+8*s,py-205*s);
      x.quadraticCurveTo(px+8*s+Math.cos(a)*86*s,py-205*s+Math.sin(a)*62*s-26*s,px+8*s+Math.cos(a)*132*s,py-205*s+Math.sin(a)*88*s+34*s);x.stroke();}}
  function discoBall(px,py,r,t){L(px,py-r-64,px,py-r,4,'rgba(255,255,255,.6)');C(px,py,r,'#c4b5fd');
    for(var i=0;i<14;i++){var a=t*.7+i*2.4;C(px+Math.cos(a)*r*.68,py+Math.sin(a*1.3)*r*.62,6,i%2?'#f0abfc':'#e0f2fe');}
    E(px,py,r*1.7,r*1.7,'rgba(216,180,254,.14)');}
  function djBooth(px,py,s){shadow(px,py+8,96*s);R(px-92*s,py-104*s,184*s,104*s,12*s,'#1e1b4b');R(px-92*s,py-104*s,184*s,22*s,9*s,'#db2777');
    C(px-48*s,py-48*s,30*s,'#111827');C(px-48*s,py-48*s,11*s,'#f472b6');C(px+48*s,py-48*s,30*s,'#111827');C(px+48*s,py-48*s,11*s,'#22d3ee');
    person(px,py-92*s,.72*s,'#c68642','#111827','#111827','#111',0,'cap');}
  function speakerStack(px,py,s){shadow(px,py+8,62*s);for(var i=0;i<3;i++){R(px-54*s,py-(i+1)*76*s,108*s,72*s,9*s,'#111827');
    C(px,py-(i+1)*76*s+36*s,25*s,'#374151');C(px,py-(i+1)*76*s+36*s,11*s,'#9ca3af');}}
  function guitarist(px,py,s,t){person(px,py,s,'#f2c49b','#7c3aed','#111827','#111',t,null);
    x.save();x.translate(px+26*s,py-104*s);x.rotate(-.5+Math.sin(t*4)*.06);E(0,0,52*s,40*s,'#dc2626');E(18*s,-8*s,34*s,28*s,'#ef4444');
    C(0,0,15*s,'#451a03');L(24*s,-18*s,96*s,-62*s,13*s,'#78350f');x.restore();}
  function dishRack(px,py,s){shadow(px,py+8,96*s);R(px-94*s,py-58*s,188*s,58*s,10*s,'rgba(15,23,42,.55)');
    for(var i=0;i<5;i++){E(px-66*s+i*33*s,py-86*s,15*s,42*s,i%2?'#f8fafc':'#bae6fd');}
    L(px-94*s,py-58*s,px+94*s,py-58*s,7*s,'#e2e8f0');}
  function mopBucket(px,py,s){shadow(px,py+8,66*s);poly([[px-56*s,py-72*s],[px+56*s,py-72*s],[px+42*s,py],[px-42*s,py]],'#eab308');
    E(px,py-72*s,56*s,13*s,'#7dd3fc');L(px+34*s,py-66*s,px+86*s,py-196*s,10*s,'#b45309');
    for(var i=0;i<6;i++)L(px+30*s,py-70*s,px+(6+i*11)*s,py-16*s,7*s,'#e2e8f0');}
  function chef(px,py,s,t){person(px,py,s,'#f2c49b','#f8fafc','#334155','#3f2d1e',t,null);
    var bob=Math.abs(Math.sin(t*3.2))*7*s;R(px-32*s,py-252*s+bob,64*s,34*s,10*s,'#ffffff');
    C(px-24*s,py-252*s+bob,20*s,'#ffffff');C(px+24*s,py-252*s+bob,20*s,'#ffffff');C(px,py-266*s+bob,23*s,'#ffffff');
    E(px+72*s,py-112*s+bob,46*s,13*s,'#e2e8f0');E(px+72*s,py-124*s+bob,34*s,11*s,'#f8fafc');E(px+72*s,py-136*s+bob,24*s,9*s,'#bae6fd');}
  function crater(px,py,r){E(px,py,r,r*.30,'rgba(67,20,7,.55)');E(px,py-4,r*.72,r*.20,'rgba(124,45,18,.8)');E(px,py-8,r*.4,r*.11,'rgba(43,10,18,.7)');}
  function rover(px,py,s,t){shadow(px,py+42*s,105*s);R(px-88*s,py-72*s,176*s,62*s,16*s,'#d6d3d1');R(px-88*s,py-72*s,176*s,20*s,9*s,'#f59e0b');
    L(px+52*s,py-72*s,px+78*s,py-138*s,10*s,'#78716c');R(px+52*s,py-164*s,58*s,34*s,8*s,'#1f2937');C(px+70*s,py-147*s,8*s,'#38bdf8');C(px+94*s,py-147*s,8,(Math.sin(t*3)>0)?'#ef4444':'#7f1d1d');
    var wx=[-64,0,64];for(var i=0;i<3;i++){C(px+wx[i]*s,py+22*s,27*s,'#292524');C(px+wx[i]*s,py+22*s,11*s,'#a8a29e');}}
  function astronaut(px,py,s,t){var bob=Math.abs(Math.sin(t*2.2))*13*s;shadow(px,py+6,54*s);
    L(px-15*s,py-76*s,px-20*s,py,19*s,'#e7e5e4');L(px+15*s,py-76*s,px+22*s,py,19*s,'#d6d3d1');
    R(px-38*s,py-162*s-bob,76*s,94*s,26*s,'#f8fafc');R(px-24*s,py-140*s-bob,48*s,40*s,9*s,'#bae6fd');
    C(px-11*s,py-126*s-bob,6*s,'#dc2626');C(px+11*s,py-126*s-bob,6*s,'#16a34a');
    L(px-38*s,py-142*s-bob,px-64*s,py-92*s-bob,17*s,'#e7e5e4');L(px+38*s,py-142*s-bob,px+64*s,py-104*s-bob,17*s,'#e7e5e4');
    C(px,py-196*s-bob,40*s,'#f8fafc');E(px,py-196*s-bob,29*s,25*s,'#0ea5e9');E(px-9*s,py-205*s-bob,12*s,7*s,'rgba(255,255,255,.75)');}
  function queueBarrier(px,py,w){shadow(px+w/2,py+58,w/2);L(px,py-58,px,py+52,11,'#cbd5e1');L(px+w,py-58,px+w,py+52,11,'#cbd5e1');
    C(px,py-64,13,'#facc15');C(px+w,py-64,13,'#facc15');E(px,py+54,34,9,'#334155');E(px+w,py+54,34,9,'#334155');
    x.strokeStyle='#1d4ed8';x.lineWidth=15;x.lineCap='round';x.beginPath();x.moveTo(px,py-52);x.quadraticCurveTo(px+w/2,py+6,px+w,py-52);x.stroke();}
  function suitcase(px,py,c,s){shadow(px,py+6,56*s);R(px-48*s,py-104*s,96*s,104*s,15*s,c);
    L(px-48*s,py-52*s,px+48*s,py-52*s,8*s,'rgba(0,0,0,.3)');x.strokeStyle='#1f2937';x.lineWidth=8*s;
    x.beginPath();x.roundRect(px-24*s,py-138*s,48*s,38*s,10*s);x.stroke();R(px+14*s,py-88*s,28*s,20*s,4,'#fef3c7');}
  function booth(px,py,s){shadow(px,py+8,92*s);R(px-84*s,py-196*s,168*s,196*s,12*s,'#1e3a5f');R(px-84*s,py-196*s,168*s,42*s,10*s,'#facc15');
    T('🛂',px,py-174*s,34*s,'#713f12');R(px-58*s,py-138*s,116*s,82*s,8,'rgba(186,230,253,.85)');
    C(px,py-108*s,24*s,'#c68642');E(px,py-126*s,26*s,13*s,'#1e3a5f');R(px-84*s,py-44*s,168*s,18*s,6,'#0f172a');}
  function officer(px,py,s,t){person(px,py,s,'#c68642','#1e40af','#172554','#111',t,null);
    var bob=Math.abs(Math.sin(t*3.2))*7*s;E(px,py-214*s+bob,38*s,16*s,'#172554');R(px-40*s,py-218*s+bob,80*s,11*s,5*s,'#facc15');
    C(px+22*s,py-132*s+bob,9*s,'#facc15');}
  function plant(px,py,s){shadow(px,py+6,52*s);poly([[px-42*s,py-64*s],[px+42*s,py-64*s],[px+30*s,py],[px-30*s,py]],'#b45309');
    for(var i=0;i<7;i++){var a=-2.6+i*.43;x.strokeStyle='#16a34a';x.lineWidth=11*s;x.lineCap='round';x.beginPath();
      x.moveTo(px,py-62*s);x.quadraticCurveTo(px+Math.cos(a)*58*s,py-62*s+Math.sin(a)*80*s,px+Math.cos(a)*88*s,py-62*s+Math.sin(a)*112*s+26*s);x.stroke();}}
  var last=0;
  function frame(ts){requestAnimationFrame(frame);if(ts-last<33)return;last=ts;x.clearRect(0,0,1080,1920);x.save();x.translate(0,-346);x.scale(1,1.105);draw(ts/1000);x.restore();}
  requestAnimationFrame(frame);
})();
