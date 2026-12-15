/* Silent Ward — 3D-horror asylum escape as a CSS stand-in. The party
   flees room by room; chat votes LEFT/RIGHT at each fork (the
   streamer can overrule with clicks/keys), likes push the escape
   progress, and gifts are the masked killer's tools: whisper,
   appear behind you, attack, hunt. Reach the exit to win; lose all
   hits and he catches you. */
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
    gameId: '100-silent-ward',
    // Run structure (suggested defaults — not stated on the page).
    roomsPerRun: 4,               // prompt suggests 4–6 rooms per run
    roomNames: ['Reception', 'Ward A', 'Hydrotherapy', 'Morgue Corridor',
      'Isolation Wing', 'The Exit Hall'],
    walkMs: 1150,                 // TEST-SHORTENED (real: 30000 per room —
                                  // 2–4 minute runs)
    introAutoStartMs: 5000,       // unattended fallback: run auto-starts
                                  // (0 = wait for a viewer; may stall OBS)
    ceremonyMs: 3200,             // TEST-SHORTENED (real: 15000 results)
    // Join + vote keywords (suggested defaults, shown on screen).
    joinKeywords: ['escape', 'run'],
    leftKeyword: 'left',
    rightKeyword: 'right',
    // Fork voting: votes can be cast while walking the room; at the
    // fork, a side with voteLockVotes votes locks after a short delay.
    // Streamer click/arrow keys always pre-empt the vote. If nobody
    // decides, the auto-door fallback opens the majority door (tie or
    // no votes: autoDoorSide) so OBS never stalls. Gifts never
    // trigger the fallback. autoDoorMs 0 disables it.
    voteLockVotes: 3,
    voteLockDelayMs: 450,
    autoDoorMs: 2600,             // TEST-SHORTENED (real: 10000)
    autoDoorSide: 'left',         // flip to 'right' if you prefer
    showDoorClue: true,           // light under the safe door; flip false
                                  // for a blind 50/50 fork
    wrongDoorHits: 1,             // ambush cost, then you push through
    // Survival.
    hitsToCatch: 3,               // 3 hits = caught
    nerveMax: 100,
    appearNerveDamage: 25,        // medium gift: -25 nerve; nerve 0 = -1 hit
    attackHits: 1,                // large gift: -1 hit
    // Gift -> killer mapping (suggested defaults). Engine tiers are
    // small/medium/large; the prompt's "largest tier" hunt is a coin
    // threshold above large.
    huntCoinsThreshold: 2000,     // gift >= 2000 coins = hunt mode
    huntMs: 3000,                 // TEST-SHORTENED (real: 10000 chase)
    huntCooldownMs: 8000,         // TEST-SHORTENED (real: 30000 global)
    huntEnergyNeeded: 60,         // likes + RUN comments to outrun him
    runEnergy: 30,                // per RUN comment during a hunt
    streamerRunEnergy: 30,        // per Space press during a hunt
    killerEventGapMs: 650,        // min gap between killer events; extras
                                  // queue FIFO and carry over, never drop
    jumpScareEnabled: true,       // flip false for sensitive audiences:
                                  // appear becomes whisper + nerve only
    // Likes: escape progress. Every 100 likes unlocks the door sooner
    // (+50 room progress); likes also feed hunt energy.
    likesPerUnlock: 100,
    unlockProgress: 50,
    // Seeded safe doors: same seed = same door pattern, so the test
    // sequence votes correctly deterministically. The seed advances
    // across runs. Flip randomizeSeedOnLoad for a fresh pattern.
    rngSeed: 100,
    randomizeSeedOnLoad: false,
    leaderboardRows: 5,
    saveIntervalMs: 30000
  };
  var WHISPERS = ['…behind you…', '…stay quiet…', '…I can hear you…',
    '…no way out…', '…run…'];

  // ------------------------------------------------------------ state
  var state = freshState();
  /* pass14: host goal target (config 0/unset = original default) */
  var goalDefault14 = SETTINGS.huntEnergyNeeded;
  function refreshGoal14() { var v = (window.TikLive && typeof TikLive.goalTarget === 'function') ? TikLive.goalTarget(goalDefault14) : goalDefault14;
    SETTINGS.huntEnergyNeeded = (isFinite(v) && v > 0) ? Math.max(1, Math.round(v)) : goalDefault14; }
  refreshGoal14();
  function freshState() {
    return {
      phase: 'intro',             // intro -> walk -> fork -> ceremony …
      room: 0,
      roomsCleared: 0,
      progress: 0,                // 0–100 across the current room
      safeDoor: 'left',
      votes: {},                  // name -> 'left' | 'right' (this room)
      forkOpenedAt: 0,
      lockAt: 0,
      forkResolved: false,
      hits: SETTINGS.hitsToCatch,
      nerve: SETTINGS.nerveMax,
      party: {},                  // name -> true (survivors)
      lanterns: {},               // name -> true (followers with lanterns)
      viewers: {},
      helpers: {},                // name -> helper score this run
      summoners: {},              // name -> coins summoning the killer
      killerQueue: [],            // pending killer events, never dropped
      killerBusyUntil: 0,
      lastKillerAt: 0,
      whisperIdx: 0,
      hunt: { active: false, endsAt: 0, energy: 0, summoner: null },
      huntCooldownUntil: 0,
      threatSpike: 0,
      revealUntil: 0,
      outcome: null,              // 'escaped' | 'caught'
      runsEscaped: 0, runsCaught: 0, bestRooms: 0, // persisted
      runNumber: 1,
      lastEvent: null,
      rngState: SETTINGS.randomizeSeedOnLoad
        ? (Date.now() % 2147483647) : SETTINGS.rngSeed,
      introStartedAt: Date.now(),
      ceremonyEndsAt: 0,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var summonersBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var helpersBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var escapeBar = TikLive.progressBar('🏃 ESCAPE PROGRESS');
  var threatBar = TikLive.progressBar('🎭 KILLER THREAT');
  var $ = function (id) { return document.getElementById(id); };
  $('sw-feed').appendChild(feed.root);
  $('sw-summoners').appendChild(summonersBoard.root);
  $('sw-helpers').appendChild(helpersBoard.root);
  $('sw-escape-bar').appendChild(escapeBar.root);
  $('sw-threat-bar').appendChild(threatBar.root);

  // ------------------------------------------------------------ helpers
  function setMoment(t) { $('sw-moment').textContent = t; }
  function setStatus(t) { $('sw-status').textContent = t; }
  function now() { return Date.now(); }
  function rng() { // mulberry32, state carried in state.rngState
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
  function addHelper(name, pts) {
    state.helpers[name] = (state.helpers[name] || 0) + pts;
  }
  function burst(emoji) {
    var fx = $('sw-fx');
    for (var i = 0; i < 7; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'sw-burst';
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
  function voteTally() {
    var t = { left: 0, right: 0 };
    Object.keys(state.votes).forEach(function (n) { t[state.votes[n]]++; });
    return t;
  }
  function threat() {
    var base = state.phase === 'intro' ? 8 : 14 + state.room * 11;
    if (state.hunt.active) base += 38;
    return Math.max(0, Math.min(100, Math.round(base + state.threatSpike)));
  }

  // ------------------------------------------------------------ run flow
  function startRun() {
    refreshGoal14(); /*pass14 goal*/
    state.room = 1;
    state.roomsCleared = 0;
    state.hits = SETTINGS.hitsToCatch;
    state.nerve = SETTINGS.nerveMax;
    state.helpers = {};
    state.summoners = {};
    state.hunt = { active: false, endsAt: 0, energy: 0, summoner: null };
    state.outcome = null;
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.comebackUsed = false; } // depth: BREATHE re-arms per run
    $('sw-ceremony').classList.add('hidden');
    $('sw-scene').classList.remove('hunting');
    feed.push({ viewer: null, text: '🏥 Run #' + state.runNumber +
      ' — escape ' + SETTINGS.roomsPerRun + ' rooms. He is listening…' });
    startRoom();
  }
  function startRoom() {
    state.phase = 'walk';
    state.progress = 0;
    state.votes = {};
    state.forkOpenedAt = 0;
    state.lockAt = 0;
    state.forkResolved = false;
    state.safeDoor = rng() < 0.5 ? 'left' : 'right';
    var name = SETTINGS.roomNames[Math.min(state.room - 1,
      SETTINGS.roomNames.length - 1)];
    $('sw-room-name').textContent = '🚪 Room ' + state.room + ' — ' + name +
      (state.room >= SETTINGS.roomsPerRun ? ' (EXIT beyond!)' : '');
    setStatus('🏃 Crossing ' + name + '… vote LEFT or RIGHT for the fork!' +
      (SETTINGS.showDoorClue ? ' Watch for light under a door.' : ''));
    setMoment('🎭 He stalks somewhere in the dark — gifts make him act!');
    renderAll();
  }
  function openFork() {
    state.phase = 'fork';
    state.progress = 100;
    state.forkOpenedAt = now();
    var t = voteTally();
    if (Math.max(t.left, t.right) >= SETTINGS.voteLockVotes) {
      state.lockAt = now() + SETTINGS.voteLockDelayMs;
    }
    setStatus('🚪🚪 FORK! Comment LEFT or RIGHT — ' + SETTINGS.voteLockVotes +
      ' votes locks the door!' +
      (SETTINGS.showDoorClue ? ' One door has light beneath it…' : ''));
    setMoment('🤔 Which door? The wrong one has him behind it…');
    TikLive.audio.beep(330, 180);
    renderAll();
  }
  function resolveDoor(side, source) {
    if (state.phase !== 'fork' || state.forkResolved) return;
    state.forkResolved = true;
    var correct = side === state.safeDoor;
    Object.keys(state.votes).forEach(function (n) {
      if (state.votes[n] === state.safeDoor) addHelper(n, 5);
    });
    state.roomsCleared = state.room;
    state.lastEvent = { type: 'door', side: side, correct: correct,
      source: source, room: state.room };
    if (correct) {
      feed.push({ viewer: null, text: '✅ ' + side.toUpperCase() +
        ' door — clear! Room ' + state.room + ' escaped (' + source + ').' });
      $('sw-last').textContent = '✅ The ' + side +
        ' door creaks open on an empty corridor — room ' + state.room +
        ' cleared!';
      setMoment('😮‍💨 Clear! Keep moving…');
      TikLive.audio.pop();
      burst('✅');
    } else {
      state.hits -= SETTINGS.wrongDoorHits;
      state.nerve = Math.max(0, state.nerve - 20);
      state.threatSpike = 34;
      showKiller('lunge', 950);
      feed.push({ viewer: null, text: '🎭 AMBUSH behind the ' +
        side.toUpperCase() + ' door! -' + SETTINGS.wrongDoorHits +
        ' hit (' + state.hits + ' left).' });
      $('sw-last').textContent = '🎭 He was behind the ' + side +
        ' door! The party shoves past — ' + state.hits + ' hit(s) left!';
      setMoment('😱 AMBUSH! He nearly had you!');
      TikLive.audio.sad();
      burst('🎭');
    }
    if (state.hits <= 0) { endRun('caught'); return; }
    if (state.room >= SETTINGS.roomsPerRun) { endRun('escaped'); return; }
    state.room++;
    startRoom();
  }
  function endRun(outcome) {
    if (state.phase === 'ceremony') return;
    state.phase = 'ceremony';
    state.outcome = outcome;
    state.ceremonyEndsAt = now() + SETTINGS.ceremonyMs;
    state.hunt.active = false;
    $('sw-scene').classList.remove('hunting');
    if (outcome === 'escaped') state.runsEscaped++; else state.runsCaught++;
    state.bestRooms = Math.max(state.bestRooms, state.roomsCleared);
    var helpers = Object.keys(state.helpers).sort(function (a, b) {
      return state.helpers[b] - state.helpers[a];
    }).slice(0, 3);
    var summoners = Object.keys(state.summoners).sort(function (a, b) {
      return state.summoners[b] - state.summoners[a];
    });
    var hero = helpers.length ? helpers[0] : null;
    var cer = $('sw-ceremony');
    cer.className = outcome === 'caught' ? 'caught' : '';
    $('sw-ceremony-emoji').textContent = outcome === 'escaped'
      ? '🌅🏃🎉' : '🎭😱🌑';
    $('sw-ceremony-title').textContent = outcome === 'escaped'
      ? 'YOU ESCAPED THE WARD!' : 'CAUGHT IN THE WARD!';
    $('sw-ceremony-face').innerHTML = hero && state.viewers[hero]
      ? TikLive.avatarHTML(state.viewers[hero], 190) : '';
    $('sw-ceremony-sub').textContent = (outcome === 'escaped'
      ? '🌅 Dawn air! All ' + SETTINGS.roomsPerRun +
        ' rooms cleared with ' + state.hits + ' hit(s) to spare.'
      : '🎭 The mask fills the doorway… ' + state.roomsCleared + ' of ' +
        SETTINGS.roomsPerRun + ' rooms cleared.') +
      (summoners.length ? ' Top summoner: ' + summoners[0] + ' (' +
        state.summoners[summoners[0]] + ' coins).' : '') +
      (hero ? ' Top helper: ' + hero + '.' : '') +
      ' Escapes ' + state.runsEscaped + ' · Caught ' + state.runsCaught +
      '. Next run soon' +
      (state.killerQueue.length ? ' — ' + state.killerQueue.length +
        ' killer event(s) carry over!' : '!');
    var medals = ['🥇', '🥈', '🥉'];
    $('sw-ceremony-stand').innerHTML = helpers.map(function (n, i) {
      return '<div class="sw-stand' + (i === 0 ? ' first' : '') + '">' +
        '<span class="sw-stand-medal">' + medals[i] + '</span>' +
        (state.viewers[n] ? TikLive.avatarHTML(state.viewers[n], 60) : '') +
        '<span class="sw-stand-name">' + TikLive.escapeHtml(n) + '</span>' +
        '<span class="sw-stand-val">🔦 ' + state.helpers[n] + ' help</span></div>';
    }).join('');
    cer.classList.remove('hidden');
    $('sw-last').innerHTML = (hero && state.viewers[hero]
      ? TikLive.avatarHTML(state.viewers[hero], 52) : '') +
      '<span>' + (outcome === 'escaped'
        ? '🌅 <b>ESCAPED!</b> The party bursts into the dawn!'
        : '🎭 <b>CAUGHT!</b> The ward keeps its secret…') +
      ' Rooms ' + state.roomsCleared + '/' + SETTINGS.roomsPerRun + '</span>';
    setMoment(outcome === 'escaped' ? '🌅 FREEDOM!' : '🎭 He got you…');
    feed.push({ viewer: null, text: outcome === 'escaped'
      ? '🌅 ESCAPED run #' + state.runNumber + '!'
      : '🎭 CAUGHT on run #' + state.runNumber + ' in room ' + state.room + '.' });
    if (outcome === 'escaped') { TikLive.audio.fanfare(); burst('🌅'); }
    else TikLive.audio.sad();
    renderAll(); save();
  }
  function checkCaught() {
    if (state.hits <= 0 && (state.phase === 'walk' || state.phase === 'fork')) {
      endRun('caught');
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ killer events
  function showKiller(cls, ms) {
    var k = $('sw-killer');
    k.className = cls;
    setTimeout(function () {
      if (!state.hunt.active && now() >= state.revealUntil) {
        k.className = 'hidden';
      }
    }, ms || 950);
  }
  function flashSummoner(viewer, label) {
    var s = $('sw-summoner');
    s.textContent = '🎭 ' + viewer.name + ' ' + label;
    s.classList.remove('hidden');
    setTimeout(function () { s.classList.add('hidden'); }, 1800);
  }
  function enqueueKiller(viewer, kind, coins) {
    rememberViewer(viewer);
    state.killerQueue.push({ viewer: { name: viewer.name,
      photoUrl: viewer.photoUrl || '' }, kind: kind, coins: coins });
    feed.push({ viewer: viewer, text: '🎁 summoned the killer (' + kind +
      ') — queue #' + state.killerQueue.length });
    renderAll();
  }
  function processKillerQueue() {
    if (state.phase !== 'walk' && state.phase !== 'fork') return;
    if (!state.killerQueue.length) return;
    var t = now();
    if (t < state.killerBusyUntil) return;
    if (t - state.lastKillerAt < SETTINGS.killerEventGapMs) return;
    // First ready event: a hunt on cooldown waits in queue (paid gifts
    // never drop) while later whispers/attacks still fire.
    var idx = -1;
    for (var i = 0; i < state.killerQueue.length; i++) {
      var item = state.killerQueue[i];
      if (item.kind === 'hunt' &&
          (state.hunt.active || t < state.huntCooldownUntil)) continue;
      idx = i;
      break;
    }
    if (idx === -1) return;
    var ev = state.killerQueue.splice(idx, 1)[0];
    state.lastKillerAt = t;
    state.killerBusyUntil = t + 900;
    state.lastEvent = { type: 'killer', kind: ev.kind,
      name: ev.viewer.name, coins: ev.coins };
    if (ev.kind === 'whisper') {
      var w = $('sw-whisper');
      w.textContent = WHISPERS[state.whisperIdx % WHISPERS.length];
      state.whisperIdx++;
      w.classList.remove('hidden');
      setTimeout(function () { w.classList.add('hidden'); }, 1600);
      $('sw-scene').classList.add('flicker');
      setTimeout(function () { $('sw-scene').classList.remove('flicker'); }, 1500);
      state.threatSpike = Math.max(state.threatSpike, 12);
      flashSummoner(ev.viewer, 'made him whisper…');
      feed.push({ viewer: ev.viewer, text: '👂 a whisper in the dark… lights flicker.' });
      setMoment('👂 ' + ev.viewer.name + '\'s gift — he whispers somewhere close…');
      TikLive.audio.beep(196, 420);
    } else if (ev.kind === 'appear') {
      var appearDmg = depthDelta().appearDamage; // depth: SNEAK/SPRINT
      state.nerve -= appearDmg;
      state.threatSpike = 30;
      flashSummoner(ev.viewer, 'made him APPEAR!');
      if (SETTINGS.jumpScareEnabled) showKiller('appear', 950);
      else {
        var w2 = $('sw-whisper');
        w2.textContent = '…right behind you…';
        w2.classList.remove('hidden');
        setTimeout(function () { w2.classList.add('hidden'); }, 1600);
      }
      feed.push({ viewer: ev.viewer, text: '😱 HE APPEARS behind the party! Nerve -' +
        appearDmg + '.' });
      setMoment('😱 ' + ev.viewer.name + ' summoned him — RIGHT BEHIND YOU!');
      TikLive.audio.thud();
      burst('😱');
      if (state.nerve <= 0) {
        state.hits--;
        state.nerve = Math.round(SETTINGS.nerveMax / 2);
        feed.push({ viewer: null, text: '💔 Nerve shattered — -1 hit (' +
          state.hits + ' left)!' });
        if (checkCaught()) { renderAll(); return; }
      }
    } else if (ev.kind === 'attack') {
      state.hits -= SETTINGS.attackHits;
      state.threatSpike = 40;
      flashSummoner(ev.viewer, 'made him ATTACK!');
      showKiller('lunge', 950);
      feed.push({ viewer: ev.viewer, text: '🩸 ATTACK! -' + SETTINGS.attackHits +
        ' hit (' + state.hits + ' left)!' });
      $('sw-last').innerHTML = TikLive.avatarHTML(
        state.viewers[ev.viewer.name] || ev.viewer, 52) +
        '<span>🩸 <b>' + TikLive.escapeHtml(ev.viewer.name) +
        '</b> sent the killer in — <b>' + state.hits + ' hit(s) left!</b></span>';
      setMoment('🩸 ATTACK! ' + ev.viewer.name + ' unleashed him!');
      TikLive.audio.thud();
      burst('🩸');
      if (checkCaught()) { renderAll(); return; }
    } else if (ev.kind === 'hunt') {
      state.hunt = { active: true, endsAt: t + SETTINGS.huntMs,
        energy: 0, summoner: ev.viewer.name };
      state.huntCooldownUntil = t + SETTINGS.huntCooldownMs;
      state.threatSpike = 45;
      flashSummoner(ev.viewer, 'started the HUNT!');
      $('sw-scene').classList.add('hunting');
      showKiller('hunting', SETTINGS.huntMs);
      feed.push({ viewer: ev.viewer, text: '🏃 HUNT MODE! Likes + RUN comments to outrun him (' +
        SETTINGS.huntEnergyNeeded + ' energy)!' });
      setStatus('🏃 HUNT! Tap likes and comment RUN — ' +
        SETTINGS.huntEnergyNeeded + ' energy to escape his grasp!');
      setMoment('🏃 ' + ev.viewer.name + ' started the hunt — RUN!');
      TikLive.audio.sad();
      burst('🏃');
    }
    renderAll();
  }
  function resolveHunt() {
    if (!state.hunt.active) return;
    var energy = state.hunt.energy;
    var summoner = state.hunt.summoner;
    state.hunt.active = false;
    $('sw-scene').classList.remove('hunting');
    if (now() >= state.revealUntil) $('sw-killer').className = 'hidden';
    if (state.phase === 'ceremony') return;
    if (energy >= SETTINGS.huntEnergyNeeded) {
      feed.push({ viewer: null, text: '😮‍💨 Outran the hunt! (' + energy +
        '/' + SETTINGS.huntEnergyNeeded + ' energy)' });
      setMoment('😮‍💨 You outran him — this time.');
      TikLive.audio.pop();
      burst('😮‍💨');
    } else {
      state.hits--;
      feed.push({ viewer: null, text: '🎭 The hunt ends in his grip — -1 hit (' +
        state.hits + ' left)! Summoned by ' + summoner + '.' });
      setMoment('🎭 He caught up during the hunt — -1 hit!');
      TikLive.audio.sad();
      burst('🎭');
      checkCaught();
    }
    renderAll();
  }

  // ------------------------------------------------------------ party
  function joinParty(viewer, withLantern) {
    rememberViewer(viewer);
    var isNew = !state.party[viewer.name];
    state.party[viewer.name] = true;
    if (isNew) addHelper(viewer.name, 10);
    if (withLantern && !state.lanterns[viewer.name]) {
      state.lanterns[viewer.name] = true;
      addHelper(viewer.name, 10);
    }
    return isNew;
  }
  function ensureRunning() {
    if (state.phase === 'intro') startRun();
  }

  /* ---- DEPTH PASS (bespoke silent-ward; escape loop unchanged):
     Candlelight charge — likes (+1 per 10), plain chat (+3, 5s
     per-viewer gate) and CANDLE pumps (+6, 5s) raise it, gifts
     (+6/+10/+14 by killer kind), shares and follows (+5) too; at
     60-99 CANDLE claims it: nerve +30, threat spike cleared, and
     +15 room progress while walking (+20 hunt energy in a hunt);
     the claimer joins the party. At 100 unspent a BLACKOUT: nerve
     -20 (floored at 10), room progress halved, threat spike +25 —
     hits and cleared rooms are never taken. SNEAK vs SPRINT tactic
     vote, first to 3 distinct, switchable, 45s (sneak: walk x0.75,
     nerve regen x2, appear damage 25->12; sprint: walk x1.4, nerve
     regen x0.5, appear damage 30, RUN energy 30->45). DARKNESS
     hazard: 3 distinct viewers chanting DARKNESS (or the periodic
     armed darkness, party 3+) vs RELIGHT x3 distinct in 8s (+10
     charge) or it bites (nerve -15 floored at 10, charge -15,
     progress halved). BREATHE x3 comeback: at 1 hit left BREATHE
     x3 distinct restores +1 hit and +40 nerve (+20 hunt energy) —
     once per run, re-armed at each run start. A GOLDEN KEY to
     claim (KEY: shield vs the next blackout/darkness bite, nerve
     +20, killer revealed 2.5s, claimer joins) every 5 gifts. Ward
     Crew XP ranks persisted in localStorage. All depth words
     exact-match (case-insensitive) and are intercepted BEFORE the
     ESCAPE/RUN join and LEFT/RIGHT vote paths, so a depth word
     never joins or votes by itself (only a successful CANDLE/KEY
     benefit joins the party); inactive RELIGHT/BREATHE/KEY are
     no-ops with no XP. This game has no read-aloud/speech, so no
     depth word is ever spoken. ---- */
  var CREW_KEY = TikLive.roomKey('100-silent-ward-crew');
  var D = { charge: 0, candleClaims: 0, overflows: 0, overflowUntil: 0,
    sneakVotes: 0, sprintVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, relight: null,
    relightWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    goldenPending: 0, keyClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    fans: {}, rankUps: 0, chatAt: {}, candleAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans = savedCrew; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Survivor', 'Lantern Bearer', 'Ward Runner', 'Night Guide', 'Dawn Walker'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the ward crew.' }); }
    saveCrew();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  // Depth tactic deltas applied to the real walk/nerve/RUN numbers.
  function depthDelta() {
    var d = { walkMult: 1, nerveRegenMult: 1,
      appearDamage: SETTINGS.appearNerveDamage, runEnergy: SETTINGS.runEnergy };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'sneak') { d.walkMult = 0.75; d.nerveRegenMult = 2; d.appearDamage = 12; }
    else if (D.mode === 'sprint') { d.walkMult = 1.4; d.nerveRegenMult = 0.5;
      d.appearDamage = 30; d.runEnergy = 45; }
    return d;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '🗝️ The golden key shields the party from the ' + reason + '.' });
    renderDepth();
    return true;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🕯️💨 Candlelight hit 100 unspent — BLACKOUT!' });
      if (!consumeShield('blackout')) {
        state.nerve = Math.max(10, state.nerve - 20);
        if (state.phase === 'walk') state.progress = Math.floor(state.progress / 2);
        state.threatSpike = Math.max(state.threatSpike, 25);
        setMoment('🌑 BLACKOUT! Nerve -20, progress halved — claim CANDLE at 60-99!');
        feed.push({ viewer: null, text: '🌑 Blackout: nerve -20 (floored at 10), room progress halved, threat spikes (hits and rooms safe).' });
        TikLive.audio.sad();
        renderAll();
      }
    } else D.charge += n;
    renderDepth();
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback || D.comebackUsed) return;
    if (state.phase !== 'walk' && state.phase !== 'fork') return;
    if (state.hits > 1) return;
    D.comeback = { by: {}, count: 0, voters: [] };
    feed.push({ viewer: null, text: '😮‍💨 One hit left — chat comeback: BREATHE x3 to restore a hit and steady the party!' });
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.relight = { by: {}, count: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    setMoment('🌑 DARKNESS swallows the ward! Chat RELIGHT x3 in 8s!');
    feed.push({ viewer: null, text: '🌑 DARKNESS' +
      (caller ? ' (called in by ' + caller + ')' : '') +
      ' — chat: RELIGHT x3 in 8s or the dark bites!' });
    renderDepth();
  }
  function hazardBite() {
    D.relight = null; D.hazardWins++;
    if (consumeShield('darkness')) return;
    D.charge = Math.max(0, D.charge - 15);
    state.nerve = Math.max(10, state.nerve - 15);
    if (state.phase === 'walk') state.progress = Math.floor(state.progress / 2);
    setMoment('🌑 The darkness bites — nerve -15, candlelight -15, progress halved!');
    feed.push({ viewer: null, text: '🌑 Darkness bite: nerve -15 (floored at 10), candlelight -15, room progress halved (hits and rooms safe).' });
    TikLive.audio.sad();
    renderAll();
  }
  function resetDepthAll() {
    D.charge = 0; D.candleClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.sneakVotes = 0; D.sprintVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.relight = null;
    D.relightWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.goldenPending = 0; D.keyClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0;
    D.fans = {}; D.rankUps = 0; D.chatAt = {}; D.candleAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { candle: document.getElementById('d-candle'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.candle, '🌑 BLACKOUT!', 'd-bad');
    else set(dEls.candle, D.charge >= 60 ? '🕯️ CANDLE ' + D.charge + '!' : '🕯️ candle ' + D.charge + '/60',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🤫SNEAK ' + D.sneakVotes + '·🏃SPRINT ' + D.sprintVotes +
      (D.mode === 'sneak' ? ' 🤫' : D.mode === 'sprint' ? ' 🏃' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🔦 RELIGHT ' + (D.relight ? D.relight.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context, '😮‍💨 BREATHE ' + D.comeback.count + '/3', 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🌑 DARKNESS ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🗝️ KEY ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🗝️ golden shield up', 'd-ready');
    else set(dEls.context, '🗝️ key ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Ward XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    rememberViewer(ev.viewer);
    if (word === 'CANDLE') {
      if (D.charge >= 60) {
        D.charge = 0; D.candleClaims++; awardXP(ev.viewer, 10);
        ensureRunning();
        joinParty(ev.viewer, false);
        addHelper(name, 5);
        state.nerve = Math.min(SETTINGS.nerveMax, state.nerve + 30);
        state.threatSpike = 0;
        if (state.hunt.active) state.hunt.energy += 20;
        else if (state.phase === 'walk') state.progress = Math.min(100, state.progress + 15);
        burst('🕯️');
        feed.push({ viewer: null, text: '🕯️ CANDLE! ' + name +
          ' claims the candlelight — nerve +30, threat cleared, the party hurries on!' });
        setMoment('🕯️ CANDLE! ' + name + ' lights the way — nerve steadied!');
        TikLive.audio.fanfare();
        renderAll();
      } else if (Date.now() - (D.candleAt[name] || 0) >= 5000) {
        D.candleAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🕯️ tends the candle — ' +
          (D.charge + 6) + '/60 (CANDLE claims at 60-99).' });
        addCharge(6);
      }
    } else if (word === 'SNEAK' || word === 'SPRINT') {
      var vside = word === 'SNEAK' ? 'sneak' : 'sprint';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'sneak') D.sneakVotes--; else if (prev === 'sprint') D.sprintVotes--;
        D.voters[name] = vside;
        if (vside === 'sneak') D.sneakVotes++; else D.sprintVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (vside === 'sneak' ? '🤫 SNEAK' : '🏃 SPRINT') +
          ' — SNEAK ' + D.sneakVotes + ' · SPRINT ' + D.sprintVotes +
          ' (first to 3 sets the pace).' });
        if (D.sneakVotes >= 3 || D.sprintVotes >= 3) {
          D.mode = D.sneakVotes >= 3 ? 'sneak' : 'sprint';
          D.modeUntil = Date.now() + 45000;
          D.sneakVotes = 0; D.sprintVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'sneak'
            ? '🤫 SNEAK pace for 45s — slower steps, nerve recovers twice as fast, appearances sting less!'
            : '🏃 SPRINT pace for 45s — faster rooms and RUN energy, but nerve recovers slowly!' });
          renderAll();
        }
      }
    } else if (word === 'DARKNESS') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🌑 the candles hold — no darkness right now.' });
      else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else feed.push({ viewer: ev.viewer, text: '🌑 DARKNESS ' + D.chantVotes +
          '/3 — the ward lights gutter…' });
      }
    } else if (word === 'RELIGHT') {
      if (Date.now() < D.hazardUntil && D.relight && !D.relight.by[name]) {
        D.relight.by[name] = 1; D.relight.count++;
        awardXP(ev.viewer, 5);
        if (D.relight.count >= 3) {
          D.hazardUntil = 0; D.relight = null; D.relightWins++;
          setMoment('🔦 RELIGHT — the ward lights flare back!');
          feed.push({ viewer: null, text: '🔦 RELIGHT — chat relights the ward, +10 candlelight.' });
          addCharge(10);
        } else feed.push({ viewer: ev.viewer, text: '🔦 RELIGHT ' + D.relight.count + '/3 — push back the dark!' });
      }
    } else if (word === 'BREATHE') {
      if (D.comeback && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var voters = D.comeback.voters;
          D.comeback = null; D.comebackUsed = true; D.comebackWins++;
          state.hits = Math.min(SETTINGS.hitsToCatch, state.hits + 1);
          state.nerve = Math.min(SETTINGS.nerveMax, state.nerve + 40);
          if (state.hunt.active) state.hunt.energy += 20;
          burst('😮‍💨');
          feed.push({ viewer: null, text: '😮‍💨 BREATHE — chat comeback! ' +
            voters.join(', ') + ' steady the party: +1 hit, nerve +40!' });
          setMoment('😮‍💨 BREATHE! The party finds its second wind!');
          TikLive.audio.fanfare();
          renderAll();
        } else feed.push({ viewer: ev.viewer, text: '😮‍💨 BREATHE ' + D.comeback.count + '/3 — steady now…' });
      }
    } else if (word === 'KEY') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.keyClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        ensureRunning();
        joinParty(ev.viewer, false);
        addHelper(name, 5);
        state.nerve = Math.min(SETTINGS.nerveMax, state.nerve + 20);
        state.revealUntil = Date.now() + 2500;
        burst('🗝️');
        feed.push({ viewer: null, text: '🗝️ ' + name +
          ' claims the GOLDEN KEY — nerve +20, the killer is revealed, and its shine shields the party from the next blackout or darkness.' });
        setMoment('🗝️ GOLDEN KEY! ' + name + ' takes the golden key!');
        TikLive.audio.fanfare();
        renderAll();
      }
    }
    renderDepth();
  }
  function depthGift(ev, kind) {
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '🗝️ A GOLDEN KEY glints in the corridor — chat: KEY to claim it!' });
    }
    awardXP(ev.viewer, kind === 'whisper' ? 5 : kind === 'appear' ? 8 : 20);
    addCharge(kind === 'whisper' ? 6 : kind === 'appear' ? 10 : 14);
    checkComeback();
  }
  renderDepth();
  // depth: periodic darkness, hazard expiry, tactic expiry, comeback watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var t = Date.now();
    if (Object.keys(state.party).length >= 3 &&
        (state.phase === 'walk' || state.phase === 'fork') &&
        t >= D.nextHazardAt && t >= D.hazardUntil && t - D.lastHazardAt >= 20000) startHazard(null);
    if (D.relight && t >= D.hazardUntil) hazardBite();
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ rendering
  function renderHud() {
    $('sw-room').textContent = state.phase === 'intro'
      ? '– / ' + SETTINGS.roomsPerRun
      : Math.min(state.room, SETTINGS.roomsPerRun) + ' / ' + SETTINGS.roomsPerRun;
    var hearts = '';
    for (var i = 0; i < SETTINGS.hitsToCatch; i++) {
      hearts += i < state.hits ? '❤️' : '🖤';
    }
    $('sw-hits').textContent = hearts;
    $('sw-phase').textContent = state.hunt.active ? '🏃 HUNT!'
      : state.phase === 'intro' ? '🌑 INTRO'
      : state.phase === 'walk' ? '🏃 FLEEING'
      : state.phase === 'fork' ? '🚪 FORK!' : '🏁 RESULT';
    $('sw-party-count').textContent = Object.keys(state.party).length;
    var escapePct = state.phase === 'intro' ? 0
      : ((state.roomsCleared + (state.phase === 'walk'
          ? state.progress / 100 : state.phase === 'fork' ? 1 : 0)) /
          SETTINGS.roomsPerRun) * 100;
    if (state.phase === 'ceremony' && state.outcome === 'escaped') escapePct = 100;
    escapeBar.set(Math.round(escapePct), 100);
    escapeBar.setLabel('🏃 ESCAPE — room ' + Math.max(1, state.room) +
      ' · nerve ' + Math.max(0, Math.round(state.nerve)));
    var th = threat();
    threatBar.set(th, 100);
    threatBar.setLabel(state.hunt.active
      ? '🏃 HUNT — energy ' + state.hunt.energy + '/' + SETTINGS.huntEnergyNeeded
      : '🎭 KILLER THREAT' + (now() < state.revealUntil ? ' (revealed!)' : ''));
    var banner = $('sw-banner');
    banner.className = state.hunt.active ? 'hunt'
      : state.phase === 'fork' ? 'fork'
      : state.phase === 'ceremony'
        ? (state.outcome === 'caught' ? 'caught' : 'ceremony') : '';
    banner.textContent = state.hunt.active
      ? '🏃 HUNT MODE — likes + RUN to outrun him!'
      : state.phase === 'intro' ? '💬 TYPE ESCAPE TO JOIN THE PARTY!'
      : state.phase === 'walk' ? '🏃 FLEE! Vote LEFT or RIGHT for the fork!'
      : state.phase === 'fork' ? '🚪🚪 FORK — comment LEFT or RIGHT!'
      : state.outcome === 'escaped' ? '🌅 ESCAPED — next run soon!'
      : '🎭 CAUGHT — next run soon…';
    // Doors: clue + vote counts + leading highlight.
    var t = voteTally();
    [['left', t.left], ['right', t.right]].forEach(function (pair) {
      var door = $('sw-door-' + pair[0]);
      door.className = 'sw-door' +
        (SETTINGS.showDoorClue && state.phase !== 'intro'
          ? (state.safeDoor === pair[0] ? ' safe-clue' : ' danger-clue') : '') +
        (pair[1] > 0 && pair[1] >= Math.max(t.left, t.right) ? ' leading' : '');
      $('sw-votes-' + pair[0]).textContent = pair[1] + ' vote' +
        (pair[1] === 1 ? '' : 's');
    });
    $('sw-dark').style.opacity = String(0.14 +
      Math.max(0, state.room - 1) * 0.09);
    var lanternCount = Object.keys(state.lanterns).length;
    $('sw-beam').style.width = (520 + lanternCount * 70) + 'px';
    // Party avatars following the player (cap 8 shown).
    var names = Object.keys(state.party);
    $('sw-party').innerHTML = names.slice(0, 8).map(function (n) {
      return TikLive.avatarHTML(state.viewers[n] || { name: n, photoUrl: '' }, 48);
    }).join('') + (names.length > 8
      ? '<span class="sw-party-more">+' + (names.length - 8) + '</span>' : '');
    if (now() < state.revealUntil && !state.hunt.active &&
        state.phase !== 'ceremony') {
      $('sw-killer').className = 'revealed';
    }
  }
  function renderBoards() {
    function rows(table) {
      return Object.keys(table).map(function (n) {
        return { name: n, photoUrl: state.viewers[n] ? state.viewers[n].photoUrl : '',
          value: table[n], color: TikLive.colorFor(n) };
      }).sort(function (a, b) { return b.value - a.value; })
        .slice(0, SETTINGS.leaderboardRows);
    }
    summonersBoard.render(rows(state.summoners));
    helpersBoard.render(rows(state.helpers));
  }
  function renderAll() { renderHud(); renderBoards(); }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({ runNumber: state.runNumber, runsEscaped: state.runsEscaped,
      runsCaught: state.runsCaught, bestRooms: state.bestRooms });
  }
  function restore() {
    var saved = store.load();
    if (!saved) return;
    state.runNumber = saved.runNumber || 1;
    state.runsEscaped = saved.runsEscaped || 0;
    state.runsCaught = saved.runsCaught || 0;
    state.bestRooms = saved.bestRooms || 0;
  }

  // ------------------------------------------------------------ events
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    if (state.phase === 'walk') {
      state.progress = Math.min(100, state.progress +
        batch * (SETTINGS.unlockProgress / SETTINGS.likesPerUnlock));
      if (batch >= SETTINGS.likesPerUnlock) {
        feed.push({ viewer: null, text: '❤️ ' + batch +
          ' likes — the next door unlocks sooner!' });
      }
    }
    if (state.hunt.active) state.hunt.energy += batch;
    addCharge(Math.floor(batch / 10)); // depth: likes raise candlelight
    renderAll();
  });
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var name = ev.viewer.name;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    // depth words are intercepted BEFORE the ESCAPE/RUN join + LEFT/RIGHT vote paths
    if (['CANDLE', 'SNEAK', 'SPRINT', 'DARKNESS', 'RELIGHT', 'BREATHE', 'KEY'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); renderAll(); return;
    }
    var words = String(ev.text || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
    var isJoin = SETTINGS.joinKeywords.some(function (k) {
      return words.indexOf(k) !== -1;
    });
    if (isJoin) {
      ensureRunning();
      var isNew = joinParty(ev.viewer, false);
      if (words.indexOf('run') !== -1 && state.hunt.active) {
        var runE = depthDelta().runEnergy; // depth: SPRINT pace
        state.hunt.energy += runE;
        feed.push({ viewer: ev.viewer, text: '🏃 RUN! Hunt energy +' +
          runE + ' (' + state.hunt.energy + '/' +
          SETTINGS.huntEnergyNeeded + ')' });
      } else if (isNew) {
        feed.push({ viewer: ev.viewer, text: '🔦 joined the escape party!' });
        setMoment('🔦 ' + name + ' joins the party — stay close to the light!');
      }
      renderAll();
      return;
    }
    var side = null;
    if (words.indexOf(SETTINGS.leftKeyword) !== -1 &&
        (words.indexOf(SETTINGS.rightKeyword) === -1 ||
         words.indexOf(SETTINGS.leftKeyword) < words.indexOf(SETTINGS.rightKeyword))) {
      side = 'left';
    } else if (words.indexOf(SETTINGS.rightKeyword) !== -1) {
      side = 'right';
    }
    if (side) {
      if (state.phase !== 'walk' && state.phase !== 'fork') {
        feed.push({ viewer: ev.viewer, text: '🚪 votes open once the run starts — type ESCAPE!' });
        return;
      }
      rememberViewer(ev.viewer);
      var prev = state.votes[name];
      state.votes[name] = side;
      if (prev !== side) {
        feed.push({ viewer: ev.viewer, text: '🗳️ votes ' + side.toUpperCase() +
          ' (' + voteTally().left + '–' + voteTally().right + ')' });
      }
      if (state.phase === 'fork' && !state.lockAt) {
        var t = voteTally();
        if (Math.max(t.left, t.right) >= SETTINGS.voteLockVotes) {
          state.lockAt = now() + SETTINGS.voteLockDelayMs;
          setStatus('🗳️ ' + SETTINGS.voteLockVotes +
            ' votes — the door is about to open…');
        }
      }
      renderAll();
      return;
    }
    if (Date.now() - (D.chatAt[name] || 0) >= 5000) { // depth: chat raises candlelight
      D.chatAt[name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3);
    }
    if (state.cooldowns.check('cheer:' + name, 3000)) {
      feed.push({ viewer: ev.viewer, text: state.party[name]
        ? '🤫 whispers encouragement…' : '🏥 type ESCAPE to join the party!' });
    }
  });
  TikLive.on('like', function (ev) {
    state.totalLikes += ev.count || 1;
    likeMeter.add(ev.count || 1);
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    ensureRunning();
    state.summoners[ev.viewer.name] =
      (state.summoners[ev.viewer.name] || 0) + (ev.coins || 0);
    var kind = (ev.coins || 0) >= SETTINGS.huntCoinsThreshold ? 'hunt'
      : TikLive.tier(ev.coins) === 'large' ? 'attack'
      : TikLive.tier(ev.coins) === 'medium' ? 'appear' : 'whisper';
    enqueueKiller(ev.viewer, kind, ev.coins);
    depthGift(ev, kind); // depth: gifts raise candlelight, earn XP, drop golden keys
    TikLive.audio.chaChing();
    renderAll(); save();
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    rememberViewer(ev.viewer);
    addHelper(ev.viewer.name, 10);
    state.revealUntil = now() + 2500;
    feed.push({ viewer: ev.viewer, text: '🔦 shared — flashlight flickers, the killer is revealed!' });
    setMoment('🔦 ' + ev.viewer.name + '\'s share reveals him — threat ' +
      threat() + '%!');
    awardXP(ev.viewer, 3); addCharge(5); // depth: shares raise candlelight
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    ensureRunning();
    joinParty(ev.viewer, true);
    feed.push({ viewer: ev.viewer, text: '🏮 followed — survivor joins with a lantern! Light grows.' });
    setMoment('🏮 ' + ev.viewer.name + ' brings a lantern — the beam widens!');
    awardXP(ev.viewer, 5); addCharge(5); // depth: follows raise candlelight
    TikLive.audio.chaChing();
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    ensureRunning();
    feed.push({ viewer: ev.viewer, text: '✨ arrived — type ESCAPE to join the party! 🏥' });
    burst('✨');
  });

  // ------------------------------------------------------------ streamer controls
  function streamerDoor(side) {
    if (state.phase === 'fork') resolveDoor(side, 'streamer');
  }
  function streamerRun() {
    if (state.hunt.active) {
      state.hunt.energy += SETTINGS.streamerRunEnergy;
      feed.push({ viewer: null, text: '🏃 Streamer sprints! Hunt energy +' +
        SETTINGS.streamerRunEnergy + '.' });
    } else if (state.phase === 'walk') {
      state.progress = Math.min(100, state.progress + 6);
    }
    renderAll();
  }
  $('sw-door-left').addEventListener('click', function () { streamerDoor('left'); });
  $('sw-door-right').addEventListener('click', function () { streamerDoor('right'); });
  $('sw-btn-left').addEventListener('click', function () { streamerDoor('left'); });
  $('sw-btn-right').addEventListener('click', function () { streamerDoor('right'); });
  $('sw-btn-run').addEventListener('click', streamerRun);
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); streamerRun(); }
    else if (e.key === 'ArrowLeft') streamerDoor('left');
    else if (e.key === 'ArrowRight') streamerDoor('right');
  });

  // ------------------------------------------------------------ loops
  var lastTick = now();
  setInterval(function () {
    var t = now();
    var dt = Math.min(500, t - lastTick);
    lastTick = t;
    if (!TikLive.isConnected()) { // disconnect: freeze room + killer state
      if (state.ceremonyEndsAt) state.ceremonyEndsAt += dt;
      if (state.hunt.endsAt) state.hunt.endsAt += dt;
      if (state.forkOpenedAt) state.forkOpenedAt += dt;
      if (state.lockAt) state.lockAt += dt;
      state.introStartedAt += dt;
      return;
    }
    state.threatSpike = Math.max(0, state.threatSpike - dt * 0.012);
    if (state.phase === 'intro') {
      if (SETTINGS.introAutoStartMs > 0 &&
          t - state.introStartedAt >= SETTINGS.introAutoStartMs) {
        startRun(); // unattended fallback: the ward never stalls
      }
    } else if (state.phase === 'walk') {
      var speed = (state.hunt.active ? 1.3 : 1) * depthDelta().walkMult; // depth pace
      state.progress += (dt / SETTINGS.walkMs) * 100 * speed;
      var lanternCount = Object.keys(state.lanterns).length;
      state.nerve = Math.min(SETTINGS.nerveMax,
        state.nerve + dt * 0.002 * (1 + lanternCount * 0.25) * depthDelta().nerveRegenMult);
      if (state.progress >= 100) openFork();
    } else if (state.phase === 'fork') {
      if (state.lockAt && t >= state.lockAt) {
        var tally = voteTally();
        resolveDoor(tally.right > tally.left ? 'right' : 'left', 'vote');
      } else if (SETTINGS.autoDoorMs > 0 &&
          t - state.forkOpenedAt >= SETTINGS.autoDoorMs) {
        var tally2 = voteTally();
        var side = tally2.left === tally2.right ? SETTINGS.autoDoorSide
          : tally2.left > tally2.right ? 'left' : 'right';
        feed.push({ viewer: null, text: '🚪 Nobody decided — the ' + side +
          ' door creaks open on its own…' });
        resolveDoor(side, 'auto-door fallback');
      }
    } else if (state.phase === 'ceremony' && t >= state.ceremonyEndsAt) {
      state.runNumber++;
      startRun();
    }
    if (state.hunt.active && t >= state.hunt.endsAt) resolveHunt();
    processKillerQueue();
    renderHud();
  }, 100);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);

  // ------------------------------------------------------------ boot
  restore();
  renderAll();
  feed.push({ viewer: null, text: '🏥 Welcome to Silent Ward! Type ESCAPE to join the party — gifts summon the masked killer!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 100 }, delayMs: 300 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'ESCAPE' }, delayMs: 300 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'RUN' }, delayMs: 300 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 10 }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 199 }, delayMs: 400 },
    { event: { type: 'share', viewer: { name: 'Zoe', photoUrl: '' } }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'LEFT' }, delayMs: 250 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 999 }, delayMs: 400 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Luna', photoUrl: '' }, coins: 2500 }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 100 }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'RUN' }, delayMs: 300 },
    { event: { type: 'comment', viewer: { name: 'Omar', photoUrl: '' }, text: 'RUN' }, delayMs: 300 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'RIGHT' }, delayMs: 250 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'we made it!' }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'ESCAPE' }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Kai', photoUrl: '' }, coins: 10 }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'again! again!' }, delayMs: 1600 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'LEFT' }, delayMs: 600 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      function table(t) {
        return Object.keys(t).map(function (n) {
          return { name: n, value: t[n] };
        }).sort(function (a, b) { return b.value - a.value; });
      }
      return {
        game: SETTINGS.gameId, phase: state.phase, room: state.room,
        roomsPerRun: SETTINGS.roomsPerRun, roomsCleared: state.roomsCleared,
        progress: Math.round(state.progress), hits: state.hits,
        nerve: Math.round(state.nerve), threat: threat(),
        votes: voteTally(), partySize: Object.keys(state.party).length,
        party: Object.keys(state.party),
        lanterns: Object.keys(state.lanterns).length,
        huntActive: state.hunt.active, huntEnergy: state.hunt.energy,
        killerQueueLength: state.killerQueue.length,
        helpers: table(state.helpers), summoners: table(state.summoners),
        outcome: state.outcome, runNumber: state.runNumber,
        runsEscaped: state.runsEscaped, runsCaught: state.runsCaught,
        bestRooms: state.bestRooms, lastEvent: state.lastEvent,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        charge: D.charge, candleClaims: D.candleClaims, overflows: D.overflows,
        sneakVotes: D.sneakVotes, sprintVotes: D.sprintVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        depthDelta: depthDelta(),
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        relight: D.relight ? D.relight.count : null,
        relightWins: D.relightWins, hazardWins: D.hazardWins,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        chantVotes: D.chantVotes,
        comeback: D.comeback ? D.comeback.count : null,
        comebackWins: D.comebackWins, comebackUsed: D.comebackUsed,
        goldenPending: D.goldenPending, keyClaims: D.keyClaims,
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
      $('sw-ceremony').classList.add('hidden');
      $('sw-killer').className = 'hidden';
      $('sw-whisper').classList.add('hidden');
      $('sw-summoner').classList.add('hidden');
      $('sw-scene').classList.remove('hunting');
      $('sw-room-name').textContent = '🏥 St. Silence Asylum';
      setStatus('🏥 The ward is silent… type ESCAPE, gifts wake the killer.');
      setMoment('🎭 Small gift = whisper · medium = he appears · large = attack · biggest = HUNT!');
      $('sw-last').textContent = '🏥 Flee room by room — vote LEFT or RIGHT at every fork, watch for the light under the safe door!';
      store.clear();
      if (typeof D !== 'undefined' && D) resetDepthAll();
      renderAll();
    }
  });

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  // Canvas clicks on a door forward to the existing streamer-door control.
  var swC = $('sw-canvas'), swX = swC.getContext('2d');
  var SWW = 1032, SWH = 960, swT0 = Date.now();
  var swParts = [], swFloats = [], swImgs = {}, swDust = [];
  var swPrevLast = '', swPrevPhase = '', swShake = 0, swFlash = 0, swFlashC = '255,255,255';
  var swK = { mode: 'none', t0: -9, name: '' };   // whisper|appear|attack|door-ok|door-bad
  var SW_SKINS = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#ffdbac', '#a0663a'];
  var SW_HAIR = ['#1f2937', '#78350f', '#b45309', '#111827', '#6d28d9', '#0e7490', '#be123c', '#d6d3d1'];
  var SW_OUTFIT = ['#0891b2', '#d97706', '#65a30d', '#db2777', '#7c3aed', '#0284c7', '#ca8a04', '#0d9488'];
  for (var sdi = 0; sdi < 70; sdi++) swDust.push({ x: (sdi * 167) % 1032, y: 140 + (sdi * 89) % 700, r: 1.2 + (sdi % 3), ph: sdi * 0.9, v: 4 + (sdi % 4) * 3 });
  function swHash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function swRR(x, y, w, h, r) { swX.beginPath(); swX.moveTo(x + r, y); swX.arcTo(x + w, y, x + w, y + h, r); swX.arcTo(x + w, y + h, x, y + h, r); swX.arcTo(x, y + h, x, y, r); swX.arcTo(x, y, x + w, y, r); swX.closePath(); }
  function swCirc(x, y, r, c) { swX.fillStyle = c; swX.beginPath(); swX.arc(x, y, r, 0, 7); swX.fill(); }
  function swEll(x, y, rx, ry, c, rot) { swX.fillStyle = c; swX.beginPath(); swX.ellipse(x, y, rx, ry, rot || 0, 0, 7); swX.fill(); }
  function swLine(x1, y1, x2, y2, c, w) { swX.strokeStyle = c; swX.lineWidth = w; swX.lineCap = 'round'; swX.beginPath(); swX.moveTo(x1, y1); swX.lineTo(x2, y2); swX.stroke(); }
  function swPoly(pts, c) { swX.fillStyle = c; swX.beginPath(); swX.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) swX.lineTo(pts[i][0], pts[i][1]); swX.closePath(); swX.fill(); }
  function swShade(hex, f) {
    var n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return hex;
    return 'rgb(' + Math.min(255, Math.round(((n >> 16) & 255) * f)) + ',' + Math.min(255, Math.round(((n >> 8) & 255) * f)) + ',' + Math.min(255, Math.round((n & 255) * f)) + ')';
  }
  function swLerp(a, b, f) { return a + (b - a) * f; }
  function swClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function swSpawn(x, y, n, colors, spread, up, size, grav) {
    for (var i = 0; i < n; i++) swParts.push({ x: x, y: y, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * up - 16, life: 1, decay: 0.011 + Math.random() * 0.014, c: colors[i % colors.length], s: size * (0.5 + Math.random()), g: grav, rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.35, rect: Math.random() < 0.5 });
    if (swParts.length > 560) swParts.splice(0, swParts.length - 560);
  }
  function swDrawParts() {
    for (var i = swParts.length - 1; i >= 0; i--) { var p = swParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += p.g / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { swParts.splice(i, 1); continue; }
      swX.save(); swX.globalAlpha = Math.min(1, p.life * 1.7); swX.translate(p.x, p.y); swX.rotate(p.rot); swX.fillStyle = p.c;
      if (p.rect) swX.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { swX.beginPath(); swX.arc(0, 0, p.s / 2, 0, 7); swX.fill(); }
      swX.restore(); }
    swX.globalAlpha = 1;
  }
  function swFloat(x, y, text, color, size) { if (tl9Recap()) return; /*PASS9 recap-yield*/ swFloats = swFloats.filter(function (f) { if (f.text === text) { tl9Release(f); return false; } return true; }); /*PASS9*/ for(var _l8=0;_l8<3;_l8++){var _hit8=false;for(var _j8=0;_j8<swFloats.length;_j8++){if(Math.abs(swFloats[_j8].y-y)<56&&Math.abs(swFloats[_j8].x-x)<460){_hit8=true;break;}}if(!_hit8)break;y-=58;} /*PASS8 lane*/ /*PASS6*/ swFloats.forEach(tl9Release); swFloats.length = 0; swFloats.push({ x: x, y: y, text: text, color: color, size: size || 46, life: 1 }); tl9Claim(swFloats[swFloats.length - 1]); /*PASS9 claim*/ }
  function swDrawFloats() {
    swX.textAlign = 'center'; swX.textBaseline = 'middle';
    for (var i = swFloats.length - 1; i >= 0; i--) { var f = swFloats[i];
      f.y -= 1.1; f.life -= 0.021;
      if (f.life <= 0) { tl9Release(f); swFloats.splice(i, 1); continue; } /*PASS9*/
      tl9Update(f); /*PASS10 fade*/
      swX.save(); swX.globalAlpha = (Math.min(1, f.life * 1.8)) * tl9Fade(); /*PASS10*/
      swX.font = '900 ' + f.size + 'px system-ui, sans-serif';
      swX.lineWidth = 9; swX.strokeStyle = 'rgba(3,7,18,.94)'; swX.strokeText(f.text, f.x, f.y);
      swX.fillStyle = f.color; swX.fillText(f.text, f.x, f.y); swX.restore(); }
    swX.globalAlpha = 1;
  }
  function swPhoto(url) {
    if (!url) return null;
    if (!swImgs[url]) { var im = new Image(); im.src = url; swImgs[url] = im; }
    var i2 = swImgs[url]; return (i2.complete && i2.naturalWidth) ? i2 : null;
  }
  function swPill(cx, cy, text, font, bg, fg) {
    swX.font = font; var w = swX.measureText(text).width + 32;
    swRR(cx - w / 2, cy - 19, w, 38, 19); swX.fillStyle = bg; swX.fill();
    swX.lineWidth = 3; swX.strokeStyle = 'rgba(255,255,255,.8)'; swX.stroke();
    swX.textAlign = 'center'; swX.textBaseline = 'middle'; swX.fillStyle = fg; swX.fillText(text, cx, cy + 1);
    return w;
  }
  function swFace(x, y, r, skin, mood, t, seed) {
    swCirc(x - r, y + r * 0.08, r * 0.23, skin); swCirc(x + r, y + r * 0.08, r * 0.23, skin);
    swCirc(x, y, r, skin);
    swEll(x - r * 0.56, y + r * 0.44, r * 0.24, r * 0.14, 'rgba(148,163,184,.4)');
    swEll(x + r * 0.56, y + r * 0.44, r * 0.24, r * 0.14, 'rgba(148,163,184,.4)');
    var blink = ((t + seed * 0.43) % 2.9) < 0.11;
    swX.strokeStyle = '#1f2937'; swX.lineWidth = Math.max(2.4, r * 0.1); swX.lineCap = 'round';
    if (mood === 'cheer' || blink) {
      [-1, 1].forEach(function (s) { swX.beginPath(); swX.arc(x + s * r * 0.37, y - r * 0.02, r * 0.2, Math.PI * 1.08, Math.PI * 1.92); swX.stroke(); });
    } else if (mood === 'scared') {
      [-1, 1].forEach(function (s) { swCirc(x + s * r * 0.37, y - r * 0.14, r * 0.21, '#fff');
        swCirc(x + s * r * 0.37 + Math.sin(t * 2.2 + seed) * r * 0.05, y - r * 0.1, r * 0.09, '#1f2937'); });
      swLine(x - r * 0.58, y - r * 0.5, x - r * 0.17, y - r * 0.36, '#1f2937', Math.max(2.6, r * 0.11));
      swLine(x + r * 0.58, y - r * 0.5, x + r * 0.17, y - r * 0.36, '#1f2937', Math.max(2.6, r * 0.11));
      if ((t + seed) % 2.4 < 0.5) swEll(x + r * 0.82, y - r * 0.34, r * 0.09, r * 0.16, '#7dd3fc'); // sweat drop
    } else if (mood === 'sad') {
      [-1, 1].forEach(function (s) { swCirc(x + s * r * 0.37, y - r * 0.08, r * 0.11, '#1f2937'); });
      swLine(x - r * 0.56, y - r * 0.34, x - r * 0.18, y - r * 0.46, '#1f2937', Math.max(2.6, r * 0.11));
      swLine(x + r * 0.56, y - r * 0.34, x + r * 0.18, y - r * 0.46, '#1f2937', Math.max(2.6, r * 0.11));
    } else {
      swCirc(x - r * 0.37, y - r * 0.12, r * 0.125, '#1f2937'); swCirc(x + r * 0.37, y - r * 0.12, r * 0.125, '#1f2937');
      swCirc(x - r * 0.33, y - r * 0.17, r * 0.042, '#fff'); swCirc(x + r * 0.41, y - r * 0.17, r * 0.042, '#fff');
    }
    swEll(x, y + r * 0.15, r * 0.09, r * 0.13, swShade(skin, 0.85));
    swX.strokeStyle = '#7c2d12'; swX.lineWidth = Math.max(2.4, r * 0.1);
    if (mood === 'cheer') {
      swX.fillStyle = '#7c2d12'; swX.beginPath(); swX.arc(x, y + r * 0.34, r * 0.35, 0.08 * Math.PI, 0.92 * Math.PI); swX.closePath(); swX.fill();
      swEll(x, y + r * 0.57, r * 0.18, r * 0.1, '#f472b6');
      swX.fillStyle = '#fff'; swX.fillRect(x - r * 0.3, y + r * 0.34, r * 0.6, r * 0.13);
    } else if (mood === 'scared') {
      swEll(x, y + r * 0.52, r * 0.19, r * 0.25, '#7c2d12'); swEll(x, y + r * 0.62, r * 0.11, r * 0.11, '#f472b6');
      swX.strokeStyle = '#fff'; swX.lineWidth = Math.max(2, r * 0.07);
      swX.beginPath(); swX.moveTo(x - r * 0.14, y + r * 0.36); swX.lineTo(x + r * 0.14, y + r * 0.36); swX.stroke();
    } else if (mood === 'sad') {
      swX.beginPath(); swX.arc(x, y + r * 0.8, r * 0.3, Math.PI * 1.15, Math.PI * 1.85); swX.stroke();
    } else {
      swX.beginPath(); swX.arc(x, y + r * 0.3, r * 0.33, Math.PI * 0.15, Math.PI * 0.85); swX.stroke();
    }
  }
  function swHair(x, y, r, hair, seed) {
    var style = seed % 5; swX.fillStyle = hair;
    if (style === 0) { swX.beginPath(); swX.arc(x, y - r * 0.34, r * 1.0, Math.PI * 0.94, Math.PI * 2.06); swX.closePath(); swX.fill(); }
    else if (style === 1) {
      swX.beginPath(); swX.arc(x, y - r * 0.42, r * 0.9, Math.PI, 0); swX.closePath(); swX.fill();
      for (var i = -2; i <= 2; i++) swPoly([[x + i * r * 0.34 - r * 0.16, y - r * 0.8], [x + i * r * 0.34 + r * 0.05, y - r * 1.34], [x + i * r * 0.34 + r * 0.2, y - r * 0.74]], hair);
    } else if (style === 2) {
      swEll(x - r * 1.02, y + r * 0.4, r * 0.34, r * 1.0, hair); swEll(x + r * 1.02, y + r * 0.4, r * 0.34, r * 1.0, hair);
      swX.beginPath(); swX.arc(x, y - r * 0.38, r * 1.02, Math.PI * 0.92, Math.PI * 2.08); swX.closePath(); swX.fill();
      swCirc(x + r * 0.72, y - r * 0.86, r * 0.19, '#facc15');
    } else if (style === 3) {
      for (var j = 0; j < 7; j++) swCirc(x - r * 0.78 + j * r * 0.26, y - r * (0.78 + (j % 2) * 0.22), r * 0.34, hair);
    } else {
      swX.beginPath(); swX.arc(x, y - r * 0.4, r * 0.98, Math.PI * 0.98, Math.PI * 2.02); swX.closePath(); swX.fill();
      swRR(x - r * 1.0, y - r * 0.66, r * 2.0, r * 0.3, r * 0.14); swX.fillStyle = '#334155'; swX.fill();
      swCirc(x, y - r * 0.51, r * 0.13, '#facc15');
    }
  }
  // Survivor. pose: scared|walk|run|cheer|sad ; opts: lantern, leader
  function swPerson(x, feetY, h, name, pose, t, opts) {
    opts = opts || {};
    var seed = swHash(name), skin = SW_SKINS[seed % SW_SKINS.length], hair = SW_HAIR[(seed >>> 3) % SW_HAIR.length];
    var coat = SW_OUTFIT[(seed >>> 5) % SW_OUTFIT.length], coatD = swShade(coat, 0.58);
    var pants = ['#1f2937', '#374151', '#3b2f2f', '#1e3a5f'][(seed >>> 7) % 4];
    var tremble = pose === 'scared' ? Math.sin(t * 26 + seed) * 1.6 : 0;
    var bob = pose === 'cheer' ? Math.abs(Math.sin(t * 7 + seed)) * h * 0.05
      : pose === 'run' ? Math.abs(Math.sin(t * 12 + seed)) * h * 0.035
      : pose === 'walk' ? Math.abs(Math.sin(t * 7 + seed)) * h * 0.022
      : Math.sin(t * 2.2 + seed) * h * 0.008;
    swEll(x, feetY + 4, h * 0.3, h * 0.045, 'rgba(0,0,0,.45)');
    swX.save(); swX.translate(x + tremble, feetY - bob);
    var hipY = -h * 0.46, shY = -h * 0.78, headR = h * 0.115, headY = -h * 0.9;
    var swing = pose === 'run' ? Math.sin(t * 12 + seed) : pose === 'walk' ? Math.sin(t * 7 + seed) : 0;
    [-1, 1].forEach(function (s) {
      var fx = s * h * 0.14 + swing * s * h * 0.15, fy = -Math.max(0, swing * s) * h * (pose === 'run' ? 0.13 : 0.07);
      var kx = (s * h * 0.09 + fx) / 2 + h * 0.02, ky = (hipY + fy) / 2;
      swLine(s * h * 0.09, hipY, kx, ky, pants, h * 0.085);
      swLine(kx, ky, fx, fy - h * 0.03, pants, h * 0.072);
      swEll(fx + h * 0.04, fy - h * 0.018, h * 0.08, h * 0.034, '#e5e7eb');
      swLine(fx - h * 0.03, fy - h * 0.05, fx + h * 0.1, fy - h * 0.05, coat, h * 0.016);
    });
    // coat / jacket with zip, pockets, scarf
    var tg = swX.createLinearGradient(0, shY, 0, hipY);
    tg.addColorStop(0, coat); tg.addColorStop(1, coatD);
    swPoly([[-h * 0.2, shY], [h * 0.2, shY], [h * 0.185, hipY + h * 0.06], [-h * 0.185, hipY + h * 0.06]], tg);
    swLine(0, shY + h * 0.05, 0, hipY + h * 0.05, 'rgba(0,0,0,.45)', h * 0.02);
    swLine(-h * 0.14, hipY - h * 0.02, -h * 0.05, hipY - h * 0.02, 'rgba(255,255,255,.35)', h * 0.018);
    swLine(h * 0.05, hipY - h * 0.02, h * 0.14, hipY - h * 0.02, 'rgba(255,255,255,.35)', h * 0.018);
    swEll(0, shY + h * 0.035, h * 0.13, h * 0.045, '#facc15');
    swPoly([[h * 0.04, shY + h * 0.05], [h * 0.13, shY + h * 0.05], [h * 0.11, shY + h * 0.2], [h * 0.05, shY + h * 0.18]], '#eab308');
    // arms
    [-1, 1].forEach(function (s) {
      var hx, hy;
      if (pose === 'cheer') { hx = s * h * 0.35; hy = shY - h * 0.3 + Math.sin(t * 7 + s + seed) * h * 0.03; }
      else if (opts.leader && s === 1) { hx = h * 0.34; hy = shY + h * 0.16; }        // flashlight hand
      else if (opts.lantern && s === -1) { hx = -h * 0.36; hy = shY + h * 0.24; }      // lantern hand
      else if (pose === 'run' || pose === 'walk') { hx = s * h * 0.31; hy = shY + h * 0.24 + swing * s * h * 0.1; }
      else if (pose === 'sad') { hx = s * h * 0.27; hy = shY + h * 0.34; }
      else { hx = s * h * 0.3; hy = shY + h * 0.08 + Math.sin(t * 9 + seed + s) * h * 0.02; } // hands up, scared
      var ex = s * h * 0.25, ey = (shY + hy) / 2 + h * 0.04;
      swLine(s * h * 0.18, shY + h * 0.03, ex, ey, coat, h * 0.088);
      swLine(ex, ey, hx, hy, coatD, h * 0.07);
      swCirc(hx, hy, h * 0.045, skin);
      if (opts.leader && s === 1) { // flashlight
        swX.save(); swX.translate(hx, hy); swX.rotate(-0.5);
        swRR(-h * 0.02, -h * 0.035, h * 0.17, h * 0.07, h * 0.02); swX.fillStyle = '#334155'; swX.fill();
        swRR(h * 0.12, -h * 0.05, h * 0.055, h * 0.1, h * 0.015); swX.fillStyle = '#94a3b8'; swX.fill();
        swCirc(h * 0.175, 0, h * 0.038, '#fef08a'); swX.restore();
      }
      if (opts.lantern && s === -1) { // lantern
        var lx = hx, ly = hy + h * 0.13, flick = 0.85 + Math.sin(t * 11 + seed) * 0.15;
        var lg = swX.createRadialGradient(lx, ly, 4, lx, ly, h * 0.42);
        lg.addColorStop(0, 'rgba(254,240,138,' + 0.55 * flick + ')'); lg.addColorStop(1, 'rgba(254,240,138,0)');
        swCirc(lx, ly, h * 0.42, lg);
        swLine(hx, hy, lx, ly - h * 0.09, '#78716c', h * 0.016);
        swRR(lx - h * 0.055, ly - h * 0.09, h * 0.11, h * 0.17, h * 0.02); swX.fillStyle = '#292524'; swX.fill();
        swRR(lx - h * 0.04, ly - h * 0.06, h * 0.08, h * 0.11, h * 0.015); swX.fillStyle = '#fde68a'; swX.fill();
        swEll(lx, ly, h * 0.022, h * 0.04, '#fff7ed');
      }
    });
    swLine(0, shY + h * 0.02, 0, headY + headR * 0.7, skin, h * 0.07);
    var mood = pose === 'cheer' ? 'cheer' : pose === 'sad' ? 'sad' : 'scared';
    swFace(0, headY, headR, skin, mood, t, seed);
    swHair(0, headY, headR, hair, seed);
    swX.restore();
    return { handX: x + h * 0.34, handY: feetY - bob + shY + h * 0.16 };
  }
  function swMedallion(x, y, r, name) {
    var v = state.viewers[name];
    swCirc(x, y, r + 4, '#fde68a');
    // pass12: shared avatar in the medallion slot
    TikLive.drawAvatar(swX, v || { name: name || '?' }, x, y, r,
      { fallbackBg: (v && v.color) || TikLive.colorFor(name || '?') });
  }
  // Masked killer. pose: stalk|appear|lunge|hunt|silhouette
  function swKiller(x, feetY, h, pose, t, alpha) {
    swX.save(); swX.globalAlpha = alpha == null ? 1 : alpha;
    var sway = Math.sin(t * (pose === 'hunt' ? 9 : 1.7)) * h * 0.02;
    var lean = pose === 'lunge' ? 0.16 : pose === 'hunt' ? 0.1 : 0.03;
    swEll(x, feetY + 6, h * 0.34, h * 0.045, 'rgba(0,0,0,.55)');
    swX.translate(x + sway, feetY); swX.rotate(lean);
    var hipY = -h * 0.44, shY = -h * 0.8, headR = h * 0.105, headY = -h * 0.92;
    var dark = pose === 'silhouette' ? '#05070d' : '#151a24', dark2 = pose === 'silhouette' ? '#05070d' : '#232b3a';
    [-1, 1].forEach(function (s) {
      var fx = s * h * 0.15 + (pose === 'hunt' ? Math.sin(t * 9 + s * 3) * h * 0.13 : 0);
      var fy = pose === 'hunt' ? -Math.max(0, Math.sin(t * 9 + s * 3)) * h * 0.08 : 0;
      swLine(s * h * 0.09, hipY, (s * h * 0.09 + fx) / 2, (hipY + fy) / 2, dark, h * 0.085);
      swLine((s * h * 0.09 + fx) / 2, (hipY + fy) / 2, fx, fy - h * 0.03, dark, h * 0.072);
      swEll(fx + h * 0.045, fy - h * 0.018, h * 0.085, h * 0.034, '#05070d');
    });
    // long coat, torn hem
    var cg = swX.createLinearGradient(0, shY, 0, hipY + h * 0.16);
    cg.addColorStop(0, dark2); cg.addColorStop(1, dark);
    swX.fillStyle = cg; swX.beginPath();
    swX.moveTo(-h * 0.21, shY); swX.lineTo(h * 0.21, shY); swX.lineTo(h * 0.24, hipY + h * 0.14);
    for (var ti = 4; ti >= -4; ti--) swX.lineTo(ti * h * 0.055, hipY + h * (0.14 + (Math.abs(ti) % 2) * 0.055));
    swX.lineTo(-h * 0.24, hipY + h * 0.14); swX.closePath(); swX.fill();
    swLine(0, shY + h * 0.04, 0, hipY + h * 0.1, 'rgba(0,0,0,.6)', h * 0.022);
    [-0.12, 0.12].forEach(function (bx) { swCirc(bx * h, shY + h * 0.16, h * 0.02, '#475569'); swCirc(bx * h, shY + h * 0.26, h * 0.02, '#475569'); });
    // arms: long, clawed; right hand holds a blade that glints
    [-1, 1].forEach(function (s) {
      var hx, hy;
      if (pose === 'appear') { hx = s * h * 0.42; hy = shY - h * 0.24; }
      else if (pose === 'lunge') { hx = s * h * (s === 1 ? 0.46 : 0.3); hy = shY + h * (s === 1 ? -0.05 : 0.3); }
      else if (pose === 'hunt') { hx = s * h * 0.38; hy = shY + h * 0.22 + Math.sin(t * 9 + s * 3) * h * 0.09; }
      else { hx = s * h * 0.34; hy = shY + h * 0.38 + Math.sin(t * 1.7 + s) * h * 0.02; }
      var ex = s * h * 0.27, ey = (shY + hy) / 2 + h * 0.05;
      swLine(s * h * 0.19, shY + h * 0.03, ex, ey, dark2, h * 0.09);
      swLine(ex, ey, hx, hy, dark, h * 0.068);
      swCirc(hx, hy, h * 0.042, pose === 'silhouette' ? dark : '#cbd5e1');
      for (var ci2 = -1; ci2 <= 1; ci2++) swLine(hx, hy, hx + ci2 * h * 0.045 + s * h * 0.02, hy + h * 0.085, pose === 'silhouette' ? dark : '#cbd5e1', h * 0.016);
      if (s === 1 && pose !== 'silhouette') {
        swLine(hx, hy, hx + h * 0.05, hy + h * 0.1, '#78350f', h * 0.03);
        swPoly([[hx + h * 0.035, hy + h * 0.09], [hx + h * 0.075, hy + h * 0.09], [hx + h * 0.09, hy + h * 0.3], [hx + h * 0.045, hy + h * 0.24]], '#e2e8f0');
        if (Math.sin(t * 3.4) > 0.72) swLine(hx + h * 0.055, hy + h * 0.12, hx + h * 0.08, hy + h * 0.27, '#ffffff', h * 0.012);
      }
    });
    // hood + white mask
    swEll(0, headY - headR * 0.08, headR * 1.34, headR * 1.5, dark);
    swPoly([[-headR * 1.2, headY + headR * 0.5], [headR * 1.2, headY + headR * 0.5], [headR * 0.7, shY + h * 0.06], [-headR * 0.7, shY + h * 0.06]], dark);
    if (pose !== 'silhouette') {
      var mg = swX.createRadialGradient(-headR * 0.3, headY - headR * 0.4, headR * 0.2, 0, headY, headR * 1.5);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.7, '#e7e5e4'); mg.addColorStop(1, '#a8a29e');
      swEll(0, headY, headR * 0.92, headR * 1.22, mg);
      swEll(-headR * 0.36, headY - headR * 0.22, headR * 0.2, headR * 0.3, '#05070d');
      swEll(headR * 0.36, headY - headR * 0.22, headR * 0.2, headR * 0.3, '#05070d');
      swCirc(-headR * 0.36, headY - headR * 0.18, headR * 0.055, '#ef4444');
      swCirc(headR * 0.36, headY - headR * 0.18, headR * 0.055, '#ef4444');
      swEll(0, headY + headR * 0.52, headR * 0.3, headR * 0.42, '#1c1917');
      swX.strokeStyle = '#d6d3d1'; swX.lineWidth = Math.max(1.8, headR * 0.07);
      for (var ti2 = -2; ti2 <= 2; ti2++) { swX.beginPath(); swX.moveTo(ti2 * headR * 0.13, headY + headR * 0.16); swX.lineTo(ti2 * headR * 0.13, headY + headR * 0.86); swX.stroke(); }
      swLine(headR * 0.55, headY - headR * 0.95, headR * 0.3, headY - headR * 0.3, 'rgba(120,113,108,.8)', Math.max(1.6, headR * 0.06));
      swLine(-headR * 0.62, headY + headR * 0.2, -headR * 0.4, headY + headR * 0.75, 'rgba(120,113,108,.7)', Math.max(1.6, headR * 0.06));
      swEll(0, headY + headR * 0.08, headR * 0.1, headR * 0.16, 'rgba(168,162,158,.7)');
    } else {
      swCirc(-headR * 0.36, headY - headR * 0.18, headR * 0.09, '#ef4444');
      swCirc(headR * 0.36, headY - headR * 0.18, headR * 0.09, '#ef4444');
    }
    swX.restore();
  }
  function swDetect(t) {
    var le = state.lastEvent, key = le ? JSON.stringify(le) + '|' + state.runNumber : '';
    if (le && key !== swPrevLast) {
      if (le.type === 'killer') {
        swK = { mode: le.kind, t0: t, name: le.name || '' };
        if (le.kind === 'whisper') { swFloat(516, 448, '…behind you…', '#e5e7eb', 52); }
        if (le.kind === 'appear') { swShake = 9; swFlash = 0.55; swFlashC = '255,255,255';
          swSpawn(516, 560, 46, ['#e5e7eb', '#fca5a5', '#475569'], 460, 260, 12, 380);
          swFloat(516, 448, 'HE APPEARS!', '#fca5a5', 62); }
        if (le.kind === 'attack') { swShake = 13; swFlash = 0.6; swFlashC = '239,68,68';
          swSpawn(560, 640, 60, ['#ef4444', '#fca5a5', '#ffffff'], 520, 300, 13, 420);
          swFloat(516, 448, 'ATTACK!', '#f87171', 72); }
        if (le.kind === 'hunt') { swShake = 10; swFlash = 0.5; swFlashC = '239,68,68';
          swFloat(516, 448, 'HUNT MODE — RUN!', '#f87171', 58); }
      } else if (le.type === 'door') {
        swK = { mode: le.correct ? 'door-ok' : 'door-bad', t0: t, name: '' };
        var dx = le.side === 'left' ? 325 : 707;
        if (le.correct) { swSpawn(dx, 560, 56, ['#4ade80', '#fde68a', '#ffffff'], 420, 320, 13, 400);
          swFloat(516, 448, 'CLEAR!', '#4ade80', 66); }
        else { swShake = 12; swFlash = 0.55; swFlashC = '239,68,68';
          swSpawn(dx, 560, 56, ['#ef4444', '#fca5a5', '#475569'], 460, 300, 13, 420);
          swFloat(516, 448, 'AMBUSH!', '#f87171', 70); }
      }
    }
    swPrevLast = key;
    if (state.phase === 'ceremony' && swPrevPhase !== 'ceremony') { swFloats.forEach(tl9Release); swFloats.length = 0;
      if (state.outcome === 'escaped') swSpawn(516, 420, 110, ['#fde68a', '#4ade80', '#ffffff', '#fca5a5'], 640, 380, 15, 400);
      else { swShake = 12; swFlash = 0.6; swFlashC = '239,68,68'; }
    }
    swPrevPhase = state.phase;
    if (state.phase === 'ceremony' && state.outcome === 'escaped' && Math.random() < 0.3) {
      swSpawn(140 + Math.random() * 752, 150, 3, ['#fde68a', '#ffffff', '#4ade80'], 90, 30, 13, 300);
    }
  }
  function swDoor(x, side, t, tally, leading) {
    var w = 244, y0 = 214, y1 = 664, cx = x + w / 2;
    var safe = SETTINGS.showDoorClue && state.phase !== 'intro' && state.safeDoor === side;
    var danger = SETTINGS.showDoorClue && state.phase !== 'intro' && state.safeDoor !== side;
    // light spill under safe door
    if (safe) {
      var spill = swX.createRadialGradient(cx, y1, 10, cx, y1, 230);
      spill.addColorStop(0, 'rgba(254,240,138,' + (0.5 + Math.sin(t * 3) * 0.1) + ')'); spill.addColorStop(1, 'rgba(254,240,138,0)');
      swEll(cx, y1 + 26, 215, 52, spill);
    }
    if (leading) { swRR(x - 13, y0 - 13, w + 26, y1 - y0 + 26, 22); swX.strokeStyle = 'rgba(245,158,11,' + (0.75 + Math.sin(t * 6) * 0.25) + ')'; swX.lineWidth = 9; swX.stroke(); }
    // frame
    swRR(x - 10, y0 - 10, w + 20, y1 - y0 + 14, 16); swX.fillStyle = '#3f3f46'; swX.fill();
    swRR(x - 10, y0 - 10, w + 20, y1 - y0 + 14, 16); swX.strokeStyle = '#71717a'; swX.lineWidth = 4; swX.stroke();
    var dg = swX.createLinearGradient(x, y0, x + w, y1);
    dg.addColorStop(0, '#65584a'); dg.addColorStop(0.5, '#4c4238'); dg.addColorStop(1, '#322b25');
    swX.fillStyle = dg; swX.fillRect(x, y0, w, y1 - y0);
    // wood grain + panels
    swX.strokeStyle = 'rgba(0,0,0,.28)'; swX.lineWidth = 2;
    for (var gx = x + 22; gx < x + w; gx += 30) { swX.beginPath(); swX.moveTo(gx, y0 + 8); swX.bezierCurveTo(gx + 5, y0 + 150, gx - 5, y0 + 300, gx + 3, y1 - 8); swX.stroke(); }
    [[x + 26, y0 + 176, w - 52, 118], [x + 26, y0 + 316, w - 52, 104]].forEach(function (p) {
      swRR(p[0], p[1], p[2], p[3], 10); swX.fillStyle = 'rgba(0,0,0,.24)'; swX.fill();
      swRR(p[0], p[1], p[2], p[3], 10); swX.strokeStyle = 'rgba(214,211,209,.34)'; swX.lineWidth = 4; swX.stroke();
      swRR(p[0] + 12, p[1] + 12, p[2] - 24, p[3] - 24, 8); swX.strokeStyle = 'rgba(0,0,0,.4)'; swX.lineWidth = 3; swX.stroke();
    });
    // wired-glass window
    var wx = cx - 62, wy = y0 + 58, ww = 124, wh = 104;
    swRR(wx - 8, wy - 8, ww + 16, wh + 16, 10); swX.fillStyle = '#292524'; swX.fill();
    var wg = swX.createLinearGradient(wx, wy, wx + ww, wy + wh);
    if (state.phase === 'ceremony' && state.outcome === 'escaped') { wg.addColorStop(0, '#fef3c7'); wg.addColorStop(1, '#f59e0b'); }
    else if (danger) { wg.addColorStop(0, '#3f2a2a'); wg.addColorStop(1, '#170d0d'); }
    else { wg.addColorStop(0, '#5b6b72'); wg.addColorStop(1, '#263238'); }
    swX.fillStyle = wg; swX.fillRect(wx, wy, ww, wh);
    if (danger && state.phase !== 'ceremony') { // his silhouette behind the wrong door
      var peek = 0.5 + Math.sin(t * 1.3) * 0.14;
      swX.save(); swX.globalAlpha = peek; swX.beginPath(); swX.rect(wx, wy, ww, wh); swX.clip();
      swKiller(cx, wy + wh + 128, 196, 'silhouette', t, 0.9); swX.restore();
    }
    swX.strokeStyle = 'rgba(214,211,209,.4)'; swX.lineWidth = 2;
    for (var mx = wx - wh; mx < wx + ww; mx += 17) {
      swX.beginPath(); swX.moveTo(mx, wy); swX.lineTo(mx + wh, wy + wh); swX.stroke();
      swX.beginPath(); swX.moveTo(mx + wh, wy); swX.lineTo(mx, wy + wh); swX.stroke();
    }
    swLine(cx, wy, cx, wy + wh, '#292524', 7); swLine(wx, wy + wh / 2, wx + ww, wy + wh / 2, '#292524', 7);
    swPoly([[wx + 14, wy + wh], [wx + 52, wy], [wx + 78, wy], [wx + 40, wy + wh]], 'rgba(255,255,255,.13)');
    // sign, handle, hinges, kick plate, clue light
    swPill(cx, y0 + 30, side === 'left' ? '⬅ LEFT' : 'RIGHT ➡', '900 31px system-ui, sans-serif', 'rgba(0,0,0,.72)', '#fff');
    var hx = side === 'left' ? x + w - 34 : x + 34;
    swCirc(hx, y0 + 252, 13, '#a8a29e'); swCirc(hx, y0 + 252, 7, '#57534e');
    swLine(hx, y0 + 252, hx + (side === 'left' ? -42 : 42), y0 + 242, '#d6d3d1', 10);
    swCirc(hx + (side === 'left' ? -46 : 46), y0 + 241, 8, '#a8a29e');
    [y0 + 70, y0 + 240, y0 + 410].forEach(function (hy) {
      swRR(side === 'left' ? x + 4 : x + w - 30, hy, 26, 44, 5); swX.fillStyle = '#57534e'; swX.fill();
      swCirc(side === 'left' ? x + 17 : x + w - 17, hy + 22, 5, '#d6d3d1');
    });
    swX.fillStyle = 'rgba(168,162,158,.34)'; swX.fillRect(x + 14, y1 - 44, w - 28, 32);
    for (var sx2 = 0; sx2 < 9; sx2++) swLine(x + 26 + sx2 * 24, y1 - 38, x + 40 + sx2 * 24, y1 - 18, 'rgba(0,0,0,.3)', 3);
    if (safe) { swRR(x + 22, y1 - 9, w - 44, 9, 5); swX.fillStyle = '#fef08a'; swX.fill();
      swX.shadowColor = '#fef08a'; swX.shadowBlur = 26; swX.fill(); swX.shadowBlur = 0; }
    swPill(cx, y0 - 36, tally + ' vote' + (tally === 1 ? '' : 's') + (leading ? ' ★' : ''),
      '900 26px system-ui, sans-serif', leading ? 'rgba(146,64,14,.95)' : 'rgba(0,0,0,.68)', '#fde68a');
  }
  function swDraw(t) {
    swDetect(t);
    swX.save();
    if (swShake > 0.2) { swX.translate((Math.random() - 0.5) * swShake, (Math.random() - 0.5) * swShake); swShake *= 0.88; }
    var room = Math.max(1, state.room), dark = swClamp(0.04 + (room - 1) * 0.07, 0.04, 0.32); /*PASS15 brighter ward*/
    if (state.phase === 'ceremony') dark = 0.05; /*PASS15 ceremony reads clearly, no grey wash*/
    var dawn = state.phase === 'ceremony' && state.outcome === 'escaped';
    // walls in perspective
    var wall = swX.createLinearGradient(0, 70, 0, 680);
    wall.addColorStop(0, dawn ? '#8a7355' : '#33514e'); wall.addColorStop(0.6, dawn ? '#6d5a41' : '#27403d'); wall.addColorStop(1, '#1c2b29'); /*PASS15 teal ward palette*/
    swX.fillStyle = wall; swX.fillRect(-12, 60, SWW + 24, 620);
    swPoly([[0, 60], [150, 118], [150, 664], [0, 780]], dawn ? '#4a3f33' : '#242827');
    swPoly([[1032, 60], [882, 118], [882, 664], [1032, 780]], dawn ? '#4a3f33' : '#242827');
    swPoly([[0, 60], [1032, 60], [882, 118], [150, 118]], '#191c1b'); // ceiling
    // wall panels, peeling paint, cracks, stains
    swX.strokeStyle = 'rgba(0,0,0,.34)'; swX.lineWidth = 3;
    for (var px = 150; px <= 882; px += 122) { swX.beginPath(); swX.moveTo(px, 118); swX.lineTo(px, 664); swX.stroke(); }
    swLine(150, 430, 882, 430, 'rgba(0,0,0,.3)', 4);
    swX.fillStyle = 'rgba(190,200,190,.13)';
    [[470, 150, 90, 60], [180, 470, 70, 90], [790, 470, 66, 80], [500, 560, 120, 54]].forEach(function (p) {
      swX.beginPath(); swX.ellipse(p[0], p[1], p[2] / 2, p[3] / 2, 0.4, 0, 7); swX.fill(); });
    swX.strokeStyle = 'rgba(10,10,10,.55)'; swX.lineWidth = 2.4;
    [[486, 118, 500, 190, 478, 252], [852, 130, 830, 220, 848, 300], [176, 140, 196, 230, 182, 320]].forEach(function (c) {
      swX.beginPath(); swX.moveTo(c[0], c[1]); swX.lineTo(c[2], c[3]); swX.lineTo(c[4], c[5]); swX.stroke(); });
    var stain = swX.createLinearGradient(0, 118, 0, 420);
    stain.addColorStop(0, 'rgba(60,45,25,.5)'); stain.addColorStop(1, 'rgba(60,45,25,0)');
    swX.fillStyle = stain; swX.fillRect(452, 118, 128, 300);
    // pipes along ceiling + valve
    swLine(150, 138, 882, 138, '#4b5563', 15); swLine(150, 132, 882, 132, '#9ca3af', 4);
    swLine(150, 164, 882, 164, '#374151', 10);
    [250, 516, 782].forEach(function (vx) { swLine(vx, 118, vx, 164, '#6b7280', 9); });
    swCirc(806, 190, 21, '#7f1d1d'); swX.strokeStyle = '#b91c1c'; swX.lineWidth = 6;
    swX.beginPath(); swX.arc(806, 190, 17, 0, 7); swX.stroke();
    swLine(789, 190, 823, 190, '#b91c1c', 5); swLine(806, 173, 806, 207, '#b91c1c', 5);
    if ((t % 2.7) < 0.14) swCirc(806, 224 + (t % 2.7) * 160, 4, 'rgba(125,211,252,.85)');
    // barred window (left wall) with moon / dawn
    swPoly([[36, 210], [128, 244], [128, 452], [36, 512]], '#111827');
    var winG = swX.createLinearGradient(36, 210, 128, 512);
    if (dawn) { winG.addColorStop(0, '#fde68a'); winG.addColorStop(1, '#f97316'); }
    else { winG.addColorStop(0, '#1e3a5f'); winG.addColorStop(1, '#0b1526'); }
    swPoly([[46, 224], [118, 254], [118, 442], [46, 494]], winG);
    if (!dawn) { swCirc(88, 300, 19, '#fef9c3'); swCirc(80, 294, 16, '#1e3a5f'); }
    else swCirc(84, 430, 24, '#fff7ed');
    for (var bi = 0; bi < 4; bi++) swLine(58 + bi * 18, 232 + bi * 6, 58 + bi * 18, 482 - bi * 12, '#0f172a', 7);
    swLine(46, 356, 118, 350, '#0f172a', 7);
    swPoly([[46, 494], [118, 442], [330, 700], [120, 800]], dawn ? 'rgba(253,224,171,.2)' : 'rgba(147,197,253,.1)');
    // torn poster + clock + EXIT sign between doors
    swX.save(); swX.translate(516, 330); swX.rotate(-0.035);
    swRR(-58, -78, 116, 156, 6); swX.fillStyle = '#d6cfc0'; swX.fill();
    swX.strokeStyle = 'rgba(0,0,0,.4)'; swX.lineWidth = 3; swX.stroke();
    swCirc(0, -34, 27, '#7f1d1d'); swX.fillStyle = '#fff'; swX.font = '900 34px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle'; swX.fillText('✚', 0, -33);
    swX.fillStyle = '#292524'; swX.font = '900 21px system-ui, sans-serif';
    swX.fillText('ST. SILENCE', 0, 14); swX.font = '800 17px system-ui, sans-serif';
    swX.fillText('WARD RULES', 0, 40); swX.fillText('1. STAY QUIET', 0, 62);
    swPoly([[-58, 78], [-20, 78], [-58, 44]], '#2b2f2e'); swX.restore();
    swCirc(946, 318, 36, '#e7e5e4'); swX.strokeStyle = '#292524'; swX.lineWidth = 7;
    swX.beginPath(); swX.arc(946, 318, 36, 0, 7); swX.stroke();
    for (var ci3 = 0; ci3 < 12; ci3++) { var ca = ci3 * Math.PI / 6;
      swLine(946 + Math.cos(ca) * 27, 318 + Math.sin(ca) * 27, 946 + Math.cos(ca) * 32, 318 + Math.sin(ca) * 32, '#292524', 3); }
    swLine(946, 318, 946 + Math.cos(t * 0.5 - 1.57) * 21, 318 + Math.sin(t * 0.5 - 1.57) * 21, '#292524', 5);
    swLine(946, 318, 946 + Math.cos(-2.4) * 15, 318 + Math.sin(-2.4) * 15, '#292524', 6);
    swCirc(946, 318, 5, '#b91c1c');
    var exitGlow = state.room >= SETTINGS.roomsPerRun || dawn;
    swRR(452, 150, 128, 46, 10); swX.fillStyle = exitGlow ? '#14532d' : '#1f2937'; swX.fill();
    swX.lineWidth = 3; swX.strokeStyle = exitGlow ? '#4ade80' : '#4b5563'; swX.stroke();
    swX.fillStyle = exitGlow ? '#bbf7d0' : '#6b7280'; swX.font = '900 30px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle'; swX.fillText('EXIT →', 516, 174);
    if (exitGlow) { swX.shadowColor = '#4ade80'; swX.shadowBlur = 22; swX.fillText('EXIT →', 516, 174); swX.shadowBlur = 0; }
    // PASS-22 wall dressing (draw only, behind doors/party): wainscot
    // trim + handrails for corridor depth, side-wall posters/signs with
    // backing plates, sconces, ceiling light panels, extinguisher.
    // Left wall notice board (perspective quad + readable plate)
    swPoly([[22, 540], [146, 500], [146, 640], [22, 700]], '#3b2f2f');
    swPoly([[30, 550], [138, 514], [138, 628], [30, 684]], '#d6cfc0');
    swX.save(); swX.translate(82, 634); swX.rotate(-0.06);
    swX.fillStyle = '#7f1d1d'; swX.font = '900 21px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle';
    swX.fillText('VISIT', 0, -34); swX.fillStyle = '#292524';
    swX.font = '800 17px system-ui, sans-serif';
    swX.fillText('SIGN IN', 0, -4); swX.fillText('NO RUN', 0, 24);
    swX.fillText('🔕 QUIET', 0, 52); swX.restore();
    // Right wall framed poster + ward direction sign
    swPoly([[892, 500], [1016, 540], [1016, 700], [892, 640]], '#292524');
    swPoly([[900, 514], [1008, 550], [1008, 684], [900, 628]], '#cbd5c0');
    swX.save(); swX.translate(954, 576); swX.rotate(0.06);
    swX.fillStyle = '#14532d'; swX.font = '900 27px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle';
    swX.fillText('WASH', 0, -36); swX.fillText('HANDS', 0, -6);
    swX.font = '34px system-ui, sans-serif'; swX.fillText('🧼', 0, 34); swX.restore();
    swRR(884, 420, 136, 46, 10); swX.fillStyle = '#111827'; swX.fill();
    swX.lineWidth = 3; swX.strokeStyle = '#facc15'; swX.stroke();
    swX.fillStyle = '#fde68a'; swX.font = '900 26px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle';
    swX.fillText('WARD 2 →', 952, 444);
    swRR(12, 420, 136, 46, 10); swX.fillStyle = '#111827'; swX.fill();
    swX.lineWidth = 3; swX.strokeStyle = '#facc15'; swX.stroke();
    swX.fillStyle = '#fde68a'; swX.fillText('← WARD 1', 80, 444);
    // wall sconces flanking the doors (warm pools, deterministic flicker)
    [168, 864].forEach(function (scx, sci) {
      var sfl = 0.82 + 0.18 * Math.sin(t * 7 + sci * 3);
      var sg3 = swX.createRadialGradient(scx, 300, 4, scx, 300, 104);
      sg3.addColorStop(0, 'rgba(254,240,138,' + 0.4 * sfl + ')');
      sg3.addColorStop(1, 'rgba(254,240,138,0)');
      swCirc(scx, 300, 104, sg3);
      swPoly([[scx - 24, 312], [scx + 24, 312], [scx + 14, 282], [scx - 14, 282]], '#78350f');
      swCirc(scx, 292, 11, '#fef9c3');
      swLine(scx, 312, scx, 336, '#292524', 7);
    });
    // wainscot trim + skirting + panel rivets on the back wall
    swLine(150, 560, 882, 560, 'rgba(214,211,209,.34)', 7);
    swLine(150, 648, 882, 648, 'rgba(0,0,0,.5)', 12);
    for (var rv = 0; rv < 13; rv++) swCirc(182 + rv * 58, 560, 4, 'rgba(214,211,209,.5)');
    // corridor handrails converging to the doors (depth cue)
    swLine(0, 612, 196, 560, '#94a3b8', 10); swLine(0, 640, 196, 592, '#64748b', 6);
    swLine(1032, 612, 836, 560, '#94a3b8', 10); swLine(1032, 640, 836, 592, '#64748b', 6);
    [40, 100, 156].forEach(function (hx3) {
      swLine(hx3, 604 - hx3 * 0.26, hx3, 646 - hx3 * 0.26, '#475569', 6);
      swLine(1032 - hx3, 604 - hx3 * 0.26, 1032 - hx3, 646 - hx3 * 0.26, '#475569', 6);
    });
    // ceiling light panels in perspective + vent grille
    [[300, 84], [516, 78], [732, 84]].forEach(function (cp, cpi) {
      swPoly([[cp[0] - 74, cp[1]], [cp[0] + 74, cp[1]], [cp[0] + 58, cp[1] + 26], [cp[0] - 58, cp[1] + 26]],
        cpi === 1 && Math.sin(t * 11) > 0.86 ? '#57534e' : '#fef9c3');
      swX.strokeStyle = 'rgba(0,0,0,.55)'; swX.lineWidth = 3;
      swX.beginPath(); swX.moveTo(cp[0] - 74, cp[1]); swX.lineTo(cp[0] + 74, cp[1]);
      swX.lineTo(cp[0] + 58, cp[1] + 26); swX.lineTo(cp[0] - 58, cp[1] + 26);
      swX.closePath(); swX.stroke();
    });
    for (var vt = 0; vt < 5; vt++) swLine(934, 150 + vt * 13, 1006, 162 + vt * 13, 'rgba(148,163,184,.55)', 5);
    // fire extinguisher + red cross cabinet on the right wall base
    swRR(852, 586, 34, 78, 13); swX.fillStyle = '#b91c1c'; swX.fill();
    swLine(869, 586, 869, 568, '#292524', 8); swLine(869, 570, 892, 580, '#292524', 6);
    swRR(858, 612, 22, 26, 4); swX.fillStyle = '#fef3c7'; swX.fill();
    swRR(146, 470, 52, 52, 8); swX.fillStyle = '#e7e5e4'; swX.fill();
    swX.fillStyle = '#b91c1c'; swX.font = '900 36px system-ui, sans-serif';
    swX.textAlign = 'center'; swX.textBaseline = 'middle'; swX.fillText('✚', 172, 497);
    // floor: checkered tiles in perspective + puddle + papers
    var floor = swX.createLinearGradient(0, 664, 0, 960);
    floor.addColorStop(0, '#2e3336'); floor.addColorStop(1, '#14181b');
    swX.fillStyle = floor; swX.fillRect(-12, 664, SWW + 24, 308);
    for (var row = 0; row < 5; row++) {
      var fy0 = 664 + row * row * 13 + row * 22, fy1 = 664 + (row + 1) * (row + 1) * 13 + (row + 1) * 22;
      for (var col = -1; col < 9; col++) {
        if ((row + col) % 2) continue;
        var fx0 = col * 150 - row * 34, fx1 = fx0 + 150;
        swPoly([[fx0, fy0], [fx1, fy0], [fx1 + 34, fy1], [fx0 - 34, fy1]], 'rgba(203,213,225,.09)');
      }
      swLine(0, fy0, 1032, fy0, 'rgba(0,0,0,.4)', 3);
    }
    swEll(300, 856, 130, 26, 'rgba(125,211,252,.16)'); swEll(280, 850, 70, 13, 'rgba(224,242,254,.2)');
    [[180, 790, 0.4], [850, 820, -0.3], [660, 920, 0.2], [120, 910, -0.5]].forEach(function (p) {
      swX.save(); swX.translate(p[0], p[1]); swX.rotate(p[2]);
      swRR(-34, -24, 68, 48, 3); swX.fillStyle = 'rgba(214,207,192,.88)'; swX.fill();
      swX.strokeStyle = 'rgba(41,37,36,.5)'; swX.lineWidth = 2;
      for (var li = 0; li < 4; li++) { swX.beginPath(); swX.moveTo(-26, -14 + li * 10); swX.lineTo(24 - li * 6, -14 + li * 10); swX.stroke(); }
      swX.restore(); });
    // escape progress footprints toward the doors
    var prog = state.phase === 'intro' ? 0 : state.phase === 'fork' || state.phase === 'ceremony' ? 1 : state.progress / 100;
    for (var fp = 0; fp < 8; fp++) {
      var ff = fp / 7, fpx = 516 + (fp % 2 ? 24 : -24), fpy = swLerp(812, 692, ff);
      swEll(fpx, fpy, 13 - ff * 4, 20 - ff * 6, ff <= prog ? 'rgba(74,222,128,.75)' : 'rgba(148,163,184,.28)', fp % 2 ? 0.25 : -0.25);
    }
    // doors
    var tally = voteTally(), lead = Math.max(tally.left, tally.right);
    swDoor(203, 'left', t, tally.left, tally.left > 0 && tally.left >= lead);
    swDoor(585, 'right', t, tally.right, tally.right > 0 && tally.right >= lead);
    // room plaque
    var roomName = state.phase === 'intro' ? 'St. Silence Asylum'
      : 'Room ' + Math.min(room, SETTINGS.roomsPerRun) + ' — ' + SETTINGS.roomNames[Math.min(room - 1, SETTINGS.roomNames.length - 1)];
    swPill(516, 122, '🚪 ' + roomName, '900 25px system-ui, sans-serif', 'rgba(0,0,0,.66)', '#e5e7eb');
    // props: IV stand left, wheelchair right, gurney far right
    swLine(118, 760, 118, 520, '#94a3b8', 7); swLine(84, 760, 152, 760, '#94a3b8', 7);
    swCirc(88, 768, 10, '#334155'); swCirc(148, 768, 10, '#334155');
    swLine(84, 524, 152, 524, '#94a3b8', 6);
    swRR(92, 528, 34, 58, 9); swX.fillStyle = 'rgba(186,230,253,.85)'; swX.fill();
    swX.strokeStyle = '#7dd3fc'; swX.lineWidth = 3; swX.stroke();
    swLine(109, 586, 109, 660, 'rgba(186,230,253,.7)', 3);
    swCirc(109, 668, 5, 'rgba(186,230,253,.9)');
    swX.strokeStyle = '#64748b'; swX.lineWidth = 8;
    swX.beginPath(); swX.arc(916, 742, 52, 0, 7); swX.stroke();
    swX.beginPath(); swX.arc(968, 772, 24, 0, 7); swX.stroke();
    for (var sp = 0; sp < 6; sp++) { var sa = sp * Math.PI / 3 + t * 0.15;
      swLine(916, 742, 916 + Math.cos(sa) * 50, 742 + Math.sin(sa) * 50, '#475569', 4); }
    swPoly([[884, 640], [958, 640], [948, 700], [894, 700]], '#334155');
    swPoly([[884, 640], [872, 556], [906, 556], [912, 640]], '#1f2937');
    swLine(872, 556, 842, 540, '#94a3b8', 7);
    // hanging bulb (flickers on whisper / randomly)
    var whisperAge = t - swK.t0;
    var flicker = (swK.mode === 'whisper' && whisperAge < 1.6 && Math.sin(t * 42) > 0.1)
      || (Math.sin(t * 0.9) > 0.995) || state.hunt.active && Math.sin(t * 17) > 0.55;
    var bulbOn = !flicker;
    var swayX = Math.sin(t * 1.4) * (state.hunt.active ? 26 : 9);
    swLine(516, 92, 516 + swayX, 196, '#111827', 5);
    swRR(516 + swayX - 13, 192, 26, 22, 5); swX.fillStyle = '#374151'; swX.fill();
    if (bulbOn) {
      var bg2 = swX.createRadialGradient(516 + swayX, 232, 6, 516 + swayX, 232, 330);
      bg2.addColorStop(0, 'rgba(254,240,138,.42)'); bg2.addColorStop(0.35, 'rgba(254,240,138,.14)'); bg2.addColorStop(1, 'rgba(254,240,138,0)');
      swCirc(516 + swayX, 232, 330, bg2);
      swPoly([[516 + swayX - 16, 214], [516 + swayX + 16, 214], [760, 700], [272, 700]], 'rgba(254,240,138,.07)');
    }
    swCirc(516 + swayX, 232, 21, bulbOn ? '#fef9c3' : '#57534e');
    if (bulbOn) { swX.shadowColor = '#fde68a'; swX.shadowBlur = 34; swCirc(516 + swayX, 232, 15, '#fff7ed'); swX.shadowBlur = 0; }
    // threat eyes in the dark corners
    var th = threat(), eyePairs = th > 72 ? 3 : th > 48 ? 2 : th > 26 ? 1 : 0;
    [[64, 150], [962, 168], [70, 620]].slice(0, eyePairs).forEach(function (e, i) {
      var blinkE = Math.sin(t * 0.7 + i * 2.4) > -0.92;
      if (blinkE) { swCirc(e[0] - 13, e[1], 5, '#ef4444'); swCirc(e[0] + 13, e[1], 5, '#ef4444');
        swX.shadowColor = '#ef4444'; swX.shadowBlur = 14; swCirc(e[0] - 13, e[1], 3, '#fecaca'); swCirc(e[0] + 13, e[1], 3, '#fecaca'); swX.shadowBlur = 0; }
    });

    // PASS15: caught/escaped ceremony hero layer — red (or dawn) spotlight
    // cone, giant mask backdrop, floor reflection pool. Presentation only.
    if (state.phase === 'ceremony') {
      var caught = state.outcome === 'caught';
      var coneC = caught ? 'rgba(239,68,68,' : 'rgba(253,224,71,';
      var cg = swX.createLinearGradient(516, 120, 516, 800);
      cg.addColorStop(0, coneC + '0.42)'); cg.addColorStop(1, coneC + '0.03)');
      swPoly([[452, 110], [580, 110], [880, 810], [152, 810]], cg);
      swEll(516, 792, 330, 52, coneC + '0.28)');
      swEll(516, 792, 210, 34, coneC + '0.30)');
      if (caught) {
        // looming mask silhouette behind the killer
        swX.save(); swX.globalAlpha = 0.20 + 0.05 * Math.sin(t * 2);
        swEll(516, 356, 196, 252, '#f8fafc');
        swEll(446, 318, 34, 52, '#0f172a'); swEll(586, 318, 34, 52, '#0f172a');
        swEll(516, 486, 52, 76, '#0f172a');
        swX.restore();
        // claw slash marks across the backdrop
        swX.strokeStyle = 'rgba(248,113,113,.55)'; swX.lineCap = 'round';
        for (var sl = 0; sl < 3; sl++) { swX.lineWidth = 13 - sl * 2;
          swX.beginPath(); swX.moveTo(238 + sl * 64, 196);
          swX.quadraticCurveTo(330 + sl * 64, 420, 286 + sl * 64, 640); swX.stroke(); }
      } else {
        for (var ray = 0; ray < 7; ray++) {
          var ra = Math.PI * (0.12 + ray * 0.13);
          swLine(516, 700, 516 + Math.cos(ra) * 520, 700 - Math.sin(ra) * 520,
            'rgba(253,224,71,.20)', 16);
        }
      }
    }
    // ---- killer presence (behind party) ----
    var kAge = t - swK.t0, revealed = now() < state.revealUntil && state.phase !== 'ceremony';
    if (state.phase === 'ceremony' && state.outcome === 'caught') {
      swKiller(516, 716, 540, 'appear', t, 1); /*PASS15 bigger killer hero*/
    } else if (state.hunt.active) {
      var hx2 = 210 + Math.sin(t * 2.6) * 90;
      swKiller(hx2, 742, 360, 'hunt', t, 0.96);
      swPill(hx2, 742 - 392, '🎭 ' + (state.hunt.summoner || 'HUNT'), '900 23px system-ui, sans-serif', 'rgba(69,10,10,.92)', '#fecaca');
    } else if (swK.mode === 'appear' && kAge < 1.15) {
      var af = swClamp(kAge / 0.32, 0, 1), ae = 1 - (1 - af) * (1 - af);
      swKiller(516, swLerp(760, 806, ae), swLerp(300, 430, ae), 'appear', t, ae);
    } else if ((swK.mode === 'attack' || swK.mode === 'door-bad') && kAge < 1.15) {
      var lf = swClamp(kAge / 0.4, 0, 1), le2 = 1 - (1 - lf) * (1 - lf);
      var fromX = swK.mode === 'door-bad' ? (state.lastEvent && state.lastEvent.side === 'left' ? 325 : 707) : 700;
      swKiller(swLerp(fromX, 600, le2), swLerp(690, 830, le2), swLerp(320, 440, le2), 'lunge', t, 1);
      if (lf > 0.75) { swLine(560, 600, 700, 720, 'rgba(255,255,255,.85)', 7); swLine(700, 600, 570, 730, 'rgba(248,113,113,.8)', 6); }
    } else if (revealed) {
      swKiller(856, 716, 330, 'stalk', t, 0.88);
      swX.strokeStyle = 'rgba(248,113,113,.9)'; swX.lineWidth = 4; swX.setLineDash([12, 9]);
      swRR(856 - 104, 716 - 330, 208, 336, 24); swX.stroke(); swX.setLineDash([]);
      swPill(856, 716 - 356, '🔦 REVEALED!', '900 23px system-ui, sans-serif', 'rgba(69,10,10,.92)', '#fecaca');
    } else if (state.phase === 'walk' || state.phase === 'fork') {
      // ambient stalk: faint silhouette drifting behind the doors' glass line
      var amb = 0.07 + Math.max(0, Math.sin(t * 0.45)) * 0.09;
      swKiller(516 + Math.sin(t * 0.32) * 300, 676, 262, 'silhouette', t, amb);
    }
    if (swK.name && kAge < 1.8 && (swK.mode === 'whisper' || swK.mode === 'appear' || swK.mode === 'attack' || swK.mode === 'hunt')) {
      var labels = { whisper: 'made him whisper…', appear: 'made him APPEAR!', attack: 'made him ATTACK!', hunt: 'started the HUNT!' };
      swPill(516, 706, '🎭 ' + swK.name + ' ' + labels[swK.mode], '900 25px system-ui, sans-serif', 'rgba(69,10,10,.94)', '#fff');
    }
    // ---- party ----
    var names = Object.keys(state.party);
    var pose = state.phase === 'ceremony' ? (state.outcome === 'escaped' ? 'cheer' : 'sad')
      : state.hunt.active ? 'run' : state.phase === 'walk' ? 'walk' : 'scared';
    var leaderName = names.length ? names[0] : 'You';
    var followers = names.slice(1, 7);
    var slots = [-352, -240, -130, 130, 240, 352];
    // followers behind leader, drawn outer-first
    var order = followers.map(function (n, i) { return { n: n, slot: slots[i] }; })
      .sort(function (a, b) { return Math.abs(b.slot) - Math.abs(a.slot); });
    order.forEach(function (f) {
      var fh = 244 - Math.abs(f.slot) * 0.05, fFeet = 782 - Math.abs(f.slot) * 0.04; /*PASS15 bigger party*/
      swPerson(516 + f.slot, fFeet, fh, f.n, pose, t, { lantern: !!state.lanterns[f.n] });
      swPill(516 + f.slot, fFeet - fh - 24, f.n, '900 20px system-ui, sans-serif', 'rgba(0,0,0,.62)', '#fff');
    });
    if (names.length > 7) swPill(516 - 352, 764 - 236, '+' + (names.length - 7) + ' more', '900 20px system-ui, sans-serif', 'rgba(0,0,0,.62)', '#fde68a');
    var hand = swPerson(516, 796, 338, leaderName, pose, t, { leader: true, lantern: !!state.lanterns[leaderName] }); /*PASS15*/
    swMedallion(516 - 128, 796 - 320, 32, leaderName); /*PASS15*/
    swPill(516, 796 - 376, (names.length ? leaderName : 'TYPE ESCAPE!') + (state.hunt.active ? ' — RUN!' : ''),
      '900 25px system-ui, sans-serif', state.hunt.active ? 'rgba(153,27,27,.94)' : 'rgba(0,0,0,.66)', '#fff');
    // flashlight beam (over scene, under darkness) — width grows with lanterns
    var lanternCount = Object.keys(state.lanterns).length;
    var beamW = 310 + lanternCount * 46, beamA = revealed ? 0.38 : 0.26;
    var beam = swX.createLinearGradient(hand.handX, hand.handY, 516, 300);
    beam.addColorStop(0, 'rgba(254,240,138,' + beamA + ')'); beam.addColorStop(1, 'rgba(254,240,138,0.02)');
    swPoly([[hand.handX, hand.handY], [516 - beamW, 250], [516 + beamW, 250]], beam);
    swEll(516, 430, beamW * 0.92, 240, 'rgba(254,240,138,' + beamA * 0.32 + ')');
    // dust motes + fog
    swDust.forEach(function (d) {
      var dy = ((d.y - t * d.v) % 760 + 760) % 760 + 120, dx = d.x + Math.sin(t * 0.7 + d.ph) * 16;
      swX.globalAlpha = 0.16 + 0.2 * Math.abs(Math.sin(t + d.ph)); swCirc(dx, dy, d.r, '#fef9c3');
    });
    swX.globalAlpha = 1;
    for (var fog = 0; fog < 5; fog++) {
      var fogX = ((fog * 280 + t * (12 + fog * 5)) % 1300) - 140;
      swEll(fogX, 700 + fog * 52, 220, 34, 'rgba(203,213,225,.07)');
    }
    // hunt energy bar
    if (state.hunt.active) {
      var hf2 = swClamp(state.hunt.energy / SETTINGS.huntEnergyNeeded, 0, 1);
      swRR(266, 664, 500, 30, 15); swX.fillStyle = 'rgba(0,0,0,.72)'; swX.fill();
      swRR(270, 668, 492 * hf2, 22, 11); swX.fillStyle = hf2 >= 1 ? '#4ade80' : '#f59e0b'; swX.fill();
      swX.fillStyle = '#fff'; swX.font = '900 21px system-ui, sans-serif'; swX.textAlign = 'center'; swX.textBaseline = 'middle';
      swX.fillText('🏃 ESCAPE ENERGY ' + state.hunt.energy + ' / ' + SETTINGS.huntEnergyNeeded, 516, 680);
    }
    // darkness + vignettes
    if (!dawn) {
      var vg = swX.createRadialGradient(516, 500, 300, 516, 500, 800);
      vg.addColorStop(0, 'rgba(0,0,0,' + dark * 0.18 + ')'); vg.addColorStop(1, 'rgba(0,0,0,' + (dark + 0.12) + ')'); /*PASS15*/
      swX.fillStyle = vg; swX.fillRect(-12, -12, SWW + 24, SWH + 24);
    } else {
      var dg2 = swX.createLinearGradient(0, 60, 0, 960);
      dg2.addColorStop(0, 'rgba(253,224,171,.28)'); dg2.addColorStop(1, 'rgba(249,115,22,.1)');
      swX.fillStyle = dg2; swX.fillRect(-12, -12, SWW + 24, SWH + 24);
    }
    if (state.hunt.active) {
      var hv = swX.createRadialGradient(516, 480, 320, 516, 480, 780);
      hv.addColorStop(0, 'rgba(0,0,0,0)'); hv.addColorStop(1, 'rgba(153,27,27,' + (0.42 + Math.sin(t * 6) * 0.14) + ')');
      swX.fillStyle = hv; swX.fillRect(0, 0, SWW, SWH);
    }
    if (flicker) { swX.fillStyle = 'rgba(0,0,0,.34)'; swX.fillRect(-12, -12, SWW + 24, SWH + 24); }
    if (swFlash > 0.01) { swX.fillStyle = 'rgba(' + swFlashC + ',' + swFlash * 0.3 + ')'; swX.fillRect(-12, -12, SWW + 24, SWH + 24); swFlash *= 0.9; }
    swDrawParts(); swDrawFloats();
    swX.restore();
  }
  swC.addEventListener('click', function (e) {
    var r = swC.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * SWW;
    streamerDoor(x < SWW / 2 ? 'left' : 'right');
  });
  function swLoop() { swDraw((Date.now() - swT0) / 1000); requestAnimationFrame(swLoop); }
  requestAnimationFrame(swLoop);

})();

