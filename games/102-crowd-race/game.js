/* Crowd Race — viewers comment to join as runners on a vertical
   stadium track; gifts give boosts, jetpacks, karts and rockets.
   First three across the line take the podium. Bot runners fill
   the grid so a race always runs, even in an empty room. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '102-crowd-race',
    // Race structure (suggested defaults — not stated on the page).
    raceDistanceM: 100,           // metres to the finish banner
    baseSpeed: 14.2,              // TEST-SCALED m/s (real: ~1.2 for a
                                  // 60–120 s race over 100 m)
    skillSpread: 0.08,            // per-runner pace variance ±8% (seeded)
    maxRunners: 20,               // prompt suggested up to 20 visible
    botFill: 12,                  // bots pre-fill this many lanes;
                                  // viewers take over bot lanes
    joinWindowMs: 2400,           // TEST-SHORTENED (real: 30000 "type RUN")
    countdownMs: 1200,            // TEST-SHORTENED (real: 3000, 3-2-1-GO)
    ceremonyMs: 4200,             // TEST-SHORTENED (real: 15000 results)
    raceTimerMs: 16000,           // TEST-SHORTENED (real: 120000 = 2 min;
                                  // on expiry furthest runners podium)
    autoStart: true,              // unattended fallback: join window ->
                                  // countdown -> race -> results loops.
                                  // false = wait for streamer start.
    joinWord: '',                 // '' = any comment joins; set e.g.
                                  // 'run' to require that word
    podiumPlaces: 3,              // race ends when this many finish
    deadHeatMs: 100,              // finishes inside this window share
                                  // the place (shown as a dead heat)
    // Gift -> boost mapping (suggested defaults, not on the page).
    boostMult: 1.30,              // small gift: +30% speed burst
    jetpackMult: 1.45,            // medium gift: fly over the pack
    kartMult: 1.60,               // medium gift: +60% in a kart
    mediumGiftMode: 'alternate',  // prompt says "jetpack or kart":
                                  // default alternates per medium gift;
                                  // flip to 'jetpack' or 'kart' to fix it
    rocketMult: 2.00,             // large gift: +100% + trail
    boostMs: 2400,                // TEST-SHORTENED (real: 3000 small,
                                  // 5000 medium/large)
    maxActiveBoosts: 3,           // extras queue FIFO, never dropped
    giftGapMs: 200,               // gift bursts queued one per 200 ms
    // Likes / share / follow (suggested defaults).
    likesPerBoost: 50,            // 50 likes = +10% speed, batched
    likeBoostMult: 1.10,
    likeRatePerSec: 10,           // max likes counted per viewer per
                                  // second; excess trickles in, so a
                                  // like bot cannot teleport a runner
    followHeadStartM: 5,          // follow = join 5 m ahead
    rngSeed: 102,
    randomizeSeedOnLoad: false,
    leaderboardRows: 5,
    saveIntervalMs: 30000
  };
  var BOT_NAMES = ['Bot Dash', 'Bot Bolt', 'Bot Flo', 'Bot Jesse',
    'Bot Allyson', 'Bot Carl', 'Bot Shelly', 'Bot Noah', 'Bot Gail',
    'Bot Usain', 'Bot Marion', 'Bot Ato', 'Bot Yohan', 'Bot Tyson',
    'Bot Elaine', 'Bot Justin', 'Bot Shauna', 'Bot Andre',
    'Bot Veronica', 'Bot Donovan'];
  var KIT_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b',
    '#a855f7', '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#eab308',
    '#6366f1', '#14b8a6', '#f43f5e', '#0ea5e9', '#65a30d', '#d946ef',
    '#0891b2', '#ea580c', '#4f46e5', '#059669'];

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshState() {
    return {
      phase: 'join',              // join -> countdown -> race -> ceremony
      raceNumber: 1,
      runners: [],
      queue: [],
      pendingByName: {},
      headStartByName: {},
      likeBank: {},               // raw likes waiting to be counted
      likeProgress: {},           // counted likes toward next boost
      sponsors: {},
      wins: {},
      viewers: {},
      giftQueue: [],
      lastGiftAt: 0,
      mediumFlip: false,
      finishers: [],              // {name, place, atMs, deadHeat}
      phaseEndsAt: 0,
      raceStartedAt: 0,
      raceEndsAt: 0,
      paused: false,
      winner: null,
      lastOrderKey: '',
      lastEvent: null,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      racesRun: 0,
      rngState: SETTINGS.randomizeSeedOnLoad
        ? (Date.now() % 2147483647) : SETTINGS.rngSeed,
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var sponsorsBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var winsBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var distBar = TikLive.progressBar('📏 LEADER DISTANCE');
  var boostBar = TikLive.progressBar('🚀 LEADER BOOST');
  var $ = function (id) { return document.getElementById(id); };
  $('cr-feed').appendChild(feed.root);
  $('cr-sponsors').appendChild(sponsorsBoard.root);
  $('cr-wins').appendChild(winsBoard.root);
  $('cr-fuel-bar').appendChild(distBar.root);
  $('cr-boost-bar').appendChild(boostBar.root);
  var canvas = $('cr-canvas');
  var ctx = canvas.getContext('2d');
  var imgCache = {};

  // ------------------------------------------------------------ helpers
  function setMoment(t) { $('cr-moment').textContent = t; }
  function setStatus(t) { $('cr-status').textContent = t; }
  function now() { return Date.now(); }
  function rng() {
    state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
    var t = state.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rememberViewer(viewer) {
    state.viewers[viewer.name] = { name: viewer.name,
      photoUrl: viewer.photoUrl || '', color: TikLive.colorFor(viewer.name) };
    return state.viewers[viewer.name];
  }
  function burst(emoji) {
    var fx = $('cr-fx');
    for (var i = 0; i < 7; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'cr-burst';
          s.textContent = [emoji, '✨', '🎉'][i % 3];
          s.style.left = (10 + Math.random() * 80) + '%';
          s.style.top = (8 + Math.random() * 36) + '%';
          s.style.fontSize = (42 + Math.random() * 38) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 120);
      })(i);
    }
  }
  function runnerOf(name) {
    for (var i = 0; i < state.runners.length; i++) {
      if (state.runners[i].name === name && !state.runners[i].isBot) {
        return state.runners[i];
      }
    }
    return null;
  }
  function order() {
    return state.runners.slice().sort(function (a, b) {
      if (a.finishPlace && b.finishPlace) return a.finishPlace - b.finishPlace;
      if (a.finishPlace) return -1;
      if (b.finishPlace) return 1;
      return b.dist - a.dist;
    });
  }
  function boostMult(runner, t) {
    var m = 1;
    runner.boosts.forEach(function (b) { if (t < b.until) m *= b.mult; });
    return Math.min(3, m);
  }
  function activeKind(runner, t) {
    var kinds = ['rocket', 'kart', 'jetpack', 'boost', 'likes'];
    for (var i = 0; i < kinds.length; i++) {
      if (runner.boosts.some(function (b) {
        return t < b.until && b.kind === kinds[i];
      })) return kinds[i];
    }
    return null;
  }

  // ------------------------------------------------------------ race flow
  function makeRunner(name, isBot, slot) {
    return {
      name: name, isBot: !!isBot, slot: slot,
      color: KIT_COLORS[slot % KIT_COLORS.length],
      dist: 0,
      skill: 1 + (rng() * 2 - 1) * SETTINGS.skillSpread,
      boosts: [], pendingBoosts: [],
      finishPlace: 0, finishAtMs: 0, deadHeat: false,
      stride: rng() * Math.PI * 2
    };
  }
  function setupJoinWindow() {
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.comebackUsed = false; } // depth: DRAFT re-arms per race
    state.phase = 'join';
    state.winner = null;
    state.finishers = [];
    state.sponsors = {};
    state.lastOrderKey = '';
    var entrants = state.queue.splice(0, SETTINGS.maxRunners);
    Object.keys(state.pendingByName).forEach(function (n) {
      if (entrants.indexOf(n) === -1 && entrants.length < SETTINGS.maxRunners) {
        entrants.push(n);
      }
    });
    state.runners = [];
    var total = Math.min(SETTINGS.maxRunners,
      Math.max(SETTINGS.botFill, entrants.length));
    for (var s = 0; s < total; s++) {
      if (s < entrants.length) {
        var r = makeRunner(entrants[s], false, s);
        r.pendingBoosts = state.pendingByName[entrants[s]] || [];
        delete state.pendingByName[entrants[s]];
        if (state.headStartByName[entrants[s]]) {
          r.dist = SETTINGS.followHeadStartM;
          delete state.headStartByName[entrants[s]];
        }
        state.runners.push(r);
      } else {
        state.runners.push(makeRunner(BOT_NAMES[s % BOT_NAMES.length], true, s));
      }
    }
    state.phaseEndsAt = SETTINGS.autoStart ? now() + SETTINGS.joinWindowMs : Infinity;
    $('cr-ceremony').classList.add('hidden');
    $('cr-countdown').classList.add('hidden');
    feed.push({ viewer: null, text: '🏃 Race #' + state.raceNumber +
      ' join window open — comment to take a lane!' });
    setStatus('🏃 Join window open! Comment to join as a runner — ' +
      SETTINGS.raceDistanceM + ' m to the banner!');
    setMoment('💬 Comment = your runner on the track. Gifts make you fly!');
    renderAll();
  }
  function startCountdown() {
    if (state.phase !== 'join') return;
    state.phase = 'countdown';
    state.phaseEndsAt = now() + SETTINGS.countdownMs;
    $('cr-countdown').classList.remove('hidden');
    setStatus('🔫 On your marks… set…');
    TikLive.audio.beep(440, 160);
    renderAll();
  }
  function goRace() {
    if (state.phase !== 'countdown' && state.phase !== 'join') return;
    state.phase = 'race';
    state.raceStartedAt = now();
    state.raceEndsAt = now() + TikLive.roundSeconds(SETTINGS.raceTimerMs / 1000) * 1000 /*pass13 host round*/;
    var cd = $('cr-countdown');
    cd.textContent = 'GO!';
    setTimeout(function () { cd.classList.add('hidden'); }, 650);
    setStatus('🟢 GO! ' + SETTINGS.raceDistanceM +
      ' m — first ' + SETTINGS.podiumPlaces + ' take the podium!');
    setMoment('🏁 They\'re off! Small = boost · medium = jetpack/kart · large = rocket!');
    TikLive.audio.fanfare();
    burst('🟢');
    renderAll();
  }
  function recordFinish(runner, t) {
    var atMs = t - state.raceStartedAt;
    var earlier = state.finishers.filter(function (f) {
      return f.atMs < atMs - SETTINGS.deadHeatMs;
    }).length;
    var tied = state.finishers.some(function (f) {
      return Math.abs(f.atMs - atMs) <= SETTINGS.deadHeatMs;
    });
    runner.finishPlace = earlier + 1;
    runner.finishAtMs = atMs;
    runner.deadHeat = tied;
    if (tied) {
      state.finishers.forEach(function (f) {
        if (Math.abs(f.atMs - atMs) <= SETTINGS.deadHeatMs) f.deadHeat = true;
      });
    }
    state.finishers.push({ name: runner.name, place: runner.finishPlace,
      atMs: atMs, deadHeat: tied });
    feed.push({ viewer: state.viewers[runner.name] || null,
      text: '🏁 ' + runner.name + ' finishes P' + runner.finishPlace +
        (tied ? ' — DEAD HEAT!' : '') + ' (' + (atMs / 1000).toFixed(1) + 's)' });
    setMoment('🏁 ' + runner.name + ' P' + runner.finishPlace +
      (tied ? ' — dead heat!' : '!'));
    TikLive.audio.fanfare();
    burst('🏁');
  }
  function finishRace(reason) {
    if (state.phase !== 'race') return;
    var ord = order();
    var winner = ord[0];
    state.phase = 'ceremony';
    state.winner = winner.name;
    state.racesRun++;
    if (!winner.isBot) state.wins[winner.name] = (state.wins[winner.name] || 0) + 1;
    state.phaseEndsAt = now() + SETTINGS.ceremonyMs;
    var sponsors = Object.keys(state.sponsors).sort(function (a, b) {
      return state.sponsors[b] - state.sponsors[a];
    });
    var dnf = ord.slice(SETTINGS.podiumPlaces, SETTINGS.podiumPlaces + 3)
      .map(function (r) { return r.name; });
    $('cr-ceremony-title').textContent = '🏆 ' + winner.name + ' WINS!';
    $('cr-ceremony-face').innerHTML = state.viewers[winner.name]
      ? TikLive.avatarHTML(state.viewers[winner.name], 190) : '';
    $('cr-ceremony-sub').textContent =
      (reason === 'timer'
        ? '⏱️ Race timer expired — furthest runners take the podium. '
        : '🏁 Podium decided over ' + SETTINGS.raceDistanceM + ' m! ') +
      (state.finishers.some(function (f) { return f.deadHeat; })
        ? '📸 A dead heat shared a place! ' : '') +
      (sponsors.length ? 'Top sponsor: ' + sponsors[0] + ' (' +
        state.sponsors[sponsors[0]] + ' coins). ' : '') +
      (dnf.length ? 'Still on the results board: ' + dnf.join(', ') +
        ' — rejoin next race! ' : '') +
      'Race #' + (state.raceNumber + 1) + ' join window opens' +
      (state.queue.length ? ' — ' + state.queue.length + ' queued runner(s) in first!' : '!');
    var medals = ['🥇', '🥈', '🥉'];
    $('cr-ceremony-stand').innerHTML = ord.slice(0, 3).map(function (r, i) {
      var place = r.finishPlace || (i + 1);
      return '<div class="cr-stand' + (i === 0 ? ' first' : '') + '">' +
        '<span class="cr-stand-medal">' + (medals[place - 1] || '🏅') + '</span>' +
        (state.viewers[r.name] ? TikLive.avatarHTML(state.viewers[r.name], 60) : '') +
        '<span class="cr-stand-name">' + TikLive.escapeHtml(r.name) + '</span>' +
        '<span class="cr-stand-val">P' + place +
        (r.deadHeat ? ' (dead heat)' : '') + ' · ' +
        (r.finishAtMs ? (r.finishAtMs / 1000).toFixed(1) + 's'
          : Math.floor(r.dist) + ' m') + '</span></div>';
    }).join('');
    $('cr-ceremony').classList.remove('hidden');
    $('cr-last').innerHTML = (state.viewers[winner.name]
      ? TikLive.avatarHTML(state.viewers[winner.name], 52) : '') +
      '<span>🏆 <b>' + TikLive.escapeHtml(winner.name) + '</b> wins race #' +
      state.raceNumber + '!</span>';
    setMoment('🏆 ' + winner.name + ' is crowned!');
    feed.push({ viewer: null, text: '🏆 ' + winner.name +
      ' crowned in race #' + state.raceNumber + '.' });
    TikLive.audio.fanfare();
    burst('🏆');
    renderAll(); save();
  }

  // ------------------------------------------------------------ joining + boosts
  function claimRunner(viewer) {
    rememberViewer(viewer);
    var existing = runnerOf(viewer.name);
    if (existing) return existing;
    if (state.phase === 'ceremony') {
      if (state.queue.indexOf(viewer.name) === -1) state.queue.push(viewer.name);
      return null;
    }
    var bots = state.runners.filter(function (r) { return r.isBot && !r.finishPlace; });
    if (!bots.length) {
      if (state.runners.length < SETTINGS.maxRunners && state.phase !== 'race') {
        var fresh = makeRunner(viewer.name, false, state.runners.length);
        state.runners.push(fresh);
        return fresh;
      }
      if (state.queue.indexOf(viewer.name) === -1) state.queue.push(viewer.name);
      return null;
    }
    var target = state.phase === 'race'
      ? bots.sort(function (a, b) { return a.dist - b.dist; })[0]
      : bots[bots.length - 1];
    target.name = viewer.name;
    target.isBot = false;
    target.pendingBoosts = (state.pendingByName[viewer.name] || [])
      .concat(target.pendingBoosts);
    delete state.pendingByName[viewer.name];
    if (state.headStartByName[viewer.name] && state.phase !== 'race') {
      target.dist = Math.max(target.dist, SETTINGS.followHeadStartM);
      delete state.headStartByName[viewer.name];
    }
    var qi = state.queue.indexOf(viewer.name);
    if (qi !== -1) state.queue.splice(qi, 1);
    feed.push({ viewer: viewer, text: '🏃 joined the race in lane ' +
      (target.slot + 1) + '!' });
    setMoment('🏃 ' + viewer.name + ' is on the track!');
    TikLive.audio.pop();
    return target;
  }
  function queueBoost(name, kind) {
    var r = runnerOf(name);
    if (r) { r.pendingBoosts.push(kind); return; }
    if (!state.pendingByName[name]) state.pendingByName[name] = [];
    state.pendingByName[name].push(kind);
    if (state.queue.indexOf(name) === -1) state.queue.push(name);
  }
  function applyBoost(runner, kind, t) {
    var mult = kind === 'boost' ? SETTINGS.boostMult
      : kind === 'jetpack' ? SETTINGS.jetpackMult
      : kind === 'kart' ? SETTINGS.kartMult
      : kind === 'rocket' ? SETTINGS.rocketMult
      : SETTINGS.likeBoostMult;
    runner.boosts.push({ kind: kind, mult: mult, until: t + SETTINGS.boostMs });
    var label = { boost: '⚡ BOOST', jetpack: '🚀 JETPACK',
      kart: '🏎️ KART', rocket: '🚀 ROCKET', likes: '❤️ LIKE BOOST' }[kind];
    feed.push({ viewer: state.viewers[runner.name] || null,
      text: label + ' for ' + runner.name + ' (×' + mult.toFixed(2) + ')!' });
    if (kind === 'rocket') {
      setMoment('🚀 ' + runner.name + ' rockets up the track!');
      TikLive.audio.chaChing();
      burst('🚀');
    } else if (kind === 'jetpack') {
      setMoment('🚀 ' + runner.name + ' flies over the pack!');
      TikLive.audio.beep(880, 160);
    } else if (kind === 'kart') {
      setMoment('🏎️ ' + runner.name + ' hops in a kart!');
      TikLive.audio.beep(740, 160);
    } else {
      TikLive.audio.beep(660, 120);
    }
    state.lastEvent = { type: 'boost', kind: kind, name: runner.name };
  }
  function promoteBoosts(t) {
    state.runners.forEach(function (r) {
      r.boosts = r.boosts.filter(function (b) { return t < b.until; });
      while (r.pendingBoosts.length &&
             r.boosts.length < SETTINGS.maxActiveBoosts && !r.finishPlace) {
        applyBoost(r, r.pendingBoosts.shift(), t);
      }
    });
  }
  function mediumKind() {
    if (SETTINGS.mediumGiftMode === 'jetpack') return 'jetpack';
    if (SETTINGS.mediumGiftMode === 'kart') return 'kart';
    state.mediumFlip = !state.mediumFlip;
    return state.mediumFlip ? 'jetpack' : 'kart';
  }
  function processGiftQueue() {
    if (!state.giftQueue.length) return;
    var t = now();
    if (t - state.lastGiftAt < SETTINGS.giftGapMs) return;
    var ev = state.giftQueue.shift();
    state.lastGiftAt = t;
    var runner = claimRunner(ev.viewer);
    var kind = ev.tier === 'large' ? 'rocket'
      : ev.tier === 'medium' ? mediumKind() : 'boost';
    if (runner) runner.pendingBoosts.push(kind);
    else queueBoost(ev.viewer.name, kind);
    feed.push({ viewer: ev.viewer, text: '🎁 ' + ev.coins + ' coins → ' +
      kind.toUpperCase() + (runner ? '' : ' banked for next race') });
    TikLive.audio.chaChing();
    renderAll();
  }

  /* ---- DEPTH PASS (bespoke crowd-race; race loop unchanged):
     Crowd Roar charge — likes (+1 per 10), plain chat (+3, 5s
     per-viewer gate) and SURGE pumps (+6, 5s) raise it, gifts
     (+6/+10/+14 by tier), shares and follows (+5) too; at 60-99
     SURGE claims it: the claimer takes a lane (or queues), lunges
     +6 m (capped at 95 m, never stealing the finish) and banks a
     boost. At 100 unspent a STAMPEDE: the leading unfinished
     runner is knocked back 8 m (floored at 0 m) — finishers,
     places and wins are never taken. SPIKES vs SLIPSTREAM tactic
     vote, first to 3 distinct, switchable, 45s (spikes: every
     runner x1.15; slipstream: leader x0.95 into the headwind,
     chasers x1.25 at 5 m+ back, x1.10 close in). BANANA PEEL
     hazard: 3 distinct viewers chanting PEEL (or the periodic
     armed peel drop, racing with a human on track) vs SWEEP x3
     distinct in 8s (+10 roar) or the leader slips -6 m (floored
     at 0 m) and roar -15. DRAFT x3 comeback: once per race, when
     the leader is 35 m+ out and the worst-placed human trails by
     10 m+, DRAFT x3 distinct drafts them +12 m (capped 95 m)
     plus a boost — re-armed every join window. A GOLDEN BATON to
     claim (BATON: shield vs the next stampede/peel slip, claimer
     takes a lane, +4 m capped 95 m, banks a boost) every 5 gifts.
     Track Crew XP ranks persisted in localStorage. All depth
     words exact-match (case-insensitive) and are intercepted
     BEFORE the any-comment join path, so a depth word never joins
     or queues by itself (only a successful SURGE/BATON benefit
     takes a lane); inactive SWEEP/DRAFT/BATON are no-ops with
     no XP. ---- */
  var CREW_KEY = TikLive.roomKey('102-crowd-race-crew');
  var D = { charge: 0, surgeClaims: 0, overflows: 0, overflowUntil: 0,
    spikesVotes: 0, slipVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, sweep: null,
    sweepWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    goldenPending: 0, batonClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    fans: {}, rankUps: 0, chatAt: {}, surgeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans = savedCrew; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Track Fan', 'Lane Caller', 'Pace Setter', 'Stadium Star', 'Crowd Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the track crew.' }); }
    saveCrew();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  // Depth tactic deltas applied to the real runner speeds.
  function depthDelta() {
    var d = { spikesMult: 1, leaderMult: 1, chaserMult: 1, closeMult: 1 };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'spikes') d.spikesMult = 1.15;
    else if (D.mode === 'slipstream') {
      d.leaderMult = 0.95; d.chaserMult = 1.25; d.closeMult = 1.10;
    }
    return d;
  }
  function depthMult(runner) {
    var d = depthDelta();
    if (d.spikesMult !== 1) return d.spikesMult;
    if (!D.mode || Date.now() >= D.modeUntil) return 1;
    var ord = order();
    if (!ord.length || ord[0] === runner) return d.leaderMult;
    return (ord[0].dist - runner.dist >= 5) ? d.chaserMult : d.closeMult;
  }
  function leadingUnfinished() {
    var ord = order();
    for (var i = 0; i < ord.length; i++) if (!ord[i].finishPlace) return ord[i];
    return null;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '🏅 The golden baton shields the pack from the ' + reason + '.' });
    renderDepth();
    return true;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '📣💨 Crowd roar hit 100 unspent — STAMPEDE!' });
      if (!consumeShield('stampede')) {
        var lead = leadingUnfinished();
        if (lead) lead.dist = Math.max(0, lead.dist - 8);
        setMoment('🐂 STAMPEDE! Leader knocked back 8 m — claim SURGE at 60-99!');
        feed.push({ viewer: null, text: '🐂 Stampede: leading runner -8 m (floored at 0 m); finishers and wins safe.' });
        TikLive.audio.sad();
        renderAll();
      }
    } else D.charge += n;
    renderDepth();
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback || D.comebackUsed) return;
    if (state.phase !== 'race') return;
    var ord = order();
    if (!ord.length || ord[0].dist < 35) return;
    var worst = null;
    ord.forEach(function (r) {
      if (!r.isBot && !r.finishPlace && (!worst || r.dist < worst.dist)) worst = r;
    });
    if (!worst || ord[0].dist - worst.dist < 10) return;
    D.comeback = { by: {}, count: 0, voters: [], target: worst.name };
    feed.push({ viewer: null, text: '💨 ' + worst.name +
      ' is trailing the pack — chat comeback: DRAFT x3 to draft them back in!' });
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.sweep = { by: {}, count: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    setMoment('🍌 BANANA PEELS on the track! Chat SWEEP x3 in 8s!');
    feed.push({ viewer: null, text: '🍌 BANANA PEELS' +
      (caller ? ' (thrown in by ' + caller + ')' : '') +
      ' — chat: SWEEP x3 in 8s or the leader slips!' });
    renderDepth();
  }
  function hazardBite() {
    D.sweep = null; D.hazardWins++;
    if (consumeShield('banana peel slip')) return;
    D.charge = Math.max(0, D.charge - 15);
    var lead = leadingUnfinished();
    if (lead) lead.dist = Math.max(0, lead.dist - 6);
    setMoment('🍌 The leader slips on a peel — back 6 m, roar -15!');
    feed.push({ viewer: null, text: '🍌 Peel slip: leader -6 m (floored at 0 m), crowd roar -15 (finishers and wins safe).' });
    TikLive.audio.sad();
    renderAll();
  }
  function resetDepthAll() {
    D.charge = 0; D.surgeClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.spikesVotes = 0; D.slipVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.sweep = null;
    D.sweepWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.goldenPending = 0; D.batonClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0;
    D.fans = {}; D.rankUps = 0; D.chatAt = {}; D.surgeAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { roar: document.getElementById('d-roar'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.roar, '🐂 STAMPEDE!', 'd-bad');
    else set(dEls.roar, D.charge >= 60 ? '📣 SURGE ' + D.charge + '!' : '📣 roar ' + D.charge + '/60',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, '👟SPIKES ' + D.spikesVotes + '·💨SLIP ' + D.slipVotes +
      (D.mode === 'spikes' ? ' 👟' : D.mode === 'slipstream' ? ' 💨' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🧹 SWEEP ' + (D.sweep ? D.sweep.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context,
      '💨 DRAFT ' + D.comeback.target.slice(0, 8) + ' ' + D.comeback.count + '/3', 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🍌 PEEL ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🏅 BATON ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🏅 golden shield up', 'd-ready');
    else set(dEls.context, '🏅 baton ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Track XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    rememberViewer(ev.viewer);
    if (word === 'SURGE') {
      if (D.charge >= 60) {
        D.charge = 0; D.surgeClaims++; awardXP(ev.viewer, 10);
        var runner = claimRunner(ev.viewer);
        if (runner && !runner.finishPlace) {
          runner.dist = Math.min(95, runner.dist + 6);
          runner.pendingBoosts.push('boost');
        } else if (!runner) queueBoost(name, 'boost');
        burst('📣');
        feed.push({ viewer: null, text: '📣 SURGE! ' + name +
          ' claims the crowd roar — lunges +6 m with a boost banked!' });
        setMoment('📣 SURGE! ' + name + ' rides the crowd roar!');
        TikLive.audio.fanfare();
        renderAll();
      } else if (Date.now() - (D.surgeAt[name] || 0) >= 5000) {
        D.surgeAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '📣 roars the crowd up — ' +
          (D.charge + 6) + '/60 (SURGE claims at 60-99).' });
        addCharge(6);
      }
    } else if (word === 'SPIKES' || word === 'SLIPSTREAM') {
      var vside = word === 'SPIKES' ? 'spikes' : 'slipstream';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'spikes') D.spikesVotes--; else if (prev === 'slipstream') D.slipVotes--;
        D.voters[name] = vside;
        if (vside === 'spikes') D.spikesVotes++; else D.slipVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (vside === 'spikes' ? '👟 SPIKES' : '💨 SLIPSTREAM') +
          ' — SPIKES ' + D.spikesVotes + ' · SLIPSTREAM ' + D.slipVotes +
          ' (first to 3 sets the tactic).' });
        if (D.spikesVotes >= 3 || D.slipVotes >= 3) {
          D.mode = D.spikesVotes >= 3 ? 'spikes' : 'slipstream';
          D.modeUntil = Date.now() + 45000;
          D.spikesVotes = 0; D.slipVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'spikes'
            ? '👟 SPIKES for 45s — every runner digs in x1.15!'
            : '💨 SLIPSTREAM for 45s — leader into the headwind x0.95, chasers draft x1.25!' });
          renderAll();
        }
      }
    } else if (word === 'PEEL') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🍌 the marshals hold — no peels right now.' });
      else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else feed.push({ viewer: ev.viewer, text: '🍌 PEEL ' + D.chantVotes +
          '/3 — peels arc toward the track…' });
      }
    } else if (word === 'SWEEP') {
      if (Date.now() < D.hazardUntil && D.sweep && !D.sweep.by[name]) {
        D.sweep.by[name] = 1; D.sweep.count++;
        awardXP(ev.viewer, 5);
        if (D.sweep.count >= 3) {
          D.hazardUntil = 0; D.sweep = null; D.sweepWins++;
          setMoment('🧹 SWEEP — marshals clear every peel!');
          feed.push({ viewer: null, text: '🧹 SWEEP — chat clears the track, +10 crowd roar.' });
          addCharge(10);
        } else feed.push({ viewer: ev.viewer, text: '🧹 SWEEP ' + D.sweep.count + '/3 — clear those peels!' });
      }
    } else if (word === 'DRAFT') {
      if (D.comeback && state.phase === 'race' && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var voters = D.comeback.voters, targetName = D.comeback.target;
          D.comeback = null; D.comebackUsed = true; D.comebackWins++;
          var target = runnerOf(targetName);
          if (target && !target.finishPlace) {
            target.dist = Math.min(95, target.dist + 12);
            target.pendingBoosts.push('boost');
          }
          burst('💨');
          feed.push({ viewer: null, text: '💨 DRAFT — chat comeback! ' +
            voters.join(', ') + ' draft ' + targetName + ' +12 m with a boost!' });
          setMoment('💨 DRAFT! ' + targetName + ' is pulled back into the race!');
          TikLive.audio.fanfare();
          renderAll();
        } else feed.push({ viewer: ev.viewer, text: '💨 DRAFT ' + D.comeback.count + '/3 — pull them back…' });
      }
    } else if (word === 'BATON') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.batonClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var brunner = claimRunner(ev.viewer);
        if (brunner && !brunner.finishPlace) {
          brunner.dist = Math.min(95, brunner.dist + 4);
          brunner.pendingBoosts.push('boost');
        } else if (!brunner) queueBoost(name, 'boost');
        burst('🏅');
        feed.push({ viewer: null, text: '🏅 ' + name +
          ' claims the GOLDEN BATON — +4 m, a boost banked, and its shine shields the pack from the next stampede or peel slip.' });
        setMoment('🏅 GOLDEN BATON! ' + name + ' takes the golden baton!');
        TikLive.audio.fanfare();
        renderAll();
      }
    }
    renderDepth();
  }
  function depthGift(ev, tier) {
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '🏅 A GOLDEN BATON glints trackside — chat: BATON to claim it!' });
    }
    awardXP(ev.viewer, tier === 'small' ? 5 : tier === 'medium' ? 8 : 20);
    addCharge(tier === 'small' ? 6 : tier === 'medium' ? 10 : 14);
    checkComeback();
  }
  renderDepth();
  // depth: periodic peel drop, hazard expiry, tactic expiry, comeback watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var t = Date.now();
    if (state.phase === 'race' &&
        state.runners.some(function (r) { return !r.isBot; }) &&
        t >= D.nextHazardAt && t >= D.hazardUntil && t - D.lastHazardAt >= 20000) startHazard(null);
    if (D.sweep && t >= D.hazardUntil) hazardBite();
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 200);

  // ------------------------------------------------------------ rendering
  function renderHud() {
    var ord = order();
    var leader = ord[0];
    $('cr-dist').textContent = leader
      ? Math.min(SETTINGS.raceDistanceM, Math.floor(leader.dist)) + ' / ' +
        SETTINGS.raceDistanceM + ' m' : '0 m';
    $('cr-leader').textContent = leader ? leader.name : '—';
    var secs = state.phase === 'race'
      ? Math.max(0, Math.floor((now() - state.raceStartedAt) / 1000)) : 0;
    $('cr-timer').textContent = Math.floor(secs / 60) + ':' +
      ('0' + (secs % 60)).slice(-2);
    var humans = state.runners.filter(function (r) { return !r.isBot; }).length;
    $('cr-grid-count').textContent = humans + ' + ' +
      (state.runners.length - humans) + ' bots';
    if (leader) {
      distBar.set(Math.min(SETTINGS.raceDistanceM, Math.floor(leader.dist)),
        SETTINGS.raceDistanceM);
      distBar.setLabel('📏 ' + leader.name + ' — ' +
        Math.max(0, SETTINGS.raceDistanceM - Math.floor(leader.dist)) +
        ' m to go');
      var t = now();
      var active = leader.boosts.filter(function (b) { return t < b.until; }).length;
      boostBar.set(active, SETTINGS.maxActiveBoosts);
      boostBar.setLabel('🚀 ' + leader.name + ' BOOST ×' +
        boostMult(leader, t).toFixed(2) +
        (leader.pendingBoosts.length
          ? ' (+' + leader.pendingBoosts.length + ' queued)' : ''));
    }
    var banner = $('cr-banner');
    banner.className = state.phase === 'race' ? 'race'
      : state.phase === 'ceremony' ? 'ceremony' : '';
    banner.textContent = state.paused ? '⏸️ PAUSED — streamer hold'
      : state.phase === 'join'
        ? '💬 COMMENT TO JOIN — race #' + state.raceNumber + '!'
      : state.phase === 'countdown' ? '🔫 ON YOUR MARKS…'
      : state.phase === 'race'
        ? '🏁 ' + (leader ? leader.name : '') + ' leads — ' +
          state.finishers.length + '/' + SETTINGS.podiumPlaces + ' finished!'
      : '🏆 ' + (state.winner || '') + ' WINS RACE #' + state.raceNumber + '!';
    var t2 = now();
    var icons = { rocket: ' 🚀', kart: ' 🏎️', jetpack: ' 🪽',
      boost: ' ⚡', likes: ' ❤️' };
    var html = '<div class="cr-tower-title">🏃 POSITIONS</div>';
    ord.slice(0, 10).forEach(function (r, i) {
      var kind = activeKind(r, t2);
      html += '<div class="cr-tower-row' + (i === 0 ? ' leader' : '') + '">' +
        '<span class="cr-tower-pos">P' + (i + 1) + '</span>' +
        TikLive.avatarHTML(state.viewers[r.name] ||
          { name: r.name, photoUrl: '' }, 34) +
        '<span class="cr-tower-name">' + TikLive.escapeHtml(r.name) +
        (kind ? icons[kind] : '') + '</span>' +
        '<span class="cr-tower-gap">' +
        (r.finishPlace ? '🏁 P' + r.finishPlace
          : Math.floor(r.dist) + 'm') + '</span></div>';
    });
    $('cr-tower').innerHTML = html;
  }
  function renderBoards() {
    function rows(table) {
      return Object.keys(table).map(function (n) {
        return { name: n, photoUrl: state.viewers[n] ? state.viewers[n].photoUrl : '',
          value: table[n], color: TikLive.colorFor(n) };
      }).sort(function (a, b) { return b.value - a.value; })
        .slice(0, SETTINGS.leaderboardRows);
    }
    sponsorsBoard.render(rows(state.sponsors));
    winsBoard.render(rows(state.wins));
  }
  function renderAll() { renderHud(); renderBoards(); draw(); }

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  var crParts = [], crPrevEvent = null, crFloat = null;
  var CR_SKINS = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#ffdbac', '#a0663a'];
  var CR_HAIR = ['#1f2937', '#78350f', '#b45309', '#111827', '#6d28d9', '#0e7490', '#be123c', '#d6d3d1'];
  var CR_CONF = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#facc15', '#ffffff'];
  function crHash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function crShade(hex, f) {
    var n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return hex;
    return 'rgb(' + Math.min(255, Math.round(((n >> 16) & 255) * f)) + ',' + Math.min(255, Math.round(((n >> 8) & 255) * f)) + ',' + Math.min(255, Math.round((n & 255) * f)) + ')';
  }
  function crRR(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function crCirc(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function crEll(x, y, rx, ry, c, rot) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, 7); ctx.fill(); }
  function crLine(x1, y1, x2, y2, c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function crPoly(pts, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fill(); }
  function crPill(cx, cy, text, font, bg, fg) {
    ctx.font = font; var w = ctx.measureText(text).width + 30;
    crRR(cx - w / 2, cy - 19, w, 38, 19); ctx.fillStyle = bg; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = fg; ctx.fillText(text, cx, cy + 1);
    return w;
  }
  function crFace(x, y, r, skin, mood, t, seed) {
    crCirc(x - r, y + r * 0.08, r * 0.23, skin); crCirc(x + r, y + r * 0.08, r * 0.23, skin);
    crCirc(x, y, r, skin);
    crEll(x - r * 0.56, y + r * 0.44, r * 0.25, r * 0.15, 'rgba(244,114,182,.45)');
    crEll(x + r * 0.56, y + r * 0.44, r * 0.25, r * 0.15, 'rgba(244,114,182,.45)');
    var blink = ((t + seed * 0.43) % 2.9) < 0.11;
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = Math.max(2.4, r * 0.1); ctx.lineCap = 'round';
    if (mood === 'cheer' || blink) {
      [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(x + s * r * 0.37, y - r * 0.02, r * 0.2, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); });
    } else if (mood === 'focus') {
      [-1, 1].forEach(function (s) {
        crCirc(x + s * r * 0.37, y - r * 0.1, r * 0.13, '#1f2937');
        crCirc(x + s * r * 0.41, y - r * 0.15, r * 0.045, '#fff');
        crLine(x + s * r * 0.58, y - r * 0.42, x + s * r * 0.18, y - r * 0.3, '#1f2937', Math.max(2.6, r * 0.11));
      });
    } else {
      crCirc(x - r * 0.37, y - r * 0.12, r * 0.125, '#1f2937'); crCirc(x + r * 0.37, y - r * 0.12, r * 0.125, '#1f2937');
      crCirc(x - r * 0.33, y - r * 0.17, r * 0.042, '#fff'); crCirc(x + r * 0.41, y - r * 0.17, r * 0.042, '#fff');
    }
    crEll(x, y + r * 0.15, r * 0.09, r * 0.13, crShade(skin, 0.85));
    ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = Math.max(2.4, r * 0.1);
    if (mood === 'cheer') {
      ctx.fillStyle = '#7c2d12'; ctx.beginPath(); ctx.arc(x, y + r * 0.34, r * 0.35, 0.08 * Math.PI, 0.92 * Math.PI); ctx.closePath(); ctx.fill();
      crEll(x, y + r * 0.57, r * 0.18, r * 0.1, '#f472b6');
      ctx.fillStyle = '#fff'; ctx.fillRect(x - r * 0.3, y + r * 0.34, r * 0.6, r * 0.13);
    } else if (mood === 'focus') {
      crEll(x, y + r * 0.52, r * 0.16, r * 0.2, '#7c2d12');
    } else {
      ctx.beginPath(); ctx.arc(x, y + r * 0.3, r * 0.33, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    }
  }
  function crHair(x, y, r, hair, seed) {
    var style = seed % 5; ctx.fillStyle = hair;
    if (style === 0) { ctx.beginPath(); ctx.arc(x, y - r * 0.34, r * 1.0, Math.PI * 0.94, Math.PI * 2.06); ctx.closePath(); ctx.fill(); }
    else if (style === 1) {
      ctx.beginPath(); ctx.arc(x, y - r * 0.42, r * 0.9, Math.PI, 0); ctx.closePath(); ctx.fill();
      for (var i = -2; i <= 2; i++) crPoly([[x + i * r * 0.34 - r * 0.16, y - r * 0.8], [x + i * r * 0.34 + r * 0.05, y - r * 1.34], [x + i * r * 0.34 + r * 0.2, y - r * 0.74]], hair);
    } else if (style === 2) {
      crEll(x - r * 1.02, y + r * 0.4, r * 0.34, r * 1.0, hair); crEll(x + r * 1.02, y + r * 0.4, r * 0.34, r * 1.0, hair);
      ctx.beginPath(); ctx.arc(x, y - r * 0.38, r * 1.02, Math.PI * 0.92, Math.PI * 2.08); ctx.closePath(); ctx.fill();
      crCirc(x + r * 0.72, y - r * 0.86, r * 0.19, '#facc15');
    } else if (style === 3) {
      for (var j = 0; j < 7; j++) crCirc(x - r * 0.78 + j * r * 0.26, y - r * (0.78 + (j % 2) * 0.22), r * 0.34, hair);
    } else {
      ctx.beginPath(); ctx.arc(x, y - r * 0.4, r * 0.98, Math.PI * 0.98, Math.PI * 2.02); ctx.closePath(); ctx.fill();
      crRR(x - r * 1.0, y - r * 0.66, r * 2.0, r * 0.3, r * 0.14); ctx.fillStyle = '#334155'; ctx.fill();
      crCirc(x, y - r * 0.51, r * 0.13, '#facc15');
    }
  }
  function crCrowd(x, y, w, rows, t, s) {
    for (var r = 0; r < rows; r++) {
      for (var i = 0; i < Math.floor(w / (26 * s)); i++) {
        var seed = crHash('c' + r + '-' + i);
        var cx2 = x + 14 * s + i * 26 * s, cy2 = y + r * 30 * s + Math.abs(Math.sin(t * 5 + i * 0.7 + r)) * -4 * s;
        var col = KIT_COLORS[seed % KIT_COLORS.length];
        if ((seed >>> 4) % 3 === 0) { crLine(cx2 - 6 * s, cy2 + 8 * s, cx2 - 11 * s, cy2 - 8 * s, col, 4 * s); crLine(cx2 + 6 * s, cy2 + 8 * s, cx2 + 11 * s, cy2 - 8 * s, col, 4 * s); }
        crRR(cx2 - 8 * s, cy2 + 5 * s, 16 * s, 15 * s, 5 * s); ctx.fillStyle = col; ctx.fill();
        crCirc(cx2, cy2, 7.5 * s, CR_SKINS[seed % CR_SKINS.length]);
        ctx.fillStyle = CR_HAIR[(seed >>> 3) % CR_HAIR.length];
        ctx.beginPath(); ctx.arc(cx2, cy2 - 2 * s, 7.5 * s, Math.PI, 0); ctx.closePath(); ctx.fill();
      }
    }
  }
  function crTree(x, y, s, t, seed) {
    crEll(x, y + 4, 30 * s, 8 * s, 'rgba(0,0,0,.3)');
    crLine(x, y, x + Math.sin(t * 1.4 + seed) * 3 * s, y - 34 * s, '#5b3a1e', 9 * s);
    var sway = Math.sin(t * 1.4 + seed) * 4 * s;
    [[0, -62, 34], [-26, -44, 25], [26, -44, 25], [0, -38, 28]].forEach(function (p, i) {
      crCirc(x + p[0] * s + sway, y + p[1] * s, p[2] * s, ['#15803d', '#16a34a', '#22c55e', '#14532d'][i]);
    });
    crCirc(x - 12 * s + sway, y - 66 * s, 6 * s, 'rgba(255,255,255,.25)');
  }
  function crFlag(x, y, s, color, t, seed) {
    crLine(x, y, x, y - 74 * s, '#e5e7eb', 4 * s);
    var wv = Math.sin(t * 6 + seed) * 5 * s;
    crPoly([[x, y - 74 * s], [x + 44 * s, y - 66 * s + wv], [x, y - 52 * s]], color);
    crPoly([[x, y - 66 * s], [x + 30 * s, y - 61 * s + wv * 0.7], [x, y - 56 * s]], 'rgba(255,255,255,.85)');
  }
  function crConfetti(t, n, top, bottom) {
    for (var i = 0; i < n; i++) {
      var seed = crHash('conf' + i);
      var x = (seed * 37 % 1032) + Math.sin(t * 2 + i) * 16;
      var y = top + ((seed * 53 + t * (70 + seed % 70)) % (bottom - top));
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (2 + seed % 3) + i);
      ctx.fillStyle = CR_CONF[i % CR_CONF.length];
      if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill(); }
      else ctx.fillRect(-7, -3, 14, 6);
      ctx.restore();
    }
  }
  function crSpawnParts(x, y, n, colors) {
    for (var i = 0; i < n; i++) crParts.push({
      x: x, y: y, vx: (Math.random() - 0.5) * 190, vy: -Math.random() * 190 - 30,
      life: 1, decay: 0.014 + Math.random() * 0.016, c: colors[i % colors.length],
      s: 5 + Math.random() * 8, rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.4
    });
    if (crParts.length > 420) crParts.splice(0, crParts.length - 420);
  }
  function crDrawParts() {
    for (var i = crParts.length - 1; i >= 0; i--) {
      var p = crParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += 330 / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { crParts.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.7);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Athlete in kit. pose: run|cheer|clap|idle|stretch|trophy
  // opts: number (bib), medal, kind (jetpack|rocket|kart rig), stride
  function crPerson(x, feetY, h, name, kit, pose, t, opts) {
    opts = opts || {};
    var seed = crHash(name), skin = CR_SKINS[seed % CR_SKINS.length], hair = CR_HAIR[(seed >>> 3) % CR_HAIR.length];
    var kitD = crShade(kit, 0.55), shorts = ['#111827', '#1e3a5f', '#3b2f2f', '#134e4a'][(seed >>> 7) % 4];
    var phase = t * 11 + (opts.stride || seed);
    var bob = pose === 'run' ? Math.abs(Math.sin(phase)) * h * 0.05
      : pose === 'cheer' || pose === 'trophy' ? Math.abs(Math.sin(t * 7 + seed)) * h * 0.045
      : pose === 'clap' ? Math.abs(Math.sin(t * 9 + seed)) * h * 0.02
      : Math.sin(t * 2.4 + seed) * h * 0.01;
    var flying = opts.kind === 'jetpack' || opts.kind === 'rocket';
    crEll(x, feetY + 5, h * (flying ? 0.24 : 0.3), h * 0.045, 'rgba(0,0,0,.45)');
    ctx.save(); ctx.translate(x, feetY - bob - (flying ? h * 0.14 : 0));
    if (pose === 'run') ctx.rotate(Math.sin(phase) * 0.045);
    var hipY = -h * 0.46, shY = -h * 0.78, headR = h * 0.115, headY = -h * 0.9;
    // Rigs behind the body: jetpack tanks / rocket.
    if (opts.kind === 'jetpack') {
      [-1, 1].forEach(function (s) {
        var tg2 = ctx.createLinearGradient(s * h * 0.24, shY, s * h * 0.34, hipY);
        tg2.addColorStop(0, '#e2e8f0'); tg2.addColorStop(0.5, '#94a3b8'); tg2.addColorStop(1, '#475569');
        crRR(s > 0 ? h * 0.2 : -h * 0.33, shY - h * 0.04, h * 0.13, h * 0.34, h * 0.06);
        ctx.fillStyle = tg2; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
        crCirc(s * h * 0.265, shY - h * 0.05, h * 0.045, '#dc2626');
        var fl = h * (0.2 + 0.07 * Math.sin(t * 34 + s * 2 + seed));
        var fg = ctx.createLinearGradient(0, hipY, 0, hipY + fl);
        fg.addColorStop(0, '#e0faff'); fg.addColorStop(0.4, '#facc15'); fg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = fg; ctx.beginPath();
        ctx.moveTo(s * h * 0.265 - h * 0.05, hipY + h * 0.02);
        ctx.quadraticCurveTo(s * h * 0.265, hipY + fl, s * h * 0.265 + h * 0.05, hipY + h * 0.02);
        ctx.closePath(); ctx.fill();
      });
    } else if (opts.kind === 'rocket') {
      var rg = ctx.createLinearGradient(-h * 0.3, 0, -h * 0.12, 0);
      rg.addColorStop(0, '#cbd5e1'); rg.addColorStop(0.55, '#f8fafc'); rg.addColorStop(1, '#94a3b8');
      crPoly([[-h * 0.21, -h * 1.12], [-h * 0.31, -h * 0.82], [-h * 0.29, -h * 0.3], [-h * 0.13, -h * 0.3], [-h * 0.11, -h * 0.82]], rg);
      crPoly([[-h * 0.21, -h * 1.12], [-h * 0.28, -h * 0.9], [-h * 0.14, -h * 0.9]], '#dc2626');
      crCirc(-h * 0.21, -h * 0.68, h * 0.055, '#38bdf8');
      ctx.beginPath(); ctx.arc(-h * 0.21, -h * 0.68, h * 0.055, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = '#475569'; ctx.stroke();
      crPoly([[-h * 0.3, -h * 0.42], [-h * 0.42, -h * 0.18], [-h * 0.29, -h * 0.24]], '#dc2626');
      crPoly([[-h * 0.12, -h * 0.42], [-h * 0.02, -h * 0.18], [-h * 0.13, -h * 0.24]], '#dc2626');
      var rfl = h * (0.3 + 0.1 * Math.sin(t * 36 + seed));
      var rfg = ctx.createLinearGradient(0, -h * 0.28, 0, -h * 0.28 + rfl);
      rfg.addColorStop(0, '#e0faff'); rfg.addColorStop(0.35, '#facc15'); rfg.addColorStop(0.7, '#f97316'); rfg.addColorStop(1, 'rgba(220,38,38,0)');
      ctx.fillStyle = rfg; ctx.beginPath();
      ctx.moveTo(-h * 0.29, -h * 0.28); ctx.quadraticCurveTo(-h * 0.21, -h * 0.28 + rfl, -h * 0.13, -h * 0.28);
      ctx.closePath(); ctx.fill();
    }
    // Legs: skin, socks, kit shoes. Run cycle lifts alternate feet.
    [-1, 1].forEach(function (s) {
      var fx, fy, kx, ky;
      if (pose === 'run') {
        var sw = Math.sin(phase + (s > 0 ? 0 : Math.PI));
        fx = s * h * 0.13 + sw * h * 0.05;
        fy = -Math.max(0, sw) * h * 0.17;
        kx = s * h * 0.12 + Math.max(0, sw) * h * 0.1;
        ky = (hipY + fy) / 2 - Math.max(0, sw) * h * 0.04;
      } else if (pose === 'cheer' || pose === 'trophy') {
        fx = s * h * 0.2; fy = -Math.max(0, Math.sin(t * 7 + seed + s)) * h * 0.05;
        kx = s * h * 0.13; ky = (hipY + fy) / 2;
      } else if (pose === 'stretch' && s === 1) {
        fx = h * 0.3; fy = -h * 0.02; kx = h * 0.22; ky = hipY + h * 0.16;
      } else {
        fx = s * h * 0.15; fy = 0; kx = s * h * 0.12; ky = hipY / 2;
      }
      if (opts.kind === 'kart') { // seated: thighs forward, shins down to pedals
        kx = s * h * 0.17; ky = hipY + h * 0.1; fx = s * h * 0.15; fy = -h * 0.06;
      }
      crLine(s * h * 0.09, hipY, kx, ky, skin, h * 0.085);
      crLine(kx, ky, fx, fy - h * 0.04, skin, h * 0.07);
      crLine(fx, fy - h * 0.1, fx, fy - h * 0.035, '#ffffff', h * 0.055); // sock
      crEll(fx + h * 0.04, fy - h * 0.018, h * 0.09, h * 0.036, kit);
      crLine(fx - h * 0.04, fy - h * 0.05, fx + h * 0.12, fy - h * 0.05, '#ffffff', h * 0.02);
      crEll(fx + h * 0.04, fy - h * 0.004, h * 0.09, h * 0.014, '#f8fafc');
    });
    // Shorts + singlet with bib number.
    crPoly([[-h * 0.19, hipY - h * 0.05], [h * 0.19, hipY - h * 0.05], [h * 0.17, hipY + h * 0.1], [h * 0.03, hipY + h * 0.1], [0, hipY + h * 0.03], [-h * 0.03, hipY + h * 0.1], [-h * 0.17, hipY + h * 0.1]], shorts);
    crLine(-h * 0.18, hipY + h * 0.08, -h * 0.04, hipY + h * 0.08, kit, h * 0.025);
    crLine(h * 0.04, hipY + h * 0.08, h * 0.18, hipY + h * 0.08, kit, h * 0.025);
    var tg = ctx.createLinearGradient(0, shY, 0, hipY);
    tg.addColorStop(0, kit); tg.addColorStop(1, kitD);
    crPoly([[-h * 0.2, shY], [h * 0.2, shY], [h * 0.175, hipY - h * 0.02], [-h * 0.175, hipY - h * 0.02]], tg);
    crPoly([[-h * 0.2, shY], [-h * 0.1, shY], [-h * 0.13, hipY - h * 0.02], [-h * 0.175, hipY - h * 0.02]], 'rgba(255,255,255,.35)');
    crRR(-h * 0.11, shY + h * 0.12, h * 0.22, h * 0.17, h * 0.02);
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = '900 ' + Math.round(h * 0.13) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.number || ''), 0, shY + h * 0.205);
    if (opts.kind === 'jetpack' || opts.kind === 'rocket') {
      crLine(-h * 0.14, shY + h * 0.03, h * 0.12, hipY - h * 0.06, '#334155', h * 0.04);
      crLine(h * 0.14, shY + h * 0.03, -h * 0.12, hipY - h * 0.06, '#334155', h * 0.04);
    }
    if (opts.medal) {
      crLine(-h * 0.07, shY + h * 0.02, 0, shY + h * 0.3, '#2563eb', h * 0.03);
      crLine(h * 0.07, shY + h * 0.02, 0, shY + h * 0.3, '#dc2626', h * 0.03);
      crCirc(0, shY + h * 0.34, h * 0.045, opts.medal);
      crCirc(0, shY + h * 0.34, h * 0.028, 'rgba(255,255,255,.55)');
    }
    // Arms: skin with kit shoulder caps.
    var hands = [];
    [-1, 1].forEach(function (s) {
      var hx, hy, ex, ey;
      if (pose === 'cheer' || pose === 'trophy') { hx = s * h * 0.34; hy = shY - h * 0.32 + Math.sin(t * 7 + s + seed) * h * 0.03; ex = s * h * 0.3; ey = shY - h * 0.12; }
      else if (pose === 'clap') { var cl = Math.abs(Math.sin(t * 9 + seed)) * h * 0.09; hx = s * (h * 0.05 + cl); hy = shY + h * 0.22; ex = s * h * 0.27; ey = shY + h * 0.24; }
      else if (pose === 'stretch') { hx = s * h * 0.1; hy = shY - h * 0.38; ex = s * h * 0.24; ey = shY - h * 0.18; }
      else if (opts.kind === 'kart') { hx = s * h * 0.13; hy = hipY - h * 0.02; ex = s * h * 0.26; ey = shY + h * 0.2; }
      else if (pose === 'run') {
        var sw2 = Math.sin(phase + (s > 0 ? Math.PI : 0));
        hx = s * h * 0.2; hy = shY + h * 0.2 + sw2 * h * 0.09;
        ex = s * h * 0.29; ey = shY + h * 0.22 - sw2 * h * 0.03;
      } else { hx = s * h * 0.27; hy = hipY + h * 0.04; ex = s * h * 0.26; ey = shY + h * 0.2; }
      crLine(s * h * 0.19, shY + h * 0.04, ex, ey, skin, h * 0.075);
      crLine(ex, ey, hx, hy, skin, h * 0.065);
      crCirc(s * h * 0.2, shY + h * 0.04, h * 0.065, kit);
      crCirc(hx, hy, h * 0.045, skin);
      hands.push([hx, hy]);
    });
    if (pose === 'trophy') {
      var tx = 0, ty = shY - h * 0.52 + Math.sin(t * 7 + seed) * h * 0.02, ts = h * 0.16;
      crLine(hands[0][0], hands[0][1], tx - ts * 0.4, ty + ts * 0.5, skin, h * 0.04);
      crLine(hands[1][0], hands[1][1], tx + ts * 0.4, ty + ts * 0.5, skin, h * 0.04);
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = ts * 0.16;
      ctx.beginPath(); ctx.arc(tx - ts * 0.62, ty + ts * 0.1, ts * 0.34, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx + ts * 0.62, ty + ts * 0.1, ts * 0.34, Math.PI * 1.5, Math.PI * 0.5); ctx.stroke();
      var gg = ctx.createLinearGradient(tx - ts, ty - ts, tx + ts, ty + ts);
      gg.addColorStop(0, '#fef08a'); gg.addColorStop(0.5, '#f59e0b'); gg.addColorStop(1, '#b45309');
      crPoly([[tx - ts * 0.62, ty - ts * 0.55], [tx + ts * 0.62, ty - ts * 0.55], [tx + ts * 0.42, ty + ts * 0.35], [tx - ts * 0.42, ty + ts * 0.35]], gg);
      crEll(tx, ty - ts * 0.55, ts * 0.62, ts * 0.14, '#fef9c3');
      ctx.fillStyle = gg; ctx.fillRect(tx - ts * 0.13, ty + ts * 0.35, ts * 0.26, ts * 0.34);
      crRR(tx - ts * 0.45, ty + ts * 0.68, ts * 0.9, ts * 0.2, 4); ctx.fillStyle = '#78350f'; ctx.fill();
      crCirc(tx, ty - ts * 0.05, ts * 0.2, 'rgba(255,255,255,.75)');
      ctx.fillStyle = '#b45309'; ctx.font = '900 ' + Math.round(ts * 0.34) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('1', tx, ty - ts * 0.03);
    }
    if (opts.kind === 'kart') {
      // Kart in front of the seated driver: body, seat, wheels, wheel.
      crEll(0, h * 0.02, h * 0.34, h * 0.05, 'rgba(0,0,0,.4)');
      [[-0.27, -0.02], [0.27, -0.02]].forEach(function (wp) {
        crCirc(wp[0] * h, wp[1] * h, h * 0.1, '#0a0f1a');
        crCirc(wp[0] * h, wp[1] * h, h * 0.045, '#d1d5db');
      });
      var kg = ctx.createLinearGradient(0, hipY, 0, h * 0.05);
      kg.addColorStop(0, kit); kg.addColorStop(1, kitD);
      crPoly([[-h * 0.26, hipY + h * 0.08], [h * 0.26, hipY + h * 0.08], [h * 0.2, -h * 0.02], [-h * 0.2, -h * 0.02]], kg);
      crPoly([[-h * 0.26, hipY + h * 0.08], [h * 0.26, hipY + h * 0.08], [h * 0.23, hipY + h * 0.16], [-h * 0.23, hipY + h * 0.16]], 'rgba(255,255,255,.9)');
      crCirc(0, hipY + h * 0.02, h * 0.075, '#111827');
      ctx.beginPath(); ctx.arc(0, hipY + h * 0.02, h * 0.075, 0, 7);
      ctx.lineWidth = h * 0.025; ctx.strokeStyle = '#374151'; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(h * 0.09) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(opts.number || ''), 0, hipY + h * 0.12);
      var kfl = h * (0.16 + 0.05 * Math.sin(t * 32 + seed));
      var kfg = ctx.createLinearGradient(0, 0, 0, kfl);
      kfg.addColorStop(0, '#e0faff'); kfg.addColorStop(0.5, '#facc15'); kfg.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = kfg; ctx.beginPath();
      ctx.moveTo(-h * 0.07, h * 0.01); ctx.quadraticCurveTo(0, kfl, h * 0.07, h * 0.01);
      ctx.closePath(); ctx.fill();
    }
    crEll(0, shY + h * 0.01, h * 0.09, h * 0.035, skin);
    var viewer = state.viewers[name];
    var drewPhoto = false;
    if (viewer && viewer.photoUrl && h > 130) {
      var img = imgCache[viewer.photoUrl];
      if (!img) { img = new Image(); img.src = viewer.photoUrl; img.onerror = function () { imgCache[viewer.photoUrl] = null; }; imgCache[viewer.photoUrl] = img; }
      if (img && img.complete && img.naturalWidth) {
        ctx.save(); ctx.beginPath(); ctx.arc(0, headY, headR, 0, 7); ctx.clip();
        ctx.drawImage(img, -headR, headY - headR, headR * 2, headR * 2); ctx.restore();
        ctx.beginPath(); ctx.arc(0, headY, headR, 0, 7);
        ctx.lineWidth = 4; ctx.strokeStyle = kit; ctx.stroke();
        drewPhoto = true;
      }
    }
    if (!drewPhoto) {
      crFace(0, headY, headR, skin, pose === 'cheer' || pose === 'trophy' ? 'cheer' : pose === 'run' ? 'focus' : 'happy', t, seed);
      crHair(0, headY, headR, hair, seed);
      if (seed % 3 === 0) { // headband
        ctx.beginPath(); ctx.arc(0, headY - headR * 0.18, headR * 1.0, Math.PI * 1.02, Math.PI * 1.98);
        ctx.lineWidth = headR * 0.34; ctx.strokeStyle = kit; ctx.stroke();
      }
    }
    if (pose === 'run' && opts.sweat && (t * 2 + seed) % 1 < 0.5) {
      crEll(headR * 1.25, headY - headR * 0.5, headR * 0.14, headR * 0.24, '#7dd3fc');
      crEll(-headR * 1.3, headY - headR * 0.2, headR * 0.11, headR * 0.19, '#7dd3fc');
    }
    ctx.restore();
  }

  function draw() {
    var W = canvas.width, H = canvas.height;
    var t = now() / 1000;
    var ceremony = state.phase === 'ceremony';
    $('cr-tower').style.opacity = ceremony ? '0' : '1';
    $('cr-status').style.opacity = ceremony ? '0' : '1';
    if (state.lastEvent && state.lastEvent !== crPrevEvent) {
      crPrevEvent = state.lastEvent;
      var evKind = state.lastEvent.kind;
      var _nf = {        text: (evKind === 'rocket' ? '🚀 ROCKET! ' : evKind === 'kart' ? '🏎️ KART! '
          : evKind === 'jetpack' ? '🎒 JETPACK! ' : evKind === 'boost' ? '💨 BOOST! ' : '❤️ LIKE BOOST! ')
          + state.lastEvent.name,
        color: evKind === 'rocket' ? '#fda4af' : evKind === 'kart' ? '#fdba74' : '#a5f3fc',
        t0: t
      }; /*PASS10 merge+fade*/
      var _spot = (window.TikLive && TikLive.floats) ? TikLive.floats.claim(378, 250, 520, 60, { ttl: 1700, source: 'canvas', text: _nf.text }) : null;
      if (_spot && _spot.merged && crFloat && (crFloat._tl10base || crFloat.text) === _nf.text) {
        if (!crFloat._tl10base) crFloat._tl10base = crFloat.text;
        crFloat.text = crFloat._tl10base + ' \u00d7' + _spot.count; crFloat.t0 = t;
      } else { crFloat = _nf; if (_spot) crFloat._tl10id = _spot.id; }
    }
    var trackL = 64, trackR = 692, finishY = 168, startY = 786;
    ctx.clearRect(0, 0, W, H);
    // Stadium sky, floodlight glow, stands.
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b3b5e'); sky.addColorStop(0.3, '#155e75');
    sky.addColorStop(0.62, '#7c2d12'); sky.addColorStop(1, '#431407');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    [[70, 96], [962, 96]].forEach(function (fl) {
      var glow = ctx.createRadialGradient(fl[0], fl[1], 4, fl[0], fl[1], 150);
      glow.addColorStop(0, 'rgba(254,249,195,.85)'); glow.addColorStop(1, 'rgba(254,249,195,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(fl[0], fl[1], 150, 0, 7); ctx.fill();
      crLine(fl[0], fl[1] + 16, fl[0], fl[1] + 120, '#1f2937', 9);
      crRR(fl[0] - 34, fl[1] - 20, 68, 38, 8); ctx.fillStyle = '#111827'; ctx.fill();
      for (var lamp = 0; lamp < 6; lamp++) crCirc(fl[0] - 22 + (lamp % 3) * 22, fl[1] - 9 + Math.floor(lamp / 3) * 18, 7, '#fef9c3');
    });
    // Top grandstand behind the finish.
    crRR(120, 64, 792, 44, 12); ctx.fillStyle = '#0d1622'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke();
    crCrowd(134, 84, 764, 1, t, 0.95);
    crFlag(108, 210, 0.9, '#ef4444', t, 1); crFlag(924, 210, 0.9, '#3b82f6', t, 4);
    // Infield grass aprons.
    var apron = ctx.createLinearGradient(0, 150, 0, H);
    apron.addColorStop(0, '#1d7a3f'); apron.addColorStop(1, '#0f4d28');
    ctx.fillStyle = apron;
    ctx.fillRect(0, 150, trackL - 8, H - 150);
    ctx.fillRect(trackR + 8, 150, W - trackR - 8, H - 150);
    for (var gs2 = 0; gs2 < 9; gs2++) {
      ctx.fillStyle = gs2 % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)';
      ctx.fillRect(0, 150 + gs2 * 92, trackL - 8, 92);
      ctx.fillRect(trackR + 8, 150 + gs2 * 92, W - trackR - 8, 92);
    }
    // Track bed with texture.
    crRR(trackL - 16, finishY - 58, trackR - trackL + 32, startY - finishY + 116, 26);
    ctx.fillStyle = '#7c2d12'; ctx.fill();
    var trackG = ctx.createLinearGradient(trackL, 0, trackR, 0);
    trackG.addColorStop(0, '#9a3412'); trackG.addColorStop(0.5, '#c2410c'); trackG.addColorStop(1, '#9a3412');
    crRR(trackL, finishY - 44, trackR - trackL, startY - finishY + 88, 18);
    ctx.fillStyle = trackG; ctx.fill();
    for (var sp = 0; sp < 170; sp++) {
      var sh = crHash('track' + sp);
      crEll(trackL + (sh * 37 % (trackR - trackL)), finishY - 30 + (sh * 91 % (startY - finishY + 60)), 3 + sh % 4, 2, 'rgba(255,255,255,.08)');
    }
    var lanes = Math.max(1, Math.min(14, state.runners.length || 12));
    var laneW = (trackR - trackL) / lanes;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
    for (var l = 0; l <= lanes; l++) {
      ctx.beginPath(); ctx.moveTo(trackL + l * laneW, finishY - 40); ctx.lineTo(trackL + l * laneW, startY + 40); ctx.stroke();
    }
    ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (var m = 0; m <= SETTINGS.raceDistanceM; m += 10) {
      var y = startY - (m / SETTINGS.raceDistanceM) * (startY - finishY);
      ctx.strokeStyle = m % 50 === 0 ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.26)';
      ctx.lineWidth = m % 50 === 0 ? 4 : 2;
      ctx.beginPath(); ctx.moveTo(trackL, y); ctx.lineTo(trackR, y); ctx.stroke();
      if (m < SETTINGS.raceDistanceM) crPill(trackL + 34, y, m + 'm', '800 19px system-ui, sans-serif', 'rgba(3,7,18,.72)', '#fde68a');
    }
    ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CROWD RACE', (trackL + trackR) / 2, 408);
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('· 100 m ·', (trackL + trackR) / 2, 450); ctx.restore();
    [0.25, 0.5, 0.75].forEach(function (ff) {
      var chy = startY - ff * (startY - finishY);
      for (var cl2 = 0; cl2 < lanes; cl2++) {
        var chx = trackL + laneW * (cl2 + 0.5);
        ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(chx - 13, chy + 10); ctx.lineTo(chx, chy - 8); ctx.lineTo(chx + 13, chy + 10); ctx.stroke();
      }
    });
    // PASS-22 track interior dressing (draw only, under runners): lane
    // tint bands, deterministic wear scuffs, painted distance numerals,
    // pennant strings, edge equipment + flags. No mechanics touched.
    for (var tb = 0; tb < lanes; tb++) {
      if (tb % 2) { ctx.fillStyle = 'rgba(255,255,255,.045)';
        ctx.fillRect(trackL + tb * laneW, finishY - 40, laneW, startY - finishY + 80); }
      for (var sc = 0; sc < 7; sc++) {
        var sh2 = crHash('wear' + tb + '-' + sc);
        crEll(trackL + laneW * (tb + 0.22 + (sh2 % 50) / 90),
          finishY + 6 + ((sh2 * 53) % (startY - finishY - 12)),
          9 + sh2 % 13, 3.2, sc % 2 ? 'rgba(69,26,3,.30)' : 'rgba(255,237,213,.16)');
      }
      // spike-mark clusters near the start of each lane
      for (var sm = 0; sm < 4; sm++)
        crEll(trackL + laneW * (tb + 0.5) + (sm % 2 ? 9 : -9), startY - 18 - sm * 17, 5, 2.4, 'rgba(69,26,3,.42)');
    }
    ctx.save(); ctx.globalAlpha = 0.20; ctx.fillStyle = '#fff7ed';
    ctx.font = '900 74px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('25', 250, 632); ctx.fillText('50', 520, 477); ctx.fillText('75', 250, 322);
    ctx.restore();
    // sponsor boards flat on the track margins (readable, behind runners)
    [['100 m SPRINT', 378, 252, '#0e7490']].forEach(function (bd) {
      crRR(bd[1] - 150, bd[2] - 24, 300, 48, 12); ctx.fillStyle = bd[3]; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(bd[0], bd[1], bd[2] + 1);
    });
    // pennant strings across the track (behind runners)
    [306, 748].forEach(function (py, pi) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(trackL - 6, py); ctx.quadraticCurveTo(378, py + 34, trackR + 6, py); ctx.stroke();
      for (var pn = 0; pn < 13; pn++) { var pu = (pn + 0.5) / 13;
        var px2 = (1 - pu) * (1 - pu) * (trackL - 6) + 2 * (1 - pu) * pu * 378 + pu * pu * (trackR + 6);
        var py2 = (1 - pu) * (1 - pu) * py + 2 * (1 - pu) * pu * (py + 34) + pu * pu * py;
        crPoly([[px2 - 15, py2], [px2 + 15, py2], [px2 + Math.sin(t * 3 + pn + pi * 5) * 4, py2 + 34]],
          ['#dc2626', '#facc15', '#38bdf8', '#f8fafc', '#4ade80'][pn % 5]); }
    });
    // edge equipment: timing tripod + camera (right), bottle crate + towels (left)
    crLine(716, 520, 700, 588, '#1f2937', 7); crLine(716, 520, 734, 588, '#1f2937', 7);
    crLine(716, 520, 716, 592, '#374151', 7);
    crRR(688, 484, 58, 38, 8); ctx.fillStyle = '#111827'; ctx.fill();
    crCirc(700, 503, 11, '#38bdf8'); crCirc(700, 503, 5, '#0c4a6e');
    crCirc(736, 492, 5, Math.sin(t * 5) > 0 ? '#ef4444' : '#7f1d1d');
    crRR(6, 700, 50, 44, 7); ctx.fillStyle = '#0e7490'; ctx.fill();
    for (var bt = 0; bt < 3; bt++) { crRR(12 + bt * 15, 672, 11, 32, 5);
      ctx.fillStyle = ['#38bdf8', '#facc15', '#f472b6'][bt]; ctx.fill(); }
    crRR(8, 640, 46, 16, 6); ctx.fillStyle = '#f8fafc'; ctx.fill();
    crRR(8, 622, 46, 16, 6); ctx.fillStyle = '#fda4af'; ctx.fill();
    // infield flags on both aprons + crowd dots left apron
    crFlag(30, 452, 0.8, '#facc15', t, 3); crFlag(724, 356, 0.8, '#22c55e', t, 6);
    crFlag(724, 700, 0.8, '#f472b6', t, 8);
    for (var cd = 0; cd < 14; cd++)
      crCirc(14 + (cd % 2) * 26, 210 + Math.floor(cd / 2) * 34 + Math.sin(t * 4 + cd) * 2, 8,
        ['#f87171', '#facc15', '#38bdf8', '#f8fafc'][cd % 4]);
    // Lane numbers + starting blocks.
    for (var ln = 0; ln < lanes; ln++) {
      var lx = trackL + laneW * (ln + 0.5);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(ln + 1), lx, startY + 62);
      crPoly([[lx - 13, startY + 34], [lx + 2, startY + 16], [lx + 13, startY + 34]], '#334155');
      crPoly([[lx - 13, startY + 34], [lx + 2, startY + 16], [lx + 6, startY + 34]], '#64748b');
    }
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fillRect(trackL, startY + 6, trackR - trackL, 7);
    // Finish chequers + gantry arch.
    for (var s2 = 0; s2 < 22; s2++) {
      for (var r2 = 0; r2 < 2; r2++) {
        ctx.fillStyle = (s2 + r2) % 2 ? '#111827' : '#f8fafc';
        ctx.fillRect(trackL + s2 * (trackR - trackL) / 22, finishY - 30 + r2 * 15, (trackR - trackL) / 22, 15);
      }
    }
    crLine(trackL - 24, finishY + 26, trackL - 24, 118, '#1f2937', 13);
    crLine(trackR + 24, finishY + 26, trackR + 24, 118, '#1f2937', 13);
    crRR(trackL - 44, 104, trackR - trackL + 88, 42, 12);
    var beamG = ctx.createLinearGradient(0, 104, 0, 146);
    beamG.addColorStop(0, '#b91c1c'); beamG.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = beamG; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 31px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏁 FINISH 🏁', (trackL + trackR) / 2, 126);
    for (var bulb = 0; bulb < 14; bulb++) {
      crCirc(trackL - 24 + bulb * ((trackR - trackL + 48) / 13), 112,
        4.5, (bulb + Math.floor(t * 4)) % 2 ? '#facc15' : '#fef9c3');
    }
    // Right-side crowd stand under the positions rail.
    crRR(716, 558, 300, 330, 16); ctx.fillStyle = '#0d1622'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke();
    crRR(716, 558, 300, 46, 16); ctx.fillStyle = '#7f1d1d'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillText('📣 FAN STAND', 866, 582);
    crCrowd(730, 626, 272, 8, t, 0.92);
    crFlag(742, 930, 0.85, '#22c55e', t, 7); crFlag(990, 930, 0.85, '#f59e0b', t, 9);
    // Cones + officials.
    [240, 420, 600, 780].forEach(function (cy2, ci) {
      crPoly([[22, cy2], [38, cy2], [30, cy2 - 34]], '#f97316');
      ctx.fillStyle = '#fff'; ctx.fillRect(25, cy2 - 20, 10, 7);
      crEll(30, cy2 + 3, 15, 4, 'rgba(0,0,0,.35)');
    });
    if (!ceremony) {
      crPerson(38, 330, 96, 'Official', '#facc15', state.phase === 'countdown' ? 'cheer' : 'wave', t, { number: '🏁' });
      crPerson(38, 566, 84, 'Photographer', '#334155', 'clap', t, { number: '📸' });
    }
    // Runners, back of pack first.
    var tms = now();
    var ord = order();
    if (!ceremony) ord.slice().reverse().forEach(function (r) {
      var lane = r.slot % lanes;
      var wave = Math.floor(r.slot / lanes);
      var x = trackL + laneW * (lane + 0.5) + (wave ? 13 : 0);
      var frac = Math.max(0, Math.min(1, r.dist / SETTINGS.raceDistanceM));
      var y = startY - frac * (startY - finishY) + wave * 30;
      var kind = activeKind(r, tms);
      var pose = r.finishPlace ? 'cheer'
        : state.phase === 'race' ? 'run'
        : state.phase === 'countdown' ? 'stretch'
        : (r.slot % 3 === 0 ? 'stretch' : 'idle');
      if (kind && Math.random() < 0.6) {
        crSpawnParts(x, y + 44, 2, kind === 'rocket' ? ['#f97316', '#facc15', '#fda4af'] : ['#a5f3fc', '#facc15', '#ffffff']);
      }
      if (kind) { // boost glow + speed trails downward
        ctx.beginPath(); ctx.arc(x, y - 6, 52 + Math.sin(t * 9 + r.slot) * 5, 0, 7);
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(250,204,21,.65)';
        ctx.setLineDash([14, 11]); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(186,230,253,.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        [-24, 0, 24].forEach(function (ox, i) {
          ctx.beginPath(); ctx.moveTo(x + ox, y + 42);
          ctx.lineTo(x + ox + Math.sin(t * 16 + i * 2) * 5, y + 42 + 44 + (i % 2) * 22);
          ctx.stroke();
        });
      }
      if (ord[0] === r && state.phase === 'race' && !r.finishPlace) {
        ctx.font = '34px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('👑', x, y - 118 + Math.sin(t * 5) * 4);
      }
      crPerson(x, y + 42, 106, r.name, r.color, pose, t,
        { number: r.slot + 1, kind: kind, stride: r.stride, sweat: !!kind });
      var posIdx = ord.indexOf(r);
      if (!r.isBot || posIdx < 3) {
        var label = (posIdx < 3 ? 'P' + (posIdx + 1) + ' ' : '') + r.name
          + (r.finishPlace ? ' 🏁' : kind === 'rocket' ? ' 🚀' : kind === 'kart' ? ' 🏎️'
            : kind === 'jetpack' ? ' 🎒' : kind ? ' 💨' : '');
        crPill(x, Math.max(88, y - 92 - (lane % 3) * 27), label,
          '800 20px system-ui, sans-serif',
          posIdx === 0 ? 'rgba(146,64,14,.92)' : 'rgba(3,7,18,.78)',
          r.isBot ? '#e5e7eb' : '#fde68a');
        if (posIdx < 3) { // pass13: top-3 avatar disc r23 left of name pill
          ctx.font = '800 20px system-ui, sans-serif';
          var lw13 = ctx.measureText(label).width + 28;
          TikLive.drawAvatar(ctx, state.viewers[r.name] || { name: r.name },
            Math.max(26, x - lw13 / 2 - 26), Math.max(88, y - 92 - (lane % 3) * 27), 23,
            { fallbackBg: r.color });
        }
      }
    });
    crDrawParts();
    if (crFloat && t - crFloat.t0 < 1.6 && !ceremony) {
      var fa = 1 - (t - crFloat.t0) / 1.6;
      ctx.save(); ctx.globalAlpha = Math.min(1, fa * 2) * ((window.TikLive && TikLive.floats && TikLive.floats.fadeFactor) ? TikLive.floats.fadeFactor() : 1); /*PASS10*/
      ctx.font = '900 42px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(3,7,18,.94)';
      var fy = 250 - (t - crFloat.t0) * 32;
      ctx.strokeText(crFloat.text, 378, fy); ctx.fillStyle = crFloat.color; ctx.fillText(crFloat.text, 378, fy);
      ctx.restore();
    }
    if (ceremony) {
      ctx.fillStyle = 'rgba(3,10,24,.5)'; ctx.fillRect(0, 0, W, H);
      var top3 = ord.slice(0, 3);
      var steps = [
        { r: top3[1], x: 318, top: 762, label: '2', medal: '#e5e7eb' },
        { r: top3[0], x: 516, top: 732, label: '1', medal: '#facc15' },
        { r: top3[2], x: 714, top: 786, label: '3', medal: '#f59e0b' }
      ];
      steps.forEach(function (st) {
        if (!st.r) return;
        var sg = ctx.createLinearGradient(0, st.top, 0, 912);
        sg.addColorStop(0, '#f8fafc'); sg.addColorStop(1, '#94a3b8');
        crRR(st.x - 104, st.top, 208, 912 - st.top, 14); ctx.fillStyle = sg; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.stroke();
        crRR(st.x - 104, st.top, 208, 26, 12); ctx.fillStyle = st.r.color; ctx.fill();
        ctx.fillStyle = '#0f172a'; ctx.font = '900 64px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(st.label, st.x, st.top + 82);
        for (var chk = 0; chk < 6; chk++) {
          ctx.fillStyle = chk % 2 ? '#111827' : '#f8fafc';
          ctx.fillRect(st.x - 90 + chk * 30, 884, 30, 20);
        }
      });
      steps.forEach(function (st, i) {
        if (!st.r) return;
        var isWin = i === 1;
        crPerson(st.x, st.top + 4, isWin ? 230 : 218, st.r.name, st.r.color,
          isWin ? 'trophy' : 'cheer', t, { number: st.r.slot + 1, medal: st.medal, stride: st.r.stride });
        crPill(st.x, st.top - (isWin ? 344 : 262), (isWin ? '👑 ' : '') + st.r.name,
          '900 27px system-ui, sans-serif', isWin ? 'rgba(146,64,14,.95)' : 'rgba(3,7,18,.85)',
          isWin ? '#fef08a' : '#fff');
      });
      // Teammates clapping at the sides + confetti.
      var rest = ord.slice(3, 7);
      rest.forEach(function (r, i) {
        var sx = i < 2 ? 92 + i * 8 : 940 - (i - 2) * 8;
        var sy = 928 - (i % 2) * 128;
        crPerson(sx, sy, 138, r.name, r.color, 'clap', t, { number: r.slot + 1, stride: r.stride });
      });
      crConfetti(t, 130, 330, 980);
      crFlag(92, 446, 1.05, '#ef4444', t, 2); crFlag(940, 446, 1.05, '#22c55e', t, 6);
    }
  }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({ raceNumber: state.raceNumber, wins: state.wins,
      racesRun: state.racesRun });
  }
  function restore() {
    var saved = store.load();
    if (!saved) return;
    state.raceNumber = saved.raceNumber || 1;
    state.wins = saved.wins || {};
    state.racesRun = saved.racesRun || 0;
  }

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    // depth words are intercepted BEFORE the any-comment join path
    if (['SURGE', 'SPIKES', 'SLIPSTREAM', 'PEEL', 'SWEEP', 'DRAFT', 'BATON'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); renderAll(); return;
    }
    var words = String(ev.text || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
    if (SETTINGS.joinWord && words.indexOf(SETTINGS.joinWord) === -1) {
      if (state.cooldowns.check('hint:' + ev.viewer.name, 4000)) {
        feed.push({ viewer: ev.viewer, text: '🏃 comment ' +
          SETTINGS.joinWord.toUpperCase() + ' to join the race!' });
      }
      return;
    }
    var had = !!runnerOf(ev.viewer.name);
    var runner = claimRunner(ev.viewer);
    if (!runner && state.cooldowns.check('queue:' + ev.viewer.name, 4000)) {
      feed.push({ viewer: ev.viewer,
        text: '🏁 queued for race #' + (state.raceNumber + 1) + '!' });
    } else if (runner && had &&
        state.cooldowns.check('cheer:' + ev.viewer.name, 3000)) {
      feed.push({ viewer: ev.viewer, text: '📣 "' + ev.text.slice(0, 40) + '"' });
    }
    if (Date.now() - (D.chatAt[ev.viewer.name] || 0) >= 5000) { // depth: chat raises the roar
      D.chatAt[ev.viewer.name] = Date.now();
      awardXP(ev.viewer, 1); addCharge(3);
    }
    renderAll();
  });
  TikLive.on('like', function (ev) {
    state.totalLikes += ev.count || 1;
    var name = ev.viewer.name;
    state.likeBank[name] = (state.likeBank[name] || 0) + (ev.count || 1);
    addCharge(Math.floor((ev.count || 1) / 10)); // depth: likes raise the roar
  });
  function releaseLikes(dt) {
    // Count at most likeRatePerSec per viewer; the rest trickles in.
    Object.keys(state.likeBank).forEach(function (name) {
      var allowed = SETTINGS.likeRatePerSec * dt / 1000;
      var take = Math.min(state.likeBank[name], allowed);
      if (take <= 0) return;
      state.likeBank[name] -= take;
      state.likeProgress[name] = (state.likeProgress[name] || 0) + take;
      while (state.likeProgress[name] >= SETTINGS.likesPerBoost) {
        state.likeProgress[name] -= SETTINGS.likesPerBoost;
        var r = runnerOf(name);
        if (r) r.pendingBoosts.push('likes');
        else queueBoost(name, 'likes');
        feed.push({ viewer: state.viewers[name] || null,
          text: '❤️ ' + SETTINGS.likesPerBoost + ' likes counted — speed boost!' });
      }
    });
  }
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    rememberViewer(ev.viewer);
    state.sponsors[ev.viewer.name] =
      (state.sponsors[ev.viewer.name] || 0) + (ev.coins || 0);
    state.giftQueue.push({ viewer: { name: ev.viewer.name,
      photoUrl: ev.viewer.photoUrl || '' }, coins: ev.coins || 0,
      tier: TikLive.tier(ev.coins) });
    depthGift(ev, TikLive.tier(ev.coins)); // depth: gifts raise the roar, earn XP, drop golden batons
    renderBoards();
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    var runner = claimRunner(ev.viewer);
    if (runner) runner.pendingBoosts.push('boost');
    else queueBoost(ev.viewer.name, 'boost');
    feed.push({ viewer: ev.viewer, text: '🔁 shared — free boost!' });
    awardXP(ev.viewer, 3); addCharge(5); // depth: shares raise the roar
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    var had = !!runnerOf(ev.viewer.name);
    var runner = claimRunner(ev.viewer);
    if (runner && !had && state.phase !== 'race') {
      runner.dist = Math.max(runner.dist, SETTINGS.followHeadStartM);
      feed.push({ viewer: ev.viewer,
        text: '➕ followed — joins with a ' + SETTINGS.followHeadStartM +
          ' m head start!' });
      setMoment('➕ ' + ev.viewer.name + ' starts ' +
        SETTINGS.followHeadStartM + ' m ahead!');
    } else if (runner) {
      runner.pendingBoosts.push('boost');
      feed.push({ viewer: ev.viewer,
        text: '➕ followed — head-start boost for their runner!' });
    } else {
      state.headStartByName[ev.viewer.name] = true;
      feed.push({ viewer: ev.viewer,
        text: '➕ followed — head start ready for next race!' });
    }
    awardXP(ev.viewer, 5); addCharge(5); // depth: follows raise the roar
    TikLive.audio.chaChing();
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    feed.push({ viewer: ev.viewer,
      text: '✨ arrived — comment to join the race! 🏃' });
    burst('✨');
  });

  // ------------------------------------------------------------ streamer controls
  function streamerStart() {
    if (state.phase === 'join') startCountdown();
    else if (state.phase === 'countdown') goRace();
    else if (state.phase === 'ceremony') {
      state.raceNumber++;
      setupJoinWindow();
    }
  }
  function streamerNext() {
    if (state.phase === 'race') finishRace('streamer');
    else streamerStart();
  }
  $('cr-btn-start').addEventListener('click', streamerStart);
  $('cr-btn-next').addEventListener('click', streamerNext);
  $('cr-btn-pause').addEventListener('click', function () {
    state.paused = !state.paused;
    this.textContent = state.paused ? '▶️ Resume' : '⏸️ Pause';
    renderHud();
  });
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); streamerStart(); }
  });

  // ------------------------------------------------------------ loop
  var lastTick = now();
  var lastHud = 0;
  setInterval(function () {
    var t = now();
    var dt = Math.min(500, t - lastTick);
    lastTick = t;
    if (!TikLive.isConnected() || state.paused) {
      if (state.phaseEndsAt !== Infinity) state.phaseEndsAt += dt;
      if (state.raceEndsAt) state.raceEndsAt += dt;
      if (state.raceStartedAt) state.raceStartedAt += dt;
      state.runners.forEach(function (r) {
        r.boosts.forEach(function (b) { b.until += dt; });
      });
      return;
    }
    processGiftQueue();
    releaseLikes(dt);
    if (state.phase === 'join') {
      if (SETTINGS.autoStart && t >= state.phaseEndsAt) startCountdown();
    } else if (state.phase === 'countdown') {
      var remain = state.phaseEndsAt - t;
      var n = Math.max(1, Math.ceil(remain / (SETTINGS.countdownMs / 3)));
      var cd = $('cr-countdown');
      if (cd.textContent !== String(n)) {
        cd.textContent = String(n);
        TikLive.audio.beep(440 + (3 - n) * 110, 140);
      }
      if (t >= state.phaseEndsAt) goRace();
    } else if (state.phase === 'race') {
      promoteBoosts(t);
      state.runners.forEach(function (r) {
        if (r.finishPlace) return;
        r.dist += SETTINGS.baseSpeed * r.skill * boostMult(r, t) * depthMult(r) * dt / 1000; // depth tactic
        if (r.dist >= SETTINGS.raceDistanceM) {
          r.dist = SETTINGS.raceDistanceM;
          recordFinish(r, t);
        }
      });
      var ord = order();
      var key = ord.map(function (r) { return r.name; }).join('|');
      if (state.lastOrderKey && key !== state.lastOrderKey &&
          ord[0].name !== state.lastOrderKey.split('|')[0] &&
          !ord[0].finishPlace) {
        feed.push({ viewer: null, text: '👑 ' + ord[0].name +
          ' takes the lead!' });
        setMoment('👑 Lead change — ' + ord[0].name + ' P1!');
        TikLive.audio.beep(990, 140);
      }
      state.lastOrderKey = key;
      if (state.finishers.length >= SETTINGS.podiumPlaces) finishRace('podium');
      else if (t >= state.raceEndsAt) finishRace('timer');
    } else if (state.phase === 'ceremony' && t >= state.phaseEndsAt) {
      state.raceNumber++;
      setupJoinWindow();
    }
    draw();
    if (t - lastHud > 200) { lastHud = t; renderHud(); }
  }, 50);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);

  // ------------------------------------------------------------ boot
  restore();
  setupJoinWindow();
  feed.push({ viewer: null,
    text: '🏃 Welcome to Crowd Race! Comment to join — gifts = boosts, jetpacks, karts, rockets!' });

  var demo = [
    ['join', 'Ava', null, 200], ['comment', 'Ava', 'run!', 300],
    ['comment', 'Liam', 'me too', 300], ['comment', 'Maya', 'lets go', 300],
    ['comment', 'Zoe', 'lane please', 300], ['like', 'Ava', 50, 400],
    ['gift', 'Liam', 10, 500], ['share', 'Maya', null, 500],
    ['gift', 'Zoe', 199, 600], ['follow', 'Ethan', null, 500],
    ['gift', 'Ava', 999, 700], ['gift', 'Maya', 199, 600],
    ['like', 'Liam', 50, 500], ['comment', 'Ivy', 'late entry!', 500],
    ['gift', 'Ethan', 10, 600], ['share', 'Ava', null, 600],
    ['comment', 'Noah', 'next race!', 600], ['gift', 'Ivy', 999, 700],
    ['comment', 'Zoe', 'so close!', 800]
  ];
  window.__tikliveDemoSequence = demo.map(function (d) {
    var ev = { type: d[0], viewer: { name: d[1], photoUrl: '' } };
    if (d[0] === 'comment') ev.text = d[2];
    if (d[0] === 'like') ev.count = d[2];
    if (d[0] === 'gift') ev.coins = d[2];
    return { event: ev, delayMs: d[3] };
  });

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      var ord = order();
      return {
        game: SETTINGS.gameId, phase: state.phase,
        raceNumber: state.raceNumber, racesRun: state.racesRun,
        raceDistanceM: SETTINGS.raceDistanceM,
        leader: ord.length ? ord[0].name : null,
        order: ord.map(function (r) {
          return { name: r.name, isBot: r.isBot,
            dist: Math.round(r.dist * 10) / 10,
            finishPlace: r.finishPlace, deadHeat: r.deadHeat,
            boosts: r.boosts.length, pendingBoosts: r.pendingBoosts.length };
        }),
        finishers: state.finishers.slice(),
        queue: state.queue.slice(),
        giftQueueLength: state.giftQueue.length,
        winner: state.winner,
        sponsors: Object.keys(state.sponsors).map(function (n) {
          return { name: n, value: state.sponsors[n] };
        }).sort(function (a, b) { return b.value - a.value; }),
        wins: state.wins, lastEvent: state.lastEvent, paused: state.paused,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        charge: D.charge, surgeClaims: D.surgeClaims, overflows: D.overflows,
        spikesVotes: D.spikesVotes, slipVotes: D.slipVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        depthDelta: depthDelta(),
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        sweep: D.sweep ? D.sweep.count : null,
        sweepWins: D.sweepWins, hazardWins: D.hazardWins,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        chantVotes: D.chantVotes,
        comeback: D.comeback ? D.comeback.count : null,
        comebackTarget: D.comeback ? D.comeback.target : null,
        comebackWins: D.comebackWins, comebackUsed: D.comebackUsed,
        goldenPending: D.goldenPending, batonClaims: D.batonClaims,
        giftsSeen: D.giftsSeen, shield: D.shield,
        shieldedPenalties: D.shieldedPenalties,
        fanXP: (function () { var o = {}; for (var n in D.fans)
          o[n] = { xp: D.fans[n].xp, rank: D.fans[n].rank }; return o; })(),
        topFan: (function () { var tp = topFan();
          return tp ? { name: tp.name, xp: tp.v, rank: tp.rank } : null; })()
      };
    },
    reset: function () {
      state = freshState();
      $('cr-ceremony').classList.add('hidden');
      $('cr-countdown').classList.add('hidden');
      $('cr-btn-pause').textContent = '⏸️ Pause';
      $('cr-last').textContent =
        '🏁 First three across the line take the podium — everyone else stays on the results board!';
      store.clear();
      if (typeof D !== 'undefined' && D) resetDepthAll();
      setupJoinWindow();
    }
  });
})();