/* ===== PASS 2 presentation layer (2026-12-05) =====
   Presentation only: reads window.__tiklive.state() + TikLive events.
   Never mutates game state, scoring, persistence or event mapping.
   Juice: anticipation squash -> pop, gravity particles, floating text,
   shake + hit-stop ring on big moments, combo chain w/ decay, count-up
   hero counter, rank-flip animation, tension callouts, phase-aware
   action prompt, attract teaching, end recap, synth SFX tiers + mute,
   reaction face (mood / look-at / blink / idle variety), 2-layer
   parallax ambient motes. */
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
  var CFG = {"scene": "sw-scene", "a": "#9ca3af", "b": "#fde047", "bg": "linear-gradient(180deg,rgba(24,24,27,.96),rgba(12,12,16,.96))", "skin": "#e7e5e4", "accessory": "lantern", "particle": "ash", "ambient": "cloud", "drift": 1, "cols": ["#d6d3d1", "#fde047", "#ef4444", "#6b7280"], "scale": [330, 440, 587], "comboName": "PANIC CHAIN", "leadText": "NEW ROOM!", "endPhases": ["ceremony"], "giftText": ["{name} whispers\u2026 lights flicker", "{name}: HE APPEARS BEHIND YOU", "{name}: HE ATTACKS!"], "welcome": "{name} joins the party\u2026", "commentFloat": null, "teach": ["\ud83d\udcac Type <b>ESCAPE</b> to join the party", "\ud83d\udcac Vote <b>LEFT</b> or <b>RIGHT</b> at every fork", "\ud83c\udf81 Gifts summon him: whisper \u2192 appear \u2192 attack \u2192 hunt"], "endMood": "happy"};
  var scene = document.getElementById(CFG.scene);
  if (!scene || !window.TikLive) return;
  scene.style.setProperty('--p2a', CFG.a);
  scene.style.setProperty('--p2b', CFG.b);
  scene.style.setProperty('--p2bg', CFG.bg);
  function mk(tag, cls, html) { var d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; scene.appendChild(d); return d; }
  var fx = mk('canvas', 'p2-fx'); var fxX = fx.getContext('2d');
  var flash = mk('div', 'p2-flash');
  var hero = mk('div', 'p2-hero',
    '<canvas class="p2-face" width="176" height="176"></canvas>' +
    '<div><div class="p2-kicker"></div><div class="p2-big"></div><div class="p2-sub"></div></div>' +
    '<div class="p2-delta"></div>');
  var faceC = hero.querySelector('.p2-face'), faceX = faceC.getContext('2d');
  var elK = hero.querySelector('.p2-kicker'), elBig = hero.querySelector('.p2-big'),
      elSub = hero.querySelector('.p2-sub'), elDelta = hero.querySelector('.p2-delta');
  if (CFG.heroTop != null) hero.style.top = CFG.heroTop + 'px';
  if (CFG.heroLeft) hero.style.left = CFG.heroLeft;
  var callout = mk('div', 'p2-callout');
  var comboEl = mk('div', 'p2-combo', '<div class="p2-combo-label"></div><div class="p2-combo-track"><div class="p2-combo-fill"></div></div>');
  var comboLabel = comboEl.querySelector('.p2-combo-label'), comboFill = comboEl.querySelector('.p2-combo-fill');
  var recap = mk('div', 'p2-recap'); recap.style.display = 'none';
  var prompt = mk('div', 'p2-prompt');
  var mute = mk('button', 'p2-mute'); mute.type = 'button'; mute.title = 'Toggle sound';
  function paintMute() { mute.textContent = TikLive.audio.isMuted() ? '🔇' : '🔊'; }
  mute.addEventListener('click', function () { TikLive.audio.setMuted(!TikLive.audio.isMuted()); paintMute(); });
  paintMute();

  var W = 1032, H = 1000;
  function sizeFx() { W = scene.clientWidth || 1032; H = scene.clientHeight || 1000; fx.width = W; fx.height = H; }
  sizeFx(); window.addEventListener('resize', sizeFx);

  var parts = [], floats = [], motes = [];
  for (var i = 0; i < 22; i++) motes.push({ x: Math.random(), y: Math.random(), layer: i % 2, s: 0.5 + Math.random(), ph: Math.random() * 6.28 });
  var mood = 'idle', moodUntil = 0, lookX = 0, lookTarget = 0, popT = -9, shake = 0;
  var lastEventAt = Date.now(), combo = 0, comboUntil = 0, comboBest = 0;
  var calloutUntil = 0, lastCallout = '', lastCalloutAt = 0, lastTensionSfx = 0;
  var dispNum = null, targetNum = null, lastRankKey = null, lastPhase = null, prev = null, attractIdx = 0, attractAt = 0;
  var COLS = CFG.cols;
  function now() { return Date.now(); }
  function state() { try { return window.__tiklive.state() || {}; } catch (e) { return {}; } }
  function sfx(tier) {
    var s = CFG.scale;
    if (tier === 1) TikLive.audio.beep(s[0], 90);
    else if (tier === 2) { TikLive.audio.beep(s[0], 100); setTimeout(function () { TikLive.audio.beep(s[1], 130); }, 80); }
    else if (tier === 3) { TikLive.audio.thud(); [0, 1, 2].forEach(function (k) { setTimeout(function () { TikLive.audio.beep(s[k], 170); }, k * 95); }); }
  }
  function setMood(m, ms) { mood = m; moodUntil = now() + (ms || 1800); }
  function burst(x, y, n, power) {
    for (var k = 0; k < n; k++) {
      var ang = Math.random() * 6.283, sp = (0.25 + Math.random() * 0.75) * (power || 7);
      parts.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 3.2,
        r: Math.random() * 6.28, vr: (Math.random() - .5) * .35, life: 1,
        decay: 0.008 + Math.random() * 0.012, size: 5 + Math.random() * 11,
        col: COLS[(Math.random() * COLS.length) | 0] });
    }
    if (parts.length > 340) parts.splice(0, parts.length - 340);
  }
  function floatText(text, x, y, size, col) { if (tl9Recap()) return; /*PASS9 recap-yield*/
    size = size || 44;
    fxX.font = '900 ' + size + 'px system-ui, sans-serif';
    var tw = fxX.measureText(text).width;
    if (tw > W * 0.9) size = Math.max(26, Math.floor(size * W * 0.9 / tw));
    floats = floats.filter(function (f) { if (f.text === text) { tl9Release(f); return false; } return true; }); /*PASS9*/ // PASS6 dedupe
    x = x == null ? W / 2 : x; y = (y == null ? H * 0.42 : y); for(var _l8=0;_l8<3;_l8++){var _hit8=false;for(var _j8=0;_j8<floats.length;_j8++){if(Math.abs(floats[_j8].y-y)<56&&Math.abs(floats[_j8].x-x)<460){_hit8=true;break;}}if(!_hit8)break;y-=58;} /*PASS8 lane*/
    floats.push({ text: text, x: x == null ? W / 2 : x, y: y,
      vy: -3.1, life: 1, size: size, col: col || '#fff', t0: now() }); tl9Claim(floats[floats.length - 1]); /*PASS9 claim*/
    while (floats.length > 1) tl9Release(floats.shift()); /*PASS9*/ /*PASS8 total-cap*/
  }
  function showCallout(text, moodName) {
    if (!text || (text === lastCallout && now() - lastCalloutAt < 9000)) return;
    lastCallout = text; lastCalloutAt = now(); calloutUntil = now() + 2600;
    callout.textContent = text; callout.classList.add('p2-show');
    if (moodName) setMood(moodName, 2200);
    if (now() - lastTensionSfx > 6000) { lastTensionSfx = now(); TikLive.audio.beep(CFG.scale[0] / 2, 160); }
  }
  function bigMoment(power) {
    shake = Math.max(shake, power || 10); popT = now();
    flash.classList.remove('p2-go'); void flash.offsetWidth; flash.classList.add('p2-go');
    var ring = mk('div', 'p2-ring'); setTimeout(function () { ring.remove(); }, 700);
    hero.classList.remove('p2-pop'); void hero.offsetWidth; hero.classList.add('p2-pop');
  }
  function rain(n) { for (var k = 0; k < n; k++) parts.push({ x: Math.random() * W, y: -30 - Math.random() * 260,
    vx: (Math.random() - .5) * 2.4, vy: 2 + Math.random() * 3.4, r: Math.random() * 6.28,
    vr: (Math.random() - .5) * .3, life: 1, decay: 0.0035, size: 6 + Math.random() * 10,
    col: COLS[(Math.random() * COLS.length) | 0] }); }

  /* ---- reaction face: mood, look-at, blink, idle variety, accessory ---- */
  function drawFace(t) {
    var x = faceX, S = 176, cx = S / 2, idleFor = now() - lastEventAt;
    var sincePop = (now() - popT) / 1000;
    var sq = sincePop < 0.45 ? 1 + Math.sin(sincePop / 0.45 * Math.PI) * 0.14 : 1;
    var bob = Math.sin(t * 2.1) * 3 + (mood === 'happy' ? Math.abs(Math.sin(t * 7)) * -7 : 0);
    lookX += (lookTarget - lookX) * 0.12;
    if (idleFor > 6000 && mood === 'idle') lookTarget = Math.sin(t * 0.55) * 0.85;
    x.clearRect(0, 0, S, S); x.save(); x.translate(cx, cx + bob); x.scale((2 - sq) * 0.84, sq * 0.84);
    x.fillStyle = CFG.a; x.beginPath(); x.ellipse(0, 86, 52, 30, 0, 0, 6.29); x.fill();
    x.fillStyle = CFG.skin; x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 4;
    x.beginPath(); x.arc(0, 0, 58, 0, 6.29); x.fill(); x.stroke();
    x.fillStyle = 'rgba(244,114,182,.5)';
    [-36, 36].forEach(function (dx) { x.beginPath(); x.ellipse(dx, 20, 11, 7, 0, 0, 6.29); x.fill(); });
    var blink = (t % 3.7) < 0.12 && mood !== 'shock';
    var ex = lookX * 9, ey = mood === 'think' ? -3 : mood === 'scared' ? -5 : 0;
    [-22, 22].forEach(function (dx) {
      if (mood === 'happy' && !blink) {
        x.strokeStyle = '#1f2937'; x.lineWidth = 6; x.lineCap = 'round';
        x.beginPath(); x.arc(dx, -4, 11, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); return;
      }
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(dx, -8, 13, blink ? 2.5 : 15, 0, 0, 6.29); x.fill();
      if (!blink) { x.fillStyle = '#1f2937'; x.beginPath();
        x.arc(dx + ex, -8 + ey, mood === 'shock' || mood === 'scared' ? 4.5 : 6.5, 0, 6.29); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(dx + ex + 2.4, -11 + ey, 2.2, 0, 6.29); x.fill(); }
    });
    x.strokeStyle = '#1f2937'; x.lineWidth = 6; x.lineCap = 'round';
    var browY = mood === 'shock' || mood === 'scared' ? -38 : mood === 'determined' ? -26 : -32;
    var tilt = mood === 'determined' ? 4 : mood === 'scared' ? -6 : 0;
    x.beginPath(); x.moveTo(-34, browY - tilt); x.lineTo(-11, browY + tilt); x.stroke();
    x.beginPath(); x.moveTo(34, browY - tilt); x.lineTo(11, browY + tilt); x.stroke();
    var yawn = mood === 'idle' && idleFor > 9000 && (t % 7) < 1.1;
    x.strokeStyle = '#7c2d12'; x.fillStyle = '#7c2d12'; x.lineWidth = 6;
    if (yawn || mood === 'shock' || mood === 'scared') {
      x.beginPath(); x.ellipse(0, 30, yawn ? 13 : 11, yawn ? 17 : 15, 0, 0, 6.29); x.fill();
    } else if (mood === 'happy') {
      x.beginPath(); x.arc(0, 16, 24, 0.15 * Math.PI, 0.85 * Math.PI); x.fill();
      x.fillStyle = '#fff'; x.fillRect(-19, 17, 38, 8);
    } else if (mood === 'determined') {
      x.beginPath(); x.moveTo(-16, 32); x.lineTo(16, 32); x.stroke();
    } else if (mood === 'think') {
      x.beginPath(); x.arc(8, 34, 9, 0, 6.29); x.stroke();
    } else {
      x.beginPath(); x.arc(0, 18, 18, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
    }
    drawAccessory(x, t);
    x.restore();
  }
  function drawAccessory(x, t) {
    var A = CFG.accessory;
    x.lineCap = 'round';
    if (A === 'robot') {
      x.strokeStyle = CFG.b; x.lineWidth = 6;
      x.beginPath(); x.moveTo(0, -56); x.lineTo(0, -82); x.stroke();
      x.fillStyle = CFG.b; x.beginPath(); x.arc(0, -88, 10 + Math.sin(t * 6) * 2, 0, 6.29); x.fill();
      x.fillStyle = CFG.a; [-64, 64].forEach(function (dx) { x.beginPath(); x.arc(dx, -4, 13, 0, 6.29); x.fill(); });
      x.fillStyle = '#111827'; x.beginPath(); x.moveTo(0, 66); x.lineTo(-24, 52); x.lineTo(-24, 80); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(0, 66); x.lineTo(24, 52); x.lineTo(24, 80); x.closePath(); x.fill();
    } else if (A === 'cap' || A === 'farmer' || A === 'hardhat' || A === 'pilot' || A === 'headband') {
      if (A === 'farmer') { x.fillStyle = '#eab308'; x.beginPath(); x.ellipse(0, -42, 78, 17, 0, 0, 6.29); x.fill();
        x.beginPath(); x.arc(0, -44, 42, Math.PI, 0); x.fill(); }
      else if (A === 'headband') { x.fillStyle = CFG.a; x.fillRect(-58, -46, 116, 22);
        x.fillStyle = '#fff'; x.beginPath(); x.arc(0, -35, 9, 0, 6.29); x.fill(); }
      else { x.fillStyle = A === 'hardhat' ? '#f59e0b' : CFG.a;
        x.beginPath(); x.arc(0, -34, 58, Math.PI, 0); x.fill();
        x.fillRect(-66, -40, 132, A === 'hardhat' ? 12 : 10);
        if (A === 'cap') { x.fillStyle = CFG.b; x.beginPath(); x.ellipse(52, -36, 34, 10, 0.25, 0, 6.29); x.fill(); }
        if (A === 'pilot') { x.strokeStyle = '#111827'; x.lineWidth = 7;
          [-24, 24].forEach(function (dx) { x.beginPath(); x.arc(dx, -42, 17, 0, 6.29); x.stroke(); });
          x.beginPath(); x.moveTo(-7, -42); x.lineTo(7, -42); x.stroke(); } }
    } else if (A === 'split') {
      x.fillStyle = '#38bdf8'; x.beginPath(); x.arc(-30, -66, 17, 0, 6.29); x.fill();
      x.fillStyle = '#f87171'; x.beginPath(); x.arc(30, -66, 17, 0, 6.29); x.fill();
      x.strokeStyle = '#e5e7eb'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(-30, -50); x.quadraticCurveTo(0, -26, 30, -50); x.stroke();
    } else if (A === 'champ') {
      x.fillStyle = '#6b7280'; [-46, 46].forEach(function (dx) { x.beginPath(); x.arc(dx, -48, 16, 0, 6.29); x.fill(); });
      x.fillStyle = CFG.b; x.beginPath(); x.moveTo(-58, -30); x.lineTo(58, -30); x.lineTo(44, -58); x.lineTo(-44, -58); x.closePath(); x.fill();
    } else if (A === 'keeper') {
      x.fillStyle = CFG.b; [-72, 72].forEach(function (dx) {
        x.beginPath(); x.ellipse(dx, 26 + Math.sin(t * 5 + dx) * 5, 20, 26, dx < 0 ? -0.4 : 0.4, 0, 6.29); x.fill(); });
      x.fillStyle = CFG.a; x.fillRect(-58, -48, 116, 20);
    } else if (A === 'lantern') {
      var fl = 0.75 + Math.sin(t * 11) * 0.25;
      var g = x.createRadialGradient(66, 34, 2, 66, 34, 52);
      g.addColorStop(0, 'rgba(253,224,71,' + (0.85 * fl) + ')'); g.addColorStop(1, 'rgba(253,224,71,0)');
      x.fillStyle = g; x.beginPath(); x.arc(66, 34, 52, 0, 6.29); x.fill();
      x.strokeStyle = '#d6d3d1'; x.lineWidth = 5; x.strokeRect(52, 12, 28, 42);
      x.fillStyle = '#fde047'; x.beginPath(); x.ellipse(66, 34, 7, 12 * fl, 0, 0, 6.29); x.fill();
      x.fillStyle = '#292524'; x.beginPath(); x.arc(0, -38, 58, Math.PI, 0); x.fill();
    }
  }

  function drawShape(x, kind, s, col) {
    x.fillStyle = col; x.strokeStyle = col;
    if (kind === 'confetti' || kind === 'chip') x.fillRect(-s / 2, -s / 3, s, s * 0.66);
    else if (kind === 'spark' || kind === 'hay') { x.lineWidth = Math.max(2, s * 0.22); x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); }
    else if (kind === 'diamond') { x.beginPath(); x.moveTo(0, -s); x.lineTo(s * .7, 0); x.lineTo(0, s); x.lineTo(-s * .7, 0); x.closePath(); x.fill(); }
    else if (kind === 'star') { x.beginPath(); for (var k = 0; k < 10; k++) { var r = k % 2 ? s * .45 : s, a = k * Math.PI / 5 - Math.PI / 2; x[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); }
    else if (kind === 'cloud') { x.beginPath(); x.ellipse(0, 0, s * 1.7, s * .62, 0, 0, 6.29); x.fill();
      x.beginPath(); x.ellipse(-s * .6, -s * .35, s * .8, s * .5, 0, 0, 6.29); x.fill(); }
    else { x.beginPath(); x.arc(0, 0, s * .55, 0, 6.29); x.fill(); }
  }
  var GRAV = { ember: -0.045, ash: 0.03, cloud: 0.012, hay: 0.09 };
  function drawFx(t, dt) {
    fxX.clearRect(0, 0, W, H);
    motes.forEach(function (m) {
      var sp = m.layer ? 0.011 : 0.0045;
      m.x += sp * dt * CFG.drift; m.y += Math.sin(t * 0.7 + m.ph) * 0.00035 * dt * 60;
      if (m.x > 1.08) m.x = -0.08; if (m.x < -0.08) m.x = 1.08;
      fxX.save(); fxX.globalAlpha = m.layer ? 0.30 : 0.16;
      fxX.translate(m.x * W, m.y * H); fxX.rotate(Math.sin(t + m.ph) * 0.5);
      drawShape(fxX, CFG.ambient, (m.layer ? 15 : 8) * m.s, COLS[0]); fxX.restore();
    });
    var g = GRAV[CFG.particle] != null ? GRAV[CFG.particle] : 0.16;
    parts = parts.filter(function (p) { return p.life > 0 && p.y < H + 50; });
    parts.forEach(function (p) {
      p.vy += g * dt * 3.2; p.vx *= 0.992; p.x += p.vx * dt * 3.2; p.y += p.vy * dt * 3.2;
      p.r += p.vr * dt * 3.2; p.life -= p.decay * dt * 3.2;
      fxX.save(); fxX.globalAlpha = Math.max(0, Math.min(1, p.life));
      fxX.translate(p.x, p.y); fxX.rotate(p.r); drawShape(fxX, CFG.particle, p.size, p.col); fxX.restore();
    });
    floats = floats.filter(function (f) { if (f.life <= 0) { tl9Release(f); return false; } return true; }); /*PASS9*/
    floats.forEach(function (f) {
      tl9Update(f); /*PASS10 fade*/
      var age = (now() - f.t0) / 1000;
      f.vy += 0.028 * dt * 3.2; f.y += f.vy * dt * 3.2; f.life -= 0.017 * dt * 3.2;
      var scale = age < 0.18 ? 0.6 + (age / 0.18) * 0.55 : 1.15 - Math.min(0.15, (age - 0.18) * 0.2);
      fxX.save(); fxX.globalAlpha = (Math.max(0, Math.min(1, f.life * 1.6))) * tl9Fade(); /*PASS10*/
      fxX.translate(f.x, f.y); fxX.scale(scale, scale);
      fxX.font = '900 ' + f.size + 'px system-ui, sans-serif'; fxX.textAlign = 'center';
      fxX.lineWidth = 9; fxX.strokeStyle = 'rgba(0,0,0,.72)'; fxX.strokeText(f.text, 0, 0);
      fxX.fillStyle = f.col; fxX.fillText(f.text, 0, 0); fxX.restore();
    });
  }

  CFG.hero = function(s){return{kicker:'🏥 ROOM '+(s.room||1)+' / '+(s.roomsPerRun||4)+' · ESCAPE',tpl:'{n}%',num:Math.round(s.progress||0),
     rankKey:'room'+(s.room||1),
     sub:'❤️'.repeat(Math.max(0,s.hits||0))+' · party '+(s.partySize||0)+' · nerve '+(s.nerve||0)+(s.huntActive?' · 🔪 HUNT!':'')};};
  CFG.prompt = function(s){return s.huntActive?'💬 Type <b>RUN</b> + ❤️ likes — outrun him!':
     s.phase==='fork'?'💬 Vote <b>LEFT</b> or <b>RIGHT</b> — watch the door light':
     '💬 <b>ESCAPE</b> join · <b>LEFT</b>/<b>RIGHT</b> vote the door';};
  CFG.tension = function(s,p){if(s.huntActive)return{text:'🔪 HUNT MODE — RUN!',mood:'scared'};
     if((s.hits||0)===1&&s.phase!=='ceremony')return{text:'💀 ONE HIT LEFT — HE IS CLOSE',mood:'scared'};
     var v=s.votes||{};if(s.phase==='fork'&&(v.left||0)>0&&(v.left||0)===(v.right||0))return{text:'🚪 VOTE TIED — ONE VOTE DECIDES',mood:'determined'};
     if(p&&(s.hits||0)<(p.hits||0))return{text:'🩸 HE GOT A HIT IN!',mood:'shock'};return null;};
  CFG.recap = function(s){var h=(s.helpers||[])[0];return (s.outcome==='escaped'||s.roomsCleared>=s.roomsPerRun?'🌅 ESCAPED':'🎭 CAUGHT')+' · rooms '+s.roomsCleared+'/'+s.roomsPerRun+(h?' · top helper '+h.name:'')+' · escaped x'+(s.runsEscaped||0);};

  function poll() {
    var s = state();
    var h = CFG.hero(s) || {};
    elK.textContent = h.kicker || '';
    elSub.textContent = h.sub || '';
    if (h.num != null) {
      if (targetNum != null && h.num !== targetNum) {
        var d = h.num - targetNum;
        elDelta.textContent = (d > 0 ? '▲' : '▼') + Math.abs(Math.round(d));
        hero.classList.remove('p2-pop'); void hero.offsetWidth; hero.classList.add('p2-pop');
      }
      targetNum = h.num; if (dispNum == null) dispNum = h.num;
    } else { targetNum = null; dispNum = null; elDelta.textContent = ''; }
    hero._tpl = h.tpl || h.big || '';
    if (h.rankKey != null && lastRankKey != null && h.rankKey !== lastRankKey && h.rankKey !== 'none' && lastRankKey !== 'none') {
      hero.classList.remove('p2-flip'); void hero.offsetWidth; hero.classList.add('p2-flip');
      showCallout(CFG.leadText || 'LEAD CHANGE!', 'shock'); burst(W / 2, 190, 34, 8); sfx(2);
    }
    if (h.rankKey != null) lastRankKey = h.rankKey;
    var idle = now() - lastEventAt > 14000;
    if (idle) {
      if (now() - attractAt > 3600) { attractAt = now(); attractIdx = (attractIdx + 1) % CFG.teach.length; }
      prompt.innerHTML = CFG.teach[attractIdx]; prompt.classList.add('p2-attract');
    } else {
      prompt.innerHTML = CFG.prompt(s); prompt.classList.remove('p2-attract');
    }
    var ten = CFG.tension ? CFG.tension(s, prev) : null;
    if (ten) showCallout(ten.text || ten, ten.mood);
    var phase = s.phase || '';
    if (phase !== lastPhase) {
      if (CFG.endPhases.indexOf(phase) >= 0 && lastPhase !== null) {
        rain(110); bigMoment(9); setMood(CFG.endMood || 'happy', 4200); sfx(3);
        recap.innerHTML = CFG.recap(s); recap.style.display = 'block'; comboEl.style.display = 'none';
      } else if (CFG.endPhases.indexOf(phase) < 0) { recap.style.display = 'none'; comboEl.style.display = ''; }
      lastPhase = phase;
    }
    if (now() > calloutUntil) callout.classList.remove('p2-show');
    prev = s;
  }
  setInterval(poll, 160); poll();

  TikLive.on('*', function (ev) {
    var t = now(); lastEventAt = t;
    combo = t < comboUntil ? combo + 1 : 1;
    comboUntil = t + 4200; comboBest = Math.max(comboBest, combo);
    if (combo === 5 || combo === 10 || combo === 20) {
      burst(W / 2, H * 0.55, 30 + combo, 8); sfx(2); setMood('happy', 1400);
    }
    var name = (ev.viewer && ev.viewer.name) || 'Viewer';
    if (ev.type === 'gift') {
      var tier = ev.tier === 'large' ? 3 : ev.tier === 'medium' ? 2 : 1;
      lookTarget = tier === 3 ? 0 : (Math.random() < .5 ? -1 : 1);
      setMood(tier === 3 ? 'shock' : tier === 2 ? 'happy' : 'determined', tier === 3 ? 2600 : 1700);
      popT = t + 130;
      burst(W / 2 + (Math.random() - .5) * 360, H * 0.44, [0, 16, 34, 64][tier], 5 + tier * 2.4);
      floatText(CFG.giftText[tier - 1].replace('{name}', name), W / 2, H * 0.40, tier === 3 ? 50 : 38, CFG.b);
      if (tier === 3) bigMoment(13); else if (tier === 2) shake = Math.max(shake, 4);
      sfx(tier);
    } else if (ev.type === 'comment') {
      lookTarget = (name.charCodeAt(0) % 2) ? -0.9 : 0.9;
      if (mood === 'idle') setMood('think', 900);
      if (CFG.commentFloat) floatText(CFG.commentFloat.replace('{name}', name).replace('{text}', String(ev.text || '').slice(0, 14)),
        W * (0.24 + Math.random() * 0.52), H * 0.62, 36, '#fff');
    } else if (ev.type === 'like') {
      if ((ev.count || 1) >= 20) { burst(W * (0.2 + Math.random() * 0.6), H * 0.7, 14, 5); setMood('happy', 1100); }
    } else if (ev.type === 'follow' || ev.type === 'share' || ev.type === 'join') {
      setMood('happy', 1500); burst(W / 2, H * 0.5, 18, 6);
      floatText(CFG.welcome.replace('{name}', name), W / 2, H * 0.46, 40, '#fff');
      sfx(1);
    }
  });

  var lastT = performance.now(), lastDraw = 0;
  function frame(ts) {
    var dt = Math.min(3, (ts - lastT) / 16.7); lastT = ts;
    if (ts - lastDraw < 33) { requestAnimationFrame(frame); return; }
    dt = Math.min(4, (ts - lastDraw) / 16.7); lastDraw = ts;
    var t = ts / 1000;
    if (mood !== 'idle' && now() > moodUntil) mood = 'idle';
    if (targetNum != null && dispNum != null) {
      dispNum += (targetNum - dispNum) * Math.min(1, 0.16 * dt);
      if (Math.abs(targetNum - dispNum) < 0.6) dispNum = targetNum;
      elBig.textContent = String(hero._tpl || '').replace('{n}', Math.round(dispNum).toLocaleString('en-US'));
    } else elBig.textContent = hero._tpl || '';
    var left = comboUntil - now();
    if (combo >= 3 && left > 0) {
      comboEl.classList.add('p2-on');
      comboLabel.textContent = CFG.comboName + ' x' + combo;
      comboFill.style.width = Math.max(0, left / 4200 * 100) + '%';
    } else comboEl.classList.remove('p2-on');
    if (shake > 0.25) {
      scene.style.transform = 'translate(' + ((Math.random() - .5) * shake) + 'px,' + ((Math.random() - .5) * shake) + 'px)';
      shake *= Math.pow(0.86, dt);
    } else if (scene.style.transform) scene.style.transform = '';
    drawFace(t); drawFx(t, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // corridor wall panels, doors, flicker lamp
  R(320,1435,740,225,8,'rgba(15,23,42,.85)');
  for(var i=0;i<4;i++){var dx=355+i*180;R(dx,1470,120,190,6,'#1f2937');R(dx+14,1490,92,70,4,'rgba(148,163,184,.35)');C(dx+100,1585,7,'#9ca3af');T('WARD '+(i+1),dx+60,1462,24,'#9ca3af');}
  var fl=(Math.sin(t*13)>-.7)?1:.25; E(700,1452,120,42,'rgba(254,240,138,'+(.28*fl)+')'); C(700,1448,13,'rgba(254,240,138,'+fl+')');
  ground(1660,'#111827','#030712','rgba(148,163,184,.22)');
  for(var j=0;j<8;j++){L(0,1685+j*26,1080,1685+j*26,3,'rgba(148,163,184,.18)');}
  for(var k=0;k<10;k++){L(320+k*80,1660,260+k*92,1885,3,'rgba(148,163,184,.14)');}
  wheelchair(470,1795,1); ivStand(905,1800,t);
  sign(535,1662,330,56,'🏥 QUIET PLEASE →','#e5e7eb','#111827');
  nurse(690,1818,1,t); person(840,1830,.82,'rgba(226,232,240,.92)','rgba(71,85,105,.9)','rgba(30,41,59,.9)','#0f172a',t+2,'cap');
  E(560,1855,90,14,'rgba(125,211,252,.18)');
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