/* ===== PASS-2 juice layer (presentation only: no scoring/event/persistence changes) ===== */
(function () {
  'use strict';
  if (window.__p2_102_crowd_race) return; window.__p2_102_crowd_race = true;
  var CFG = {"p": "cr", "react": "#cr-canvas", "a": "#fb7185", "a2": "#facc15", "side": "right", "promptStyle": "bar", "glyphs": ["🎉", "✨", "🏃"], "particle": "rect", "pg": "", "wave": "square", "scale": [262, 330, 392, 523, 659], "prompt": "💬 Comment = join the race · 🎁 = jetpack / kart / rocket", "nextPrompt": "🏟️ Next race loading — comment to get on the track!", "teach": ["💬 Comment to become a runner on the stadium track", "🎁 Gifts = boosts, jetpacks, karts and rockets", "🏁 First three across the banner take the podium"], "gifts": ["⚡ BOOST!", "🎒 JETPACK!", "🚀 ROCKET RIDE!"], "like": "❤️ crowd roar", "comment": "🏃 on the track!", "mood": {"idle": "😤", "small": "😄", "medium": "🤩", "large": "😱", "end": "🥇"}, "moodPos": "top:356px;right:22px", "end": ["ceremony"], "rank":true,"combo": "CROWD SURGE",hero:function(s){var o=s.order||[];var lead=o.length?o[0].dist:0;
 return{k:'👑 '+(s.leader||'—'),v:Math.max(0,(s.raceDistanceM||100)-lead),suf:'m to go',sub:o[1]?('P2 '+o[1].name+' · '+Math.max(0,Math.round((o[0].dist-o[1].dist)*10)/10)+'m back'):'comment to join',key:s.leader||''};},tension:function(s){var o=s.order||[];if(s.phase!=='race'||o.length<2)return'';
 var left=(s.raceDistanceM||100)-o[0].dist,gap=o[0].dist-o[1].dist;
 if(left<15&&gap<4)return'🏁 BANNER IN SIGHT — '+o[1].name+' could steal it!';
 if(gap<1.5)return'⚔️ SHOULDER TO SHOULDER — dead heat brewing!';
 if(left<30)return'🔥 LAST '+Math.round(left)+'m — gifts now or never!';
 return'';},recap:function(s){return '🥇 Podium decided in race #'+(s.raceNumber||1)+' · '+(s.finishers?s.finishers.length:0)+' finishers home';}};
  var scene = document.getElementById(CFG.p + '-scene');
  if (!scene || !window.TikLive) return;
  var reactEl = document.querySelector(CFG.react) || scene;
  function mk(cls, html) { var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; }
  var root = mk('p2-root p2-' + CFG.side + ' p2-prompt-' + CFG.promptStyle);
  root.style.setProperty('--p2a', CFG.a); root.style.setProperty('--p2a2', CFG.a2);
  // parallax ambient: 3 depth layers, far = small/blurred/slow, near = big/fast
  for (var L = 0; L < 3; L++) {
    var layer = mk('p2-ambient p2-amb-' + L);
    for (var i = 0; i < 7; i++) {
      var sp = document.createElement('span');
      sp.textContent = CFG.glyphs[(i + L) % CFG.glyphs.length];
      sp.style.left = ((i * 149 + L * 67) % 96) + '%';
      sp.style.top = ((i * 211 + L * 113) % 88) + '%';
      sp.style.animationDuration = (9 + L * -2.2 + (i % 4) * 1.7) + 's';
      sp.style.animationDelay = (-(i * 1.9 + L)) + 's';
      layer.appendChild(sp);
    }
    root.appendChild(layer);
  }
  var pcanvas = document.createElement('canvas'); pcanvas.className = 'p2-particles'; root.appendChild(pcanvas);
  var hero = mk('p2-hero', '<div class="p2-hero-k"></div><div class="p2-hero-v"><span class="p2-hero-num">0</span><span class="p2-hero-suf"></span></div><div class="p2-hero-sub"></div>');
  var prompt = mk('p2-prompt', CFG.prompt);
  var tension = mk('p2-tension'); tension.style.display = 'none';
  var combo = mk('p2-combo'); combo.style.display = 'none';
  var mood = mk('p2-mood', CFG.mood.idle); mood.style.cssText = CFG.moodPos;
  var teach = mk('p2-teach', '<div class="p2-teach-t">HOW TO PLAY</div><div class="p2-teach-line"></div><div class="p2-teach-dots"></div>');
  var recap = mk('p2-recap'); recap.style.display = 'none';
  var callout = mk('p2-callout'); callout.style.display = 'none';
  var mute = document.createElement('button'); mute.type = 'button'; mute.className = 'p2-mute';
  function muteLabel() { mute.textContent = (window.TikLive.audio.isMuted() ? '🔇 SFX off' : '🔊 SFX on'); }
  muteLabel();
  mute.addEventListener('click', function (e) { e.stopPropagation(); window.TikLive.audio.setMuted(!window.TikLive.audio.isMuted()); muteLabel(); });
  [hero, prompt, tension, combo, mood, teach, recap, callout, mute].forEach(function (el) { root.appendChild(el); });
  scene.appendChild(root);
  var heroK = hero.querySelector('.p2-hero-k'), heroNum = hero.querySelector('.p2-hero-num'),
      heroSuf = hero.querySelector('.p2-hero-suf'), heroSub = hero.querySelector('.p2-hero-sub');

  // ---- synth SFX tiers (own voice per game; respects engine mute) ----
  var actx = null, lastTick = 0;
  function note(freq, dur, delay, slide) {
    if (window.TikLive.audio.isMuted()) return;
    try {
      if (!actx) { var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; actx = new AC(); }
      if (actx.state === 'suspended') actx.resume().catch(function () {});
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = CFG.wave; o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
      g.gain.setValueAtTime(0.055, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) { /* audio never breaks the game */ }
  }
  function sfx(kind, tier, comboN) {
    var s = CFG.scale, lift = 1 + Math.min(comboN || 0, 10) * 0.03;
    if (kind === 'like') { var now = Date.now(); if (now - lastTick < 350) return; lastTick = now; note(s[2] * lift, 0.09, 0, s[3] * lift); }
    else if (kind === 'comment') note(s[1] * lift, 0.12, 0, s[2] * lift);
    else if (kind === 'gift' && tier === 'small') { note(s[2] * lift, 0.16, 0); note(s[3] * lift, 0.2, 0.09); }
    else if (kind === 'gift' && tier === 'medium') { [0, 2, 3].forEach(function (ix, i) { note(s[ix] * lift, 0.22, i * 0.09); }); }
    else if (kind === 'gift') { note(s[0], 0.5, 0, s[4] * lift); [2, 3, 4].forEach(function (ix, i) { note(s[ix] * lift, 0.4, 0.16 + i * 0.1); }); }
    else if (kind === 'end') { [0, 1, 2, 3, 4].forEach(function (ix, i) { note(s[ix], 0.42, i * 0.13); }); }
    else note(s[1], 0.14, 0, s[2]);
  }

  // ---- particles with gravity ----
  var parts = [], raf = null;
  function burst(xPct, yPct, n, power) {
    var w = scene.clientWidth || 1032, h = scene.clientHeight || 900;
    if (pcanvas.width !== w) { pcanvas.width = w; pcanvas.height = h; }
    var cols = [CFG.a, CFG.a2, '#ffffff', '#facc15'];
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2, sp = (1.5 + Math.random() * 5) * (power || 1);
      parts.push({ x: w * xPct / 100, y: h * yPct / 100, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 4.2 * (power || 1),
        r: 5 + Math.random() * 9, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35,
        life: 1, decay: 0.008 + Math.random() * 0.012, c: cols[i % cols.length] });
    }
    if (!raf) raf = requestAnimationFrame(tickParts);
  }
  function tickParts() {
    var ctx = pcanvas.getContext('2d'); if (!ctx) { raf = null; return; }
    ctx.clearRect(0, 0, pcanvas.width, pcanvas.height);
    parts = parts.filter(function (p) { return p.life > 0 && p.y < pcanvas.height + 40; });
    parts.forEach(function (p) {
      p.vy += 0.24; p.vx *= 0.985; p.vy *= 0.992; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (CFG.particle === 'rect') ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      else if (CFG.particle === 'glyph') { ctx.font = (p.r * 2.4) + 'px serif'; ctx.textAlign = 'center'; ctx.fillText(CFG.pg, 0, 0); }
      else if (CFG.particle === 'star') { ctx.beginPath(); for (var k = 0; k < 5; k++) { var a1 = k * 1.2566 - 1.57, a2 = a1 + 0.628; ctx.lineTo(Math.cos(a1) * p.r, Math.sin(a1) * p.r); ctx.lineTo(Math.cos(a2) * p.r * 0.45, Math.sin(a2) * p.r * 0.45); } ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, p.r * 0.62, 0, 6.29); ctx.fill(); ctx.globalAlpha *= 0.5; ctx.beginPath(); ctx.arc(-p.r * 0.25, -p.r * 0.25, p.r * 0.22, 0, 6.29); ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.restore();
    });
    raf = parts.length ? requestAnimationFrame(tickParts) : null;
    if (!raf) ctx.clearRect(0, 0, pcanvas.width, pcanvas.height);
  }

  // ---- floating score text / callouts / mood / shake ----
  function floater(text, tier) {
    var olds = root.querySelectorAll('.p2-float');
    olds.forEach(function (o) { if (o.textContent === text) o.remove(); }); /*PASS8 dedupe*/
    olds = root.querySelectorAll('.p2-float');
    for (var oi = 0; oi < olds.length - 1; oi++) olds[oi].remove();
    olds = root.querySelectorAll('.p2-float'); /*PASS8 lane recount*/
    var f = mk('p2-float p2-float-' + (tier || 'small'), text);
    var x = 50;
    f.style.left = x + '%'; f.style.top = (46 + Math.min(olds.length, 1) * 10) + '%';
    root.appendChild(f); setTimeout(function () { f.remove(); }, 1750);
    return x;
  }
  var callTimer = null;
  function showCallout(text) {
    callout.textContent = text; callout.style.display = 'block';
    callout.classList.remove('p2-pop'); void callout.offsetWidth; callout.classList.add('p2-pop');
    clearTimeout(callTimer); callTimer = setTimeout(function () { callout.style.display = 'none'; }, 2600);
  }
  var moodTimer = null;
  function setMood(face, holdMs) {
    mood.textContent = face; mood.classList.remove('p2-mood-pop'); void mood.offsetWidth; mood.classList.add('p2-mood-pop');
    clearTimeout(moodTimer);
    moodTimer = setTimeout(function () { mood.textContent = CFG.mood.idle; }, holdMs || 2400);
  }
  function shake(level) {
    scene.classList.remove('p2-shake-med', 'p2-shake-large'); void scene.offsetWidth;
    scene.classList.add('p2-shake-' + level);
    setTimeout(function () { scene.classList.remove('p2-shake-' + level); }, level === 'large' ? 620 : 420);
  }
  function react(tier, xPct) {
    // anticipation squash -> stretch overshoot -> settle; look-at tilts toward the event
    reactEl.style.setProperty('--p2tilt', ((xPct - 50) / 50 * 4).toFixed(1) + 'deg');
    reactEl.classList.remove('p2-react-small', 'p2-react-medium', 'p2-react-large');
    void reactEl.offsetWidth;
    reactEl.classList.add('p2-react-' + tier);
    setTimeout(function () { reactEl.classList.remove('p2-react-' + tier); }, tier === 'large' ? 950 : 700);
  }

  // ---- attract teaching: rotates until the first real event, then yields to the prompt ----
  var teachIx = 0, taught = false;
  var teachLine = teach.querySelector('.p2-teach-line'), teachDots = teach.querySelector('.p2-teach-dots');
  function renderTeach() {
    teachLine.textContent = CFG.teach[teachIx % CFG.teach.length];
    teachDots.textContent = CFG.teach.map(function (_, i) { return i === teachIx % CFG.teach.length ? '●' : '○'; }).join(' ');
  }
  renderTeach();
  var teachTimer = setInterval(function () { teachIx++; renderTeach(); }, 3400);
  function endTeach() { if (taught) return; taught = true; clearInterval(teachTimer); teach.classList.add('p2-teach-done'); setTimeout(function () { teach.remove(); }, 700); }
  setTimeout(endTeach, 45000);

  // ---- idle variety ----
  setInterval(function () {
    if (document.hidden) return;
    var cls = ['p2-idle-a', 'p2-idle-b', 'p2-idle-c'][Math.floor(Math.random() * 3)];
    reactEl.classList.add(cls); setTimeout(function () { reactEl.classList.remove(cls); }, 1400);
    if (Math.random() < 0.4) setMood([CFG.mood.idle, '👀', '✨'][Math.floor(Math.random() * 3)], 1600);
  }, 5200);

  // ---- combo chain ----
  var comboN = 0, lastEventAt = 0, comboTimer = null;
  function bumpCombo() {
    var now = Date.now();
    comboN = (now - lastEventAt < 3500) ? comboN + 1 : 1;
    lastEventAt = now;
    if (comboN >= 2) {
      combo.textContent = '🔥 ' + CFG.combo + ' ×' + comboN;
      combo.style.display = 'block';
      combo.classList.remove('p2-pop'); void combo.offsetWidth; combo.classList.add('p2-pop');
      if (comboN === 5 || comboN === 10 || comboN === 20) { showCallout('🔥 ×' + comboN + ' ' + CFG.combo + '!'); burst(50, 38, 34, 1.15); }
    }
    clearTimeout(comboTimer);
    comboTimer = setTimeout(function () { comboN = 0; combo.style.display = 'none'; }, 3600);
    return comboN;
  }

  // ---- event juice (observe only) ----
  window.TikLive.on('*', function (ev) {
    try {
      endTeach();
      var name = (ev.viewer && ev.viewer.name) || 'Viewer';
      var n = bumpCombo();
      if (ev.type === 'gift') {
        var tier = ev.tier || window.TikLive.tier(ev.coins);
        var label = tier === 'large' ? CFG.gifts[2] : tier === 'medium' ? CFG.gifts[1] : CFG.gifts[0];
        var x = floater(label + ' ' + name + ' +' + (ev.coins || 0), tier);
        burst(x, 58, tier === 'large' ? 46 : tier === 'medium' ? 28 : 14, tier === 'large' ? 1.5 : tier === 'medium' ? 1.15 : 0.85);
        react(tier, x); setMood(CFG.mood[tier], tier === 'large' ? 3600 : 2400);
        if (tier === 'large') { shake('large'); showCallout(label + ' — ' + name + '!'); }
        else if (tier === 'medium') shake('med');
        sfx('gift', tier, n);
      } else if (ev.type === 'like') {
        var x2 = floater(CFG.like + ' +' + (ev.count || 1), 'small');
        burst(x2, 62, 12, 0.7); react('small', x2); sfx('like', null, n);
      } else if (ev.type === 'comment') {
        var x3 = floater(name + ' ' + CFG.comment, 'small');
        burst(x3, 60, 10, 0.65); react('small', x3); setMood(CFG.mood.small, 1600); sfx('comment', null, n);
      } else if (ev.type === 'follow' || ev.type === 'share' || ev.type === 'join') {
        var x4 = floater((ev.type === 'follow' ? '➕ ' : ev.type === 'share' ? '🔁 ' : '👋 ') + name, 'medium');
        burst(x4, 58, 26, 1); react('medium', x4); setMood(CFG.mood.medium, 2000); sfx('other', null, n);
      }
    } catch (e) { /* juice must never break the game */ }
  });

  // ---- hero / tension / rank / end-state polling (read-only) ----
  var shownVal = 0, targetVal = 0, lastKey = null, lastPhase = null, lastTension = '';
  function tweenNum() {
    shownVal += (targetVal - shownVal) * 0.5;
    if (Math.abs(targetVal - shownVal) < 1.5) shownVal = targetVal;
    heroNum.textContent = Math.round(shownVal).toLocaleString('en-US');
    if (shownVal !== targetVal) requestAnimationFrame(tweenNum);
  }
  setInterval(function () {
    try {
      var s = window.__tiklive && window.__tiklive.state();
      if (!s) return;
      var h = CFG.hero(s);
      heroK.textContent = h.k; heroSuf.textContent = h.suf || ''; heroSub.textContent = h.sub || '';
      if (h.v !== targetVal) { targetVal = h.v; requestAnimationFrame(tweenNum); }
      if (CFG.rank && h.key && lastKey !== null && h.key !== lastKey && CFG.end.indexOf(s.phase) < 0) {
        showCallout('👑 NEW LEADER — ' + h.key + '!');
        hero.classList.remove('p2-flip'); void hero.offsetWidth; hero.classList.add('p2-flip');
        burst(CFG.side === 'right' ? 78 : 22, 24, 36, 1.1); sfx('other', null, comboN);
      }
      if (h.key) lastKey = h.key;
      var t = CFG.tension(s) || '';
      if (t !== lastTension) {
        lastTension = t;
        tension.textContent = t; tension.style.display = t ? 'block' : 'none';
        if (t) { tension.classList.remove('p2-pop'); void tension.offsetWidth; tension.classList.add('p2-pop'); }
      }
      var ended = CFG.end.indexOf(s.phase) >= 0;
      root.classList.toggle('p2-ended', ended);
      prompt.textContent = ended ? CFG.nextPrompt : CFG.prompt;
      if (lastPhase !== null && ended && CFG.end.indexOf(lastPhase) < 0) {
        recap.textContent = CFG.recap(s); recap.style.display = 'block';
        recap.classList.remove('p2-pop'); void recap.offsetWidth; recap.classList.add('p2-pop');
        burst(28, 42, 36, 1.4); burst(72, 42, 36, 1.4); burst(50, 30, 30, 1.2);
        setMood(CFG.mood.end, 5000); shake('med'); sfx('end', null, 0);
        setTimeout(function () { recap.style.display = 'none'; }, 7000);
      }
      lastPhase = s.phase;
    } catch (e) { /* read-only poll */ }
  }, 380);
})();


/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // stadium stand silhouette + floodlights
  R(320,1440,745,150,10,'rgba(8,47,73,.9)');
  for(var i=0;i<90;i++){C(340+(i%18)*41,1470+Math.floor(i/18)*26,9,['#f87171','#facc15','#38bdf8','#f8fafc','#4ade80'][i%5]);}
  floodlight(360,1590,t); floodlight(1025,1590,t+1);
  // track foreground lanes
  R(0,1640,1080,245,0,'#9a3412');
  for(var j=0;j<5;j++){L(0,1688+j*48,1080,1688+j*48,6,'rgba(255,255,255,.8)');T(''+(j+1),335,1678+j*48,30,'rgba(255,255,255,.85)');}
  for(var k=0;k<36;k++)E(320+((k*197)%740),1660+((k*83)%210),12,4,'rgba(69,26,3,.35)');
  hurdle(560,1765,1); hurdle(860,1815,.9);
  cone(420,1845,.9); cone(990,1735,.8);
  sign(545,1662,300,56,'🏁 FINISH →','#f8fafc','#9a3412');
  runner(680,1808,1,'#dc2626',t); runner(825,1852,.85,'#2563eb',t+2);
  person(470,1818,.9,'#c68642','#facc15','#111827','#111',t,'cap');
  pennants(320,1432,1065,1432,t,['#dc2626','#f8fafc','#2563eb','#facc15']);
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
