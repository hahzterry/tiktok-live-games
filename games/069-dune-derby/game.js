/* Dune Derby — every viewer gets their own camel (or horse) with name +
   photo on the saddle banner; gifts surge it across the dunes. First
   across the line wins, or furthest when the race timer runs out. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '069-dune-derby',
    joinKeyword: 'me',          // suggested default (not stated on source page)
    anyCommentJoin: false,      // streamer option: any comment joins (default off)
    mode: 'camel',              // 'camel' | 'horse' — switchable between races
    alternateModes: false,      // auto-swap camel/horse every race
    modeKeywords: { camel: 'camel', horse: 'horse' }, // comment between races
    lateJoinRule: 'next',       // 'next' = late joiners queue for next race;
                                // 'immediate' = join at the back right away
    trackLengthM: 160,          // TEST-FRIENDLY track; real stream: 1000
    lobbyMs: 5000,              // gathering window (real stream: 30000)
    emptyLobbyMs: 20000,        // no joiners at all -> bot race starts anyway
    raceMs: 60000,              // race timer cap (real stream: 180000 = 3 min);
                                // furthest racer wins at expiry
    podiumMs: 20000,            // podium + next-race countdown (real: 15000)
    visibleRacerCap: 12,        // lanes shown (leaders); rest in progress strip
    minField: 5,                // bot racers fill the field up to this many
    botsEnabled: true,
    botNames: ['Sahara 🤖', 'Dusty 🤖', 'Mirage 🤖', 'Nomad 🤖', 'Oasis 🤖'],
    botSurgeMs: 4500,           // a bot gets a small surge this often
    baseSpeedMin: 2.2,          // idle gallop m/s (random per racer)
    baseSpeedMax: 3.8,
    // Gift -> surge mapping (suggested defaults; not stated on the page).
    // A surge is extra speed for a duration; 1 active surge per racer,
    // further surges queue (cap below) so the pack stays readable.
    surges: {
      like:   { speed: 7,  ms: 1000, label: 'like nudge ❤️' },
      free:   { speed: 14, ms: 1200, label: 'free boost 🔁' },
      small:  { speed: 20, ms: 1200, label: 'boost 🎁' },
      medium: { speed: 30, ms: 2000, label: 'big boost 💨', trail: '💨💨' },
      large:  { speed: 45, ms: 3500, label: 'DESERT STORM 🌪️', trail: '✨🌪️✨' }
    },
    maxQueuedSurges: 3,         // per racer, beyond the active one
    likesPerNudge: 10,          // like batch that earns a nudge / tailwind
    tailwindSpeed: 3,           // shared speed while tailwind blows (m/s)
    tailwindMsPerBatch: 4000,   // tailwind duration per like batch
    giftAutoJoin: true,         // a gifter/follower/sharer with no racer is
                                // entered automatically so no gift is wasted
    leaderboardRows: 5,
    saveIntervalMs: 30000
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.raceMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.raceMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshState() {
    return {
      phase: 'lobby',           // lobby -> racing -> podium -> lobby ...
      mode: SETTINGS.mode,
      racers: {},               // name -> racer
      racerOrder: [],
      nextRaceQueue: [],        // {name, photoUrl} late joiners
      lobbyStartedAt: 0,        // 0 until first racer joins
      phaseEndsAt: 0,
      raceStartedAt: 0,
      tailwindUntil: 0,
      winner: null, podium: [], finishReason: '',
      racesCompleted: 0, raceNumber: 1,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      likeRemainder: {},
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var $ = function (id) { return document.getElementById(id); };
  $('dd-feed').appendChild(feed.root);
  $('dd-leaderboard').appendChild(board.root);
  var ANIMAL = { camel: '🐪', horse: '🐎' };

  // ------------------------------------------------------------ helpers
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function animal() { return ANIMAL[state.mode] || '🐪'; }
  function sortedRacers() {
    return state.racerOrder.map(function (n) { return state.racers[n]; })
      .filter(Boolean)
      .sort(function (a, b) {
        if (b.distance !== a.distance) return b.distance - a.distance;
        return b.giftValue - a.giftValue;
      });
  }
  function leader() { var s = sortedRacers(); return s.length ? s[0] : null; }
  function setMoment(t) { $('dd-moment').textContent = t; }
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }
  function addRacer(name, photoUrl, opts) {
    opts = opts || {};
    if (state.racers[name]) return state.racers[name];
    var r = {
      name: name,
      viewer: { name: name, photoUrl: photoUrl || '', color: TikLive.colorFor(name) },
      distance: opts.distance || 0,
      baseSpeed: SETTINGS.baseSpeedMin +
        Math.random() * (SETTINGS.baseSpeedMax - SETTINGS.baseSpeedMin),
      activeSurge: null, surgeQueue: [], pendingSurges: [],
      giftValue: 0, boosts: 0, bot: !!opts.bot, joinedAt: Date.now()
    };
    state.racers[name] = r;
    state.racerOrder.push(name);
    if (!state.lobbyStartedAt && state.phase === 'lobby') {
      state.lobbyStartedAt = Date.now();
      state.phaseEndsAt = Date.now() + SETTINGS.lobbyMs;
    }
    return r;
  }
  function joinRace(ev, opts) {
    opts = opts || {};
    var name = ev.viewer.name;
    if (state.racers[name]) return state.racers[name]; // one racer per viewer
    if (state.phase === 'racing' && SETTINGS.lateJoinRule === 'next' && !opts.force) {
      var queued = state.nextRaceQueue.some(function (q) { return q.name === name; });
      if (!queued) {
        state.nextRaceQueue.push({ name: name, photoUrl: ev.viewer.photoUrl || '' });
        feed.push({ viewer: ev.viewer, text: '⏳ joined the NEXT race queue — saddle up soon!' });
        setMoment('⏳ ' + name + ' is queued for the next race!');
      }
      renderAll();
      return null;
    }
    var back = 0;
    if (state.phase === 'racing') { // immediate late join: start at the back
      var s = sortedRacers();
      back = s.length ? Math.max(0, s[s.length - 1].distance - 5) : 0;
    }
    var r = addRacer(name, ev.viewer.photoUrl, { distance: back });
    feed.push({ viewer: ev.viewer, text: animal() + ' saddled up for the derby!' });
    setMoment(animal() + ' ' + name + ' joins the race — comment ME to race too!');
    burst(animal());
    TikLive.audio.pop();
    renderAll();
    return r;
  }
  function burst(emoji) {
    var fx = $('dd-fx');
    for (var i = 0; i < 5; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'dd-burst';
          s.textContent = [emoji, '✨', '🏁'][i % 3];
          s.style.left = (10 + Math.random() * 80) + '%';
          s.style.top = (6 + Math.random() * 36) + '%';
          s.style.fontSize = (40 + Math.random() * 36) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 120);
      })(i);
    }
  }
  // Queue a surge on a racer: 1 active at a time, rest queued up to the cap.
  function applySurge(racer, kind) {
    if (!racer) return false;
    var def = SETTINGS.surges[kind];
    if (!def) return false;
    racer.boosts++;
    if (state.phase !== 'racing') { racer.pendingSurges.push(kind); return true; }
    if (!racer.activeSurge) {
      racer.activeSurge = { kind: kind, speed: def.speed, until: Date.now() + def.ms, trail: def.trail || '' };
    } else if (racer.surgeQueue.length < SETTINGS.maxQueuedSurges) {
      racer.surgeQueue.push(kind);
    } else {
      return false; // surge cap reached — pack stays readable
    }
    return true;
  }
  function ensureRacerForBoost(ev) {
    var r = state.racers[ev.viewer.name];
    if (r) return r;
    if (!SETTINGS.giftAutoJoin) return null;
    // During a race with the 'next' rule a boost still enters its owner now,
    // at the back — a paid gift must never be wasted (judgment call).
    return joinRace(ev, { force: true });
  }

  // ------------------------------------------------------------ race flow
  function startRace() {
    if (SETTINGS.botsEnabled) {
      var i = 0;
      while (state.racerOrder.length < SETTINGS.minField && i < SETTINGS.botNames.length) {
        var bn = SETTINGS.botNames[i++];
        if (!state.racers[bn]) addRacer(bn, '', { bot: true });
      }
    }
    state.phase = 'racing';
    state.raceStartedAt = Date.now();
    state.phaseEndsAt = Date.now() + armRoundMs();
    state.racerOrder.forEach(function (n) {
      var r = state.racers[n];
      var pending = r.pendingSurges.splice(0, r.pendingSurges.length);
      // Strongest lobby surge fires first at the start line.
      pending.sort(function (a, b) { return SETTINGS.surges[b].speed - SETTINGS.surges[a].speed; });
      pending.forEach(function (kind) { applySurge(r, kind); });
    });
    setMoment('🏁 THEY\'RE OFF! ' + state.racerOrder.length + ' ' +
      (state.mode === 'camel' ? 'camels' : 'horses') + ' thunder across the dunes!');
    feed.push({ viewer: null, text: '🏁 Race #' + state.raceNumber + ' started — ' +
      state.mode + ' mode, ' + state.racerOrder.length + ' racers!' });
    TikLive.audio.fanfare(); // start horn
    burst('🏁');
    renderAll(); save();
  }
  function finishRace(reason, crossers) {
    if (state.phase !== 'racing') return;
    var ranked = sortedRacers();
    var winner;
    if (crossers && crossers.length > 1) {
      // Photo-finish: same-tick crossers go to more total gift value.
      winner = crossers.slice().sort(function (a, b) {
        if (b.giftValue !== a.giftValue) return b.giftValue - a.giftValue;
        return b.distance - a.distance;
      })[0];
      reason = 'photo-finish';
    } else {
      winner = ranked[0] || null;
    }
    state.phase = 'podium';
    state.finishReason = reason;
    state.winner = winner ? winner.name : null;
    // Podium: winner first, then the rest by distance.
    var rest = ranked.filter(function (r) { return r !== winner; });
    state.podium = (winner ? [winner].concat(rest) : rest).slice(0, 3)
      .map(function (r) { return { name: r.name, distance: Math.round(r.distance), giftValue: r.giftValue, bot: r.bot }; });
    state.racesCompleted++;
    state.phaseEndsAt = Date.now() + SETTINGS.podiumMs;
    var medals = ['🥇', '🥈', '🥉'];
    $('dd-podium-emoji').textContent = '🏆' + animal() + '🎉';
    $('dd-podium-title').textContent = winner
      ? '🏆 ' + winner.name + ' WINS THE DERBY!' : '🏁 RACE OVER!';
    $('dd-podium-sub').textContent = (reason === 'timer'
      ? '⏰ Timer! Furthest racer takes it. '
      : reason === 'photo-finish'
        ? '📸 Photo-finish! Decided by total gift value. '
        : '🏁 First across the finish line! ') +
      (winner ? winner.name + ' covered ' + Math.round(winner.distance) + 'm. ' : '') +
      'Next race soon — comment ME to saddle up!';
    $('dd-podium-stand').innerHTML = state.podium.map(function (p, i) {
      var r = state.racers[p.name];
      return '<div class="dd-stand' + (i === 0 ? ' first' : '') + '">' +
        '<span class="dd-stand-medal">' + medals[i] + '</span>' +
        (r ? TikLive.avatarHTML(r.viewer, 64) : '') +
        '<span class="dd-stand-name">' + TikLive.escapeHtml(p.name) + '</span>' +
        '<span class="dd-stand-dist">' + animal() + ' ' + p.distance + 'm</span></div>';
    }).join('');
    $('dd-podium').classList.remove('hidden');
    setMoment('🏆 ' + (winner ? winner.name : 'Nobody') + ' takes the Dune Derby!');
    feed.push({ viewer: winner ? winner.viewer : null, text: '🏆 WINS race #' +
      state.raceNumber + ' (' + reason + ')!' });
    TikLive.audio.fanfare();
    burst('🏆');
    renderAll(); save();
  }
  function nextRace() {
    var keep = {
      mode: SETTINGS.alternateModes
        ? (state.mode === 'camel' ? 'horse' : 'camel') : state.mode,
      racesCompleted: state.racesCompleted,
      raceNumber: state.raceNumber + 1,
      queue: state.nextRaceQueue,
      totals: {
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins
      }
    };
    state = freshState();
    state.mode = keep.mode;
    state.racesCompleted = keep.racesCompleted;
    state.raceNumber = keep.raceNumber;
    Object.keys(keep.totals).forEach(function (k) { state[k] = keep.totals[k]; });
    $('dd-podium').classList.add('hidden');
    keep.queue.forEach(function (q) { addRacer(q.name, q.photoUrl); });
    setMoment(animal() + ' Race #' + state.raceNumber + ' (' + state.mode +
      ' mode) — comment ME to join!');
    feed.push({ viewer: null, text: animal() + ' Race #' + state.raceNumber +
      ' lobby open — ' + state.mode + ' mode!' });
    resetSessionDepth(); // depth: fresh dust/vote/storm/caravan/saddle/shield each race (crew XP persists)
    renderAll(); save();
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    var now = Date.now();
    var lead = leader();
    $('dd-mode').textContent = state.mode.toUpperCase() + ' ' + animal();
    $('dd-count').textContent = String(state.racerOrder.length);
    $('dd-leader').textContent = lead ? lead.name : '—';
    $('dd-distance').textContent = lead
      ? Math.max(0, Math.round(SETTINGS.trackLengthM - lead.distance)) + 'm' : '—';
    if (state.phase === 'lobby') {
      $('dd-timer').textContent = state.lobbyStartedAt
        ? fmtClock(state.phaseEndsAt - now) : '--';
      $('dd-next').innerHTML = '💬 Comment <b>ME</b> to join race #' + state.raceNumber +
        ' (' + state.mode + ' mode ' + animal() + ')' +
        (state.lobbyStartedAt ? ' — starts in ' + fmtClock(state.phaseEndsAt - now) + '!' : '!');
    } else if (state.phase === 'racing') {
      $('dd-timer').textContent = fmtClock(state.phaseEndsAt - now);
      $('dd-next').textContent = '🏁 ' + (lead ? lead.name + ' leads at ' +
        Math.round(lead.distance) + 'm' : 'Racing!') +
        (now < state.tailwindUntil ? ' · 🌬️ tailwind blowing!' : '') +
        ' · gifts = surges!';
    } else {
      $('dd-timer').textContent = fmtClock(state.phaseEndsAt - now);
      $('dd-next').textContent = '🏆 Podium! Next race in ' +
        fmtClock(state.phaseEndsAt - now) + ' — comment ME to queue up!';
    }
    $('dd-queue').textContent = state.nextRaceQueue.length
      ? '⏳ Next race queue: ' + state.nextRaceQueue.map(function (q) { return q.name; }).join(', ')
      : '';
  }
  function renderLanes() {
    var ranked = sortedRacers();
    var shown = ranked.slice(0, SETTINGS.visibleRacerCap);
    if (!shown.length) {
      $('dd-lanes').innerHTML = '<div class="dd-empty">🌵 No racers yet — comment <b>ME</b> and your ' +
        (state.mode === 'camel' ? 'camel' : 'horse') + ' appears here with your name + photo!</div>';
    } else {
      $('dd-lanes').innerHTML = shown.map(function (r, i) {
        var pct = Math.max(2, Math.min(97, (r.distance / SETTINGS.trackLengthM) * 100));
        var surge = r.activeSurge;
        return '<div class="dd-lane' + (i === 0 && state.phase === 'racing' ? ' leader' : '') + '">' +
          '<span class="dd-lane-start">🌴</span><span class="dd-lane-finish">🏁</span>' +
          (surge && surge.trail ? '<span class="dd-trail" style="left:' + pct + '%">' + surge.trail + '</span>' : '') +
          '<span class="dd-racer' + (state.phase === 'racing' ? ' gallop' : '') + '" style="left:' + pct + '%">' +
          '<span class="dd-banner">' + TikLive.avatarHTML(r.viewer, 30) +
          TikLive.escapeHtml(r.name) + (i === 0 ? ' 👑' : '') + '</span>' +
          '<span class="dd-animal">' + animal() + '</span></span>' +
          '<span class="dd-lane-pos">#' + (i + 1) + ' · ' + Math.round(r.distance) + 'm</span></div>';
      }).join('');
    }
    // Progress strip: every racer, even beyond the visible lane cap.
    var strip = $('dd-strip');
    strip.querySelectorAll('.dd-dot').forEach(function (d) { d.remove(); });
    ranked.forEach(function (r) {
      var dot = document.createElement('span');
      dot.className = 'dd-dot';
      dot.style.left = Math.max(2, Math.min(96, (r.distance / SETTINGS.trackLengthM) * 100)) + '%';
      dot.style.background = TikLive.colorFor(r.name);
      var dotPhoto = r.photoUrl || TikLive.viewerPhoto(r.name);
      if (dotPhoto) {
        dot.style.backgroundImage = 'url("' + String(dotPhoto).replace(/"/g, '%22') + '")';
        dot.style.backgroundSize = 'cover';
        dot.style.backgroundPosition = 'center';
      } else {
        dot.textContent = (r.name.trim().charAt(0) || '?').toUpperCase();
      }
      dot.title = r.name;
      strip.appendChild(dot);
    });
  }
  function renderLeaderboard() {
    board.render(sortedRacers().slice(0, SETTINGS.leaderboardRows).map(function (r) {
      return { name: r.name, photoUrl: r.viewer.photoUrl || '',
        value: Math.round(r.distance), color: TikLive.colorFor(r.name) };
    }));
  }
  function renderAll() { renderHud(); renderLanes(); renderLeaderboard(); }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({ mode: state.mode, racesCompleted: state.racesCompleted,
      raceNumber: state.raceNumber });
  }
  function restore() {
    var saved = store.load();
    if (!saved) return;
    if (saved.mode === 'camel' || saved.mode === 'horse') state.mode = saved.mode;
    state.racesCompleted = saved.racesCompleted || 0;
    state.raceNumber = saved.raceNumber || 1;
  }

  /* ---- DEPTH PASS (bespoke dune-derby): DUST charge — GALLOP taps the
     dust up (+6 dust, 5s per-viewer) and normal chat/likes/gifts/shares/
     follows also charge it; at 60-99 GALLOP is a dust surge for the
     claimer (medium surge +10m, capped short of the line), at 100 unspent
     a DUST DEVIL blows the leader back 8m. OASIS vs MIRAGE vote, first
     to 3, switchable, 45s (oasis: likes charge dust double; mirage:
     shares/follows charge dust double). SANDSTORM hazard (periodic,
     also chat-spotted STORM once 3+ derby crew stand, racing only) vs
     SHADE x3 distinct in 8s (+10 dust) or the storm buries the leader
     back 10m. CARAVAN x3 comeback: once the last racer trails 18m+
     (or 2+ queue for next race) chat caravans them +14m, once per race.
     A GOLDEN SADDLE to claim (SADDLE: free boost + shield vs the next
     dust-devil/sandstorm penalty) every 5 gifts. Derby Crew XP ranks
     persisted in localStorage. All depth words exact-match (no clash
     with ME/HORSE/CAMEL), no-op on the podium (celebration guard); a
     new race resets depth, crew persists. ---- */
  var CREW_KEY = TikLive.roomKey('069-dune-derby-crew');
  var D = { dust: 0, dustClaims: 0, overflows: 0, overflowUntil: 0,
    oasisVotes: 0, mirageVotes: 0, style: null, styleUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, shade: null, shadeWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, stormCallers: {}, leaderPenalties: 0,
    caravan: null, caravanTarget: null, caravanWins: 0, caravanUsed: false,
    goldenPending: 0, saddleClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, dustAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Saddle Rookie', 'Dune Rider', 'Derby Pro', 'Caravan Captain', 'Desert Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the Derby Crew.' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null }; }
    return best;
  }
  function depthActive() { return state.phase === 'lobby' || state.phase === 'racing'; }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '✨ The golden saddle shields the field from the ' + reason + ' — the race holds.' });
    renderDepth();
    return true;
  }
  function penalizeLeader(m, reason) {
    var lead = leader();
    D.leaderPenalties++;
    if (lead) lead.distance = Math.max(0, lead.distance - m);
    feed.push({ viewer: null, text: '🌪️ ' + reason + (lead ? ' — ' + lead.name + ' is blown back ' + m + 'm!' : '!') });
    renderAll();
  }
  function addDust(n) {
    if (!depthActive() || n <= 0) return;
    if (D.dust + n >= 100) {
      D.dust = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '💨 The dust hit 100 unspent — DUST DEVIL across the track!' });
      if (!consumeShield('dust devil')) penalizeLeader(8, 'A dust devil tears through the pack');
    } else D.dust += n;
    renderDepth();
  }
  function checkCaravan() {
    if (typeof D === 'undefined' || !D) return;
    if (state.phase !== 'racing' || D.caravan || D.caravanUsed) return;
    var ranked = sortedRacers();
    if (ranked.length < 2) return;
    var gap = ranked[0].distance - ranked[ranked.length - 1].distance;
    if (gap < 18 && state.nextRaceQueue.length < 2) return;
    D.caravan = { by: {}, count: 0 };
    D.caravanTarget = ranked[ranked.length - 1].name;
    feed.push({ viewer: null, text: '🐪 ' + D.caravanTarget + ' trails the pack — chat: CARAVAN x3 to haul them +14m!' });
    renderDepth();
  }
  function startStorm(caller) {
    var now = Date.now();
    D.lastHazardAt = now; D.hazardUntil = now + 8000; D.hazards++;
    D.nextHazardAt = now + 60000;
    D.shade = { by: {}, count: 0 };
    if (caller) D.stormCallers[caller] = (D.stormCallers[caller] || 0) + 1;
    setMoment('🌪️ SANDSTORM rolling in — chat SHADE x3 in 8s!');
    feed.push({ viewer: null, text: '🌪️ A SANDSTORM rolls over the dunes' +
      (caller ? ' (spotted by ' + caller + ')' : '') + ' — chat: SHADE x3 in 8s or the leader is buried back 10m!' });
    burst('🌪️');
    renderDepth();
  }
  function resetSessionDepth() {
    if (typeof D === 'undefined' || !D) return;
    D.dust = 0; D.overflowUntil = 0;
    D.oasisVotes = 0; D.mirageVotes = 0; D.style = null; D.styleUntil = 0; D.voters = {};
    D.hazardUntil = 0; D.shade = null; D.nextHazardAt = Date.now() + 50000;
    D.caravan = null; D.caravanTarget = null; D.caravanUsed = false;
    D.goldenPending = 0; D.giftsSeen = 0; D.shield = false;
    D.chargeAt = {}; D.dustAt = {};
    renderDepth();
  }
  function resetDepthAll() {
    resetSessionDepth();
    D.dustClaims = 0; D.overflows = 0;
    D.hazards = 0; D.lastHazardAt = 0; D.shadeWins = 0; D.hazardWins = 0;
    D.stormCallers = {}; D.leaderPenalties = 0;
    D.caravanWins = 0; D.saddleClaims = 0; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { dust: document.getElementById('d-dust'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.dust, '💨 DUST DEVIL!', 'd-bad');
    else set(dEls.dust, D.dust >= 60 ? '💨 GALLOP ' + D.dust + '!' : '💨 dust ' + D.dust + '/60',
      D.dust >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🌴OASIS ' + D.oasisVotes + '·🏜️MIRAGE ' + D.mirageVotes +
      (D.style === 'oasis' ? ' 🌴' : D.style === 'mirage' ? ' 🏜️' : ''), D.style ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '⛱️ SHADE ' + (D.shade ? D.shade.count : 0) + '/3', 'd-bad');
    else if (D.caravan) set(dEls.context, '🐪 CARAVAN ' + D.caravan.count + '/3!', 'd-ready');
    else if (D.goldenPending > 0) set(dEls.context, '✨ SADDLE ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '✨ golden shield up', 'd-ready');
    else set(dEls.context, '✨ saddle ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Derby Crew XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (!depthActive()) { feed.push({ viewer: viewerObj(ev), text: animal() + ' podium time — hold that word for the next race.' }); return; }
    if (word === 'GALLOP') {
      if (D.dust >= 60) {
        D.dust = 0; D.dustClaims++; awardXP(ev.viewer, 10);
        var r = ensureRacerForBoost(ev);
        if (r) {
          applySurge(r, 'medium');
          if (state.phase === 'racing')
            r.distance = Math.min(SETTINGS.trackLengthM - 1, r.distance + 10);
        }
        setMoment('💨 GALLOP! ' + name + ' rides the dust surge!');
        feed.push({ viewer: null, text: '💨 GALLOP — ' + name +
          ' spends the dust on a surge for their ' + state.mode + '!' });
        burst('💨');
        TikLive.audio.beep(880, 300);
        renderAll(); save();
      } else if (Date.now() - (D.dustAt[name] || 0) >= 5000) {
        D.dustAt[name] = Date.now();
        feed.push({ viewer: viewerObj(ev), text: '💨 kicks up dust — dust ' + (D.dust + 6) + '/60 (GALLOP lands at 60-99).' });
        addDust(6);
      }
    } else if (word === 'OASIS' || word === 'MIRAGE') {
      var side = word === 'OASIS' ? 'oasis' : 'mirage';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'oasis') D.oasisVotes--; else if (prev === 'mirage') D.mirageVotes--;
        D.voters[name] = side;
        if (side === 'oasis') D.oasisVotes++; else D.mirageVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: viewerObj(ev), text: (side === 'oasis' ? '🌴 OASIS' : '🏜️ MIRAGE') +
          ' — OASIS ' + D.oasisVotes + ' · MIRAGE ' + D.mirageVotes + ' (first to 3 sets the desert mood).' });
        if (D.oasisVotes >= 3 || D.mirageVotes >= 3) {
          D.style = D.oasisVotes >= 3 ? 'oasis' : 'mirage';
          D.styleUntil = Date.now() + 45000;
          D.oasisVotes = 0; D.mirageVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.style === 'oasis'
            ? '🌴 OASIS mood for 45s — every like charges dust double, palm shade for all.'
            : '🏜️ MIRAGE mood for 45s — every share/follow charges dust double, heat shimmer rising.' });
        }
      }
    } else if (word === 'STORM') {
      if (state.phase !== 'racing')
        feed.push({ viewer: viewerObj(ev), text: '🌪️ no storm until the race is running.' });
      else if (Object.keys(D.crew).length < 3)
        feed.push({ viewer: viewerObj(ev), text: '🌪️ clear skies — gather 3 derby crew first.' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: viewerObj(ev), text: '🌪️ the dunes are calm — no storm right now.' });
      else startStorm(name);
    } else if (word === 'SHADE') {
      if (Date.now() < D.hazardUntil && D.shade && !D.shade.by[name]) {
        D.shade.by[name] = 1; D.shade.count++;
        awardXP(ev.viewer, 5);
        if (D.shade.count >= 3) {
          D.hazardUntil = 0; D.shade = null; D.shadeWins++;
          setMoment('⛱️ Shade raised — the field weathers the sandstorm!');
          feed.push({ viewer: null, text: '⛱️ SHADE — crew raises shade against the storm, the field stands, +10 dust.' });
          addDust(10);
        } else feed.push({ viewer: viewerObj(ev), text: '⛱️ SHADE ' + D.shade.count + '/3 — shade the field!' });
      }
    } else if (word === 'CARAVAN') {
      if (D.caravan && !D.caravan.by[name]) {
        D.caravan.by[name] = 1; D.caravan.count++;
        awardXP(ev.viewer, 10);
        if (D.caravan.count >= 3) {
          var target = state.racers[D.caravanTarget];
          var lead = leader();
          if (target) target.distance = Math.min(lead ? lead.distance : target.distance + 14,
            target.distance + 14);
          D.caravan = null; D.caravanUsed = true; D.caravanWins++;
          setMoment('🐪 CARAVAN! ' + D.caravanTarget + ' is hauled back into the race!');
          feed.push({ viewer: null, text: '🐪 CARAVAN — chat hauls ' + D.caravanTarget + ' +14m back into contention!' });
          burst('🐪');
          renderAll(); save();
        } else feed.push({ viewer: viewerObj(ev), text: '🐪 CARAVAN ' + D.caravan.count + '/3 — haul them back!' });
      }
    } else if (word === 'SADDLE') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.saddleClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var sr = ensureRacerForBoost(ev);
        if (sr) applySurge(sr, 'free');
        setMoment('✨ ' + name + ' claims the GOLDEN SADDLE!');
        feed.push({ viewer: null, text: '✨ ' + name + ' claims the GOLDEN SADDLE — a free boost, and its shine shields the field from the next dust devil or sandstorm.' });
        burst('✨');
        renderAll(); save();
      }
    }
    renderDepth();
  }
  renderDepth();
  // depth: periodic sandstorm, hazard expiry, desert-mood expiry, caravan watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var now = Date.now();
    if (state.phase === 'racing' && Object.keys(D.crew).length >= 3 &&
        now >= D.nextHazardAt && now >= D.hazardUntil && now - D.lastHazardAt >= 20000) startStorm(null);
    if (D.shade && now >= D.hazardUntil) {
      D.shade = null; D.hazardWins++;
      if (!consumeShield('sandstorm')) {
        setMoment('🌪️ The sandstorm buries the leader!');
        penalizeLeader(10, 'The sandstorm buries the front of the pack');
      }
      save();
    }
    if (D.style && now >= D.styleUntil) { D.style = null; D.styleUntil = 0; }
    checkCaravan();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (['GALLOP', 'OASIS', 'MIRAGE', 'STORM', 'SHADE', 'CARAVAN', 'SADDLE'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); return;
    }
    var text = String(ev.text || '').trim().toLowerCase();
    var words = text.split(/[^a-z]+/).filter(Boolean);
    // Mode switch between races (lobby / podium only).
    if (state.phase !== 'racing') {
      var target = words.indexOf(SETTINGS.modeKeywords.horse) !== -1 ? 'horse'
        : words.indexOf(SETTINGS.modeKeywords.camel) !== -1 ? 'camel' : null;
      if (target && target !== state.mode) {
        state.mode = target;
        setMoment(animal() + ' Mode switched: ' + target.toUpperCase() + ' racing!');
        feed.push({ viewer: ev.viewer, text: animal() + ' switched the derby to ' + target + ' mode!' });
        TikLive.audio.pop();
        renderAll(); save();
        return;
      }
    }
    if (words.indexOf(SETTINGS.joinKeyword) !== -1 || SETTINGS.anyCommentJoin) {
      if (state.racers[ev.viewer.name]) return; // repeat "me" does nothing
      joinRace(ev);
      return;
    }
    if (depthActive() && words.indexOf(SETTINGS.joinKeyword) === -1 &&
        words.indexOf(SETTINGS.modeKeywords.horse) === -1 &&
        words.indexOf(SETTINGS.modeKeywords.camel) === -1 &&
        Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addDust(3); // depth: chat charges the dust
    }
    var r = state.racers[ev.viewer.name];
    feed.push({ viewer: ev.viewer, text: r
      ? '📣 cheers their ' + state.mode + ' on!'
      : '💬 comment ME to get your own ' + state.mode + '!' });
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    if (depthActive()) addDust(Math.min(D.style === 'oasis' ? 20 : 10,
      Math.floor(n / 20) * (D.style === 'oasis' ? 2 : 1))); // depth: likes charge dust (OASIS doubles)
    var name = ev.viewer.name;
    state.likeRemainder[name] = (state.likeRemainder[name] || 0) + n;
    var batches = Math.floor(state.likeRemainder[name] / SETTINGS.likesPerNudge);
    if (batches > 0) {
      state.likeRemainder[name] -= batches * SETTINGS.likesPerNudge;
      var r = state.racers[name];
      if (r) {
        for (var i = 0; i < batches; i++) applySurge(r, 'like');
        feed.push({ viewer: ev.viewer, text: '❤️ likes nudge their ' + state.mode + ' faster!' });
      } else {
        state.tailwindUntil = Math.max(state.tailwindUntil, Date.now()) +
          batches * SETTINGS.tailwindMsPerBatch;
        feed.push({ viewer: ev.viewer, text: '❤️ likes raise a shared tailwind 🌬️ for the whole field!' });
        setMoment('🌬️ Tailwind! Every racer speeds up!');
      }
    }
    renderHud();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    var tier = TikLive.tier(ev.coins);
    if (depthActive()) { // depth: gifts charge dust, earn XP, drop golden saddles
      if (tier === 'large') { awardXP(ev.viewer, 20); addDust(14); }
      else if (tier === 'medium') { awardXP(ev.viewer, 8); addDust(10); }
      else { awardXP(ev.viewer, 5); addDust(6); }
      D.giftsSeen++;
      if (D.giftsSeen % 5 === 0 && D.goldenPending < 3) {
        D.goldenPending++;
        feed.push({ viewer: null, text: '✨ Every 5th gift drops a GOLDEN SADDLE — first SADDLE takes it (free boost + shield).' });
      }
      renderDepth();
    }
    var r = ensureRacerForBoost(ev);
    if (!r) return;
    r.giftValue += ev.coins || 0;
    var ok = applySurge(r, tier);
    var def = SETTINGS.surges[tier];
    setMoment((tier === 'large' ? '🌪️ DESERT STORM! ' : '🎁 ') + ev.viewer.name +
      ' — ' + def.label + (ok ? '!' : ' (surge cap reached)'));
    feed.push({ viewer: ev.viewer, text: '🎁 ' + def.label + ' for their ' + state.mode +
      (ok ? '' : ' — surge queue full') + '!' });
    TikLive.audio.chaChing();
    if (tier === 'large') burst('🌪️');
    renderAll(); save();
  });
  function freeBoost(ev, icon, verb) {
    var r = ensureRacerForBoost(ev);
    if (!r) return;
    applySurge(r, 'free');
    feed.push({ viewer: ev.viewer, text: icon + ' ' + verb + ' — free boost for their ' + state.mode + '!' });
    setMoment(icon + ' ' + ev.viewer.name + ' ' + verb + ' — free boost!');
    TikLive.audio.pop();
    renderAll();
  }
  TikLive.on('share', function (ev) {
    if (!state.cooldowns.check('share:' + ev.viewer.name, 10000)) return;
    state.totalShares++;
    if (depthActive()) { awardXP(ev.viewer, 3); addDust(D.style === 'mirage' ? 10 : 5); } // depth: shares charge dust (MIRAGE doubles)
    freeBoost(ev, '🔁', 'shared the derby');
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    if (depthActive()) { awardXP(ev.viewer, 5); addDust(D.style === 'mirage' ? 10 : 5); } // depth: follows charge dust (MIRAGE doubles)
    freeBoost(ev, '➕', 'followed');
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    feed.push({ viewer: ev.viewer, text: '✨ arrived at the dunes — comment ME to race! ' + animal() });
    burst('✨'); // join flash
  });

  // ------------------------------------------------------------ loop
  var lastTick = Date.now();
  var bootAt = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(500, now - lastTick);
    lastTick = now;
    if (!TikLive.isConnected()) { // disconnect: freeze positions + timers
      if (state.phaseEndsAt) state.phaseEndsAt += dt;
      if (state.tailwindUntil > now) state.tailwindUntil += dt;
      return;
    }
    if (state.phase === 'lobby') {
      if (state.lobbyStartedAt && now >= state.phaseEndsAt) startRace();
      else if (!state.lobbyStartedAt && SETTINGS.botsEnabled &&
               now - bootAt >= SETTINGS.emptyLobbyMs && state.racesCompleted === 0) {
        startRace(); // empty room: bots race so the scene lives
      }
      renderHud();
      return;
    }
    if (state.phase === 'podium') {
      if (now >= state.phaseEndsAt) nextRace();
      else renderHud();
      return;
    }
    // racing: integrate distances
    var tailwind = now < state.tailwindUntil ? SETTINGS.tailwindSpeed : 0;
    var crossers = [];
    state.racerOrder.forEach(function (n) {
      var r = state.racers[n];
      var speed = r.baseSpeed + tailwind;
      if (r.activeSurge) {
        if (now >= r.activeSurge.until) {
          r.activeSurge = null;
          if (r.surgeQueue.length) {
            var kind = r.surgeQueue.shift();
            var def = SETTINGS.surges[kind];
            r.activeSurge = { kind: kind, speed: def.speed, until: now + def.ms, trail: def.trail || '' };
          }
        } else {
          speed += r.activeSurge.speed;
        }
      }
      r.distance += speed * (dt / 1000);
      if (r.distance >= SETTINGS.trackLengthM) crossers.push(r);
    });
    if (crossers.length) { finishRace('finish', crossers); return; }
    if (now >= state.phaseEndsAt) { finishRace('timer', null); return; }
    renderAll();
  }, 100);
  // Bot surges keep a small field lively (never enough to beat a big gift).
  setInterval(function () {
    if (!TikLive.isConnected() || state.phase !== 'racing') return;
    var bots = state.racerOrder.map(function (n) { return state.racers[n]; })
      .filter(function (r) { return r.bot; });
    if (!bots.length) return;
    var bot = bots[Math.floor(Math.random() * bots.length)];
    applySurge(bot, 'small');
  }, SETTINGS.botSurgeMs);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);


  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  var ddC = $('dd-canvas'), ddX = ddC.getContext('2d');
  var ddParts = [], ddPrevPhase = '', ddPrevBoosts = {}, ddT0 = Date.now();
  var DD_SKINS = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#ffdbac', '#a0663a'];
  var DD_OUTFITS = ['#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#65a30d'];
  var DD_COATS = ['#c98d4b', '#a9713a', '#deb887', '#8b5a2b', '#e6c07a', '#b07d4f'];
  function ddHash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function ddRR(x, y, w, h, r) { ddX.beginPath(); ddX.moveTo(x + r, y); ddX.arcTo(x + w, y, x + w, y + h, r); ddX.arcTo(x + w, y + h, x, y + h, r); ddX.arcTo(x, y + h, x, y, r); ddX.arcTo(x, y, x + w, y, r); ddX.closePath(); }
  function ddCirc(x, y, r, c) { ddX.fillStyle = c; ddX.beginPath(); ddX.arc(x, y, r, 0, 7); ddX.fill(); }
  function ddEll(x, y, rx, ry, c, rot) { ddX.fillStyle = c; ddX.beginPath(); ddX.ellipse(x, y, rx, ry, rot || 0, 0, 7); ddX.fill(); }
  function ddLine(x1, y1, x2, y2, c, w) { ddX.strokeStyle = c; ddX.lineWidth = w; ddX.lineCap = 'round'; ddX.beginPath(); ddX.moveTo(x1, y1); ddX.lineTo(x2, y2); ddX.stroke(); }
  function ddSpawn(x, y, n, colors, spread, up, size, grav) {
    for (var i = 0; i < n; i++) ddParts.push({ x: x, y: y, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * up - 20, life: 1, decay: 0.008 + Math.random() * 0.014, c: colors[i % colors.length], s: size * (0.5 + Math.random()), g: grav, rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.3, rect: Math.random() < 0.45 });
    if (ddParts.length > 420) ddParts.splice(0, ddParts.length - 420);
  }
  function ddDrawParts() {
    for (var i = ddParts.length - 1; i >= 0; i--) { var p = ddParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += p.g / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { ddParts.splice(i, 1); continue; }
      ddX.save(); ddX.globalAlpha = Math.min(1, p.life * 1.6); ddX.translate(p.x, p.y); ddX.rotate(p.rot); ddX.fillStyle = p.c;
      if (p.rect) ddX.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { ddX.beginPath(); ddX.arc(0, 0, p.s / 2, 0, 7); ddX.fill(); }
      ddX.restore(); }
    ddX.globalAlpha = 1;
  }
  function ddPalm(x, y, s, lean) {
    ddX.strokeStyle = '#8a5a2b'; ddX.lineWidth = 9 * s; ddX.lineCap = 'round';
    ddX.beginPath(); ddX.moveTo(x, y); ddX.quadraticCurveTo(x + lean * 18 * s, y - 55 * s, x + lean * 42 * s, y - 104 * s); ddX.stroke();
    var tx = x + lean * 42 * s, ty = y - 104 * s;
    for (var i = 0; i < 7; i++) { var a = Math.PI * (0.05 + i * 0.15);
      ddX.strokeStyle = i % 2 ? '#15803d' : '#22c55e'; ddX.lineWidth = 7 * s;
      ddX.beginPath(); ddX.moveTo(tx, ty);
      ddX.quadraticCurveTo(tx + Math.cos(a) * 52 * s, ty - Math.sin(a) * 42 * s - 12 * s, tx + Math.cos(a) * 82 * s, ty - Math.sin(a) * 30 * s + 26 * s); ddX.stroke(); }
    ddCirc(tx - 8 * s, ty + 8 * s, 7 * s, '#92400e'); ddCirc(tx + 8 * s, ty + 9 * s, 7 * s, '#b45309');
  }
  function ddTent(x, y, s, c1, c2) {
    ddX.fillStyle = c1; ddX.beginPath(); ddX.moveTo(x - 62 * s, y); ddX.lineTo(x, y - 72 * s); ddX.lineTo(x + 62 * s, y); ddX.closePath(); ddX.fill();
    ddX.fillStyle = c2; ddX.beginPath(); ddX.moveTo(x - 30 * s, y); ddX.lineTo(x, y - 72 * s); ddX.lineTo(x + 8 * s, y); ddX.closePath(); ddX.fill();
    ddX.fillStyle = '#451a03'; ddX.beginPath(); ddX.moveTo(x - 14 * s, y); ddX.lineTo(x + 2 * s, y - 40 * s); ddX.lineTo(x + 18 * s, y); ddX.closePath(); ddX.fill();
    ddLine(x, y - 72 * s, x, y - 92 * s, '#78350f', 4 * s);
    ddX.fillStyle = '#dc2626'; ddX.beginPath(); ddX.moveTo(x, y - 92 * s); ddX.lineTo(x + 26 * s, y - 84 * s); ddX.lineTo(x, y - 76 * s); ddX.closePath(); ddX.fill();
  }
  function ddCactus(x, y, s) {
    ddX.fillStyle = '#15803d'; ddRR(x - 9 * s, y - 74 * s, 18 * s, 74 * s, 9 * s); ddX.fill();
    ddRR(x - 30 * s, y - 52 * s, 13 * s, 30 * s, 6 * s); ddX.fill(); ddRR(x - 30 * s, y - 30 * s, 24 * s, 12 * s, 6 * s); ddX.fill();
    ddRR(x + 18 * s, y - 62 * s, 13 * s, 34 * s, 6 * s); ddX.fill(); ddRR(x + 6 * s, y - 38 * s, 25 * s, 12 * s, 6 * s); ddX.fill();
    ddCirc(x, y - 78 * s, 6 * s, '#f472b6'); ddCirc(x, y - 78 * s, 2.5 * s, '#fde68a');
  }
  // Detailed side-profile camel/horse + rider. (x,y)=ground centre, s=scale.
  function ddAnimal(x, y, s, name, t, opts) {
    opts = opts || {};
    var h = ddHash(name), skin = DD_SKINS[h % 6], outfit = DD_OUTFITS[h % 8];
    var coat = state.mode === 'horse' ? ['#a9713a', '#7c4a21', '#d9a45b', '#6b7280', '#e6c07a', '#96613a'][h % 6] : DD_COATS[h % 6];
    var dark = state.mode === 'horse' ? '#2f1d0e' : '#8a5a2b';
    var run = opts.running, ph = t * (opts.fast ? 17 : 10) + (h % 7);
    var bob = run ? Math.abs(Math.sin(ph)) * -7 * s : Math.sin(t * 2 + h) * 2 * s;
    var by = y - 62 * s + bob; // body centre
    ddEll(x, y + 4 * s, 62 * s, 9 * s, 'rgba(69,26,3,.30)');
    // tail
    ddX.strokeStyle = dark; ddX.lineWidth = 7 * s; ddX.lineCap = 'round';
    ddX.beginPath(); ddX.moveTo(x - 56 * s, by - 8 * s);
    ddX.quadraticCurveTo(x - 76 * s, by + 14 * s + Math.sin(ph * 0.7) * 6 * s, x - 70 * s, by + 38 * s); ddX.stroke();
    if (state.mode === 'horse') { ddEll(x - 70 * s, by + 34 * s, 9 * s, 20 * s, dark, 0.3); }
    // far legs
    var legPh = [0, Math.PI, Math.PI * 0.9, Math.PI * 1.9];
    var hipX = [-40, -34, 38, 44];
    for (var li = 0; li < 4; li++) {
      var far = li % 2 === 0, hx = x + hipX[li] * s, hy = by + 16 * s;
      var sw = run ? Math.sin(ph + legPh[li]) : (li % 2 ? 0.12 : -0.12);
      var kx = hx + sw * 30 * s, ky = hy + 26 * s - (run ? Math.max(0, Math.cos(ph + legPh[li])) * 10 * s : 0);
      var fx = kx + (run ? Math.sin(ph + legPh[li] - 0.9) * 24 * s : sw * 8 * s), fy = y - (run ? Math.max(0, Math.sin(ph + legPh[li] + 0.6)) * 14 * s : 0);
      ddLine(hx, hy, kx, ky, far ? dark : coat, 13 * s);
      ddLine(kx, ky, fx, fy - 4 * s, far ? dark : coat, 10 * s);
      ddEll(fx + 3 * s, fy - 2 * s, 8 * s, 4.5 * s, '#451a03');
    }
    // body
    ddEll(x, by, 67 * s, 30 * s, coat); ddX.strokeStyle = 'rgba(69,26,3,.45)'; ddX.lineWidth = 3 * s; ddX.beginPath(); ddX.ellipse(x, by, 67 * s, 30 * s, 0, 0, 7); ddX.stroke();
    ddEll(x - 6 * s, by + 10 * s, 48 * s, 18 * s, 'rgba(255,255,255,.16)');
    if (state.mode === 'camel') {
      ddEll(x - 16 * s, by - 26 * s, 24 * s, 20 * s, coat);
      ddEll(x + 20 * s, by - 24 * s, 20 * s, 17 * s, coat);
      ddEll(x - 16 * s, by - 34 * s, 15 * s, 10 * s, dark);
    }
    // neck + head
    var nx = x + 52 * s, ny = by - 12 * s;
    var hx2 = x + (state.mode === 'camel' ? 82 : 88) * s, hy2 = by - (state.mode === 'camel' ? 58 : 46) * s + (run ? Math.sin(ph) * 3 * s : Math.sin(t * 1.6 + h) * 2 * s);
    ddLine(nx, ny, hx2 - 8 * s, hy2 + 8 * s, coat, 29 * s);
    if (state.mode === 'horse') { // mane
      ddX.strokeStyle = dark; ddX.lineWidth = 11 * s;
      ddX.beginPath(); ddX.moveTo(nx - 12 * s, ny - 6 * s); ddX.quadraticCurveTo(hx2 - 30 * s, hy2 - 6 * s, hx2 - 14 * s, hy2 - 14 * s); ddX.stroke();
    }
    ddEll(hx2, hy2, 28 * s, 16 * s, coat, 0.35);
    ddEll(hx2 + 20 * s, hy2 + 8 * s, 15 * s, 10 * s, coat, 0.35); // muzzle
    ddCirc(hx2 + 26 * s, hy2 + 5 * s, 3 * s, '#451a03'); // nostril
    ddX.strokeStyle = '#451a03'; ddX.lineWidth = 2.6 * s;
    ddX.beginPath(); ddX.arc(hx2 + 16 * s, hy2 + 9 * s, 7 * s, 0.15, 1.5); ddX.stroke(); // smile
    ddEll(hx2 - 10 * s, hy2 - 15 * s, 5 * s, 11 * s, coat, -0.35); // ear
    ddEll(hx2 - 10 * s, hy2 - 15 * s, 2.4 * s, 6 * s, '#f9a8d4', -0.35);
    var blink = (t * 0.6 + h % 3) % 3.4 > 3.25;
    if (blink) ddLine(hx2 + 2 * s, hy2 - 4 * s, hx2 + 11 * s, hy2 - 4 * s, '#1c0a00', 3 * s);
    else { ddCirc(hx2 + 6 * s, hy2 - 5 * s, 4.6 * s, '#1c0a00'); ddCirc(hx2 + 7.6 * s, hy2 - 6.6 * s, 1.6 * s, '#fff'); }
    ddEll(hx2 + 1 * s, hy2 + 4 * s, 6 * s, 4 * s, 'rgba(244,114,182,.5)'); // cheek
    // bridle + reins
    ddLine(hx2 + 12 * s, hy2 - 8 * s, hx2 + 20 * s, hy2 + 12 * s, outfit, 4 * s);
    ddCirc(hx2 + 14 * s, hy2 + 2 * s, 3.4 * s, '#fbbf24');
    // saddle blanket (patterned) + saddle
    var sx = x + 2 * s, sy = by - (state.mode === 'camel' ? 34 : 24) * s;
    ddX.fillStyle = outfit; ddRR(sx - 30 * s, sy, 60 * s, 30 * s, 7 * s); ddX.fill();
    ddX.fillStyle = 'rgba(255,255,255,.85)';
    for (var dI = 0; dI < 4; dI++) { ddX.save(); ddX.translate(sx - 20 * s + dI * 14 * s, sy + 15 * s); ddX.rotate(Math.PI / 4); ddX.fillRect(-4 * s, -4 * s, 8 * s, 8 * s); ddX.restore(); }
    ddX.fillStyle = '#78350f'; ddRR(sx - 20 * s, sy - 9 * s, 42 * s, 13 * s, 6 * s); ddX.fill();
    ddCirc(sx + 20 * s, sy - 6 * s, 5 * s, '#fbbf24');
    // rider
    var ry = sy - 12 * s, lean = run ? 0.16 : 0.04, cheer = opts.cheer;
    var rx = sx - 2 * s + lean * 30 * s;
    ddLine(rx, ry - 6 * s, rx + 20 * s, ry + 16 * s, '#1e3a5f', 11 * s); // near leg
    ddLine(rx + 20 * s, ry + 16 * s, rx + 18 * s, ry + 34 * s, '#1e3a5f', 9 * s);
    ddEll(rx + 23 * s, ry + 36 * s, 9 * s, 5 * s, '#451a03'); // boot
    ddX.save(); ddX.translate(rx, ry - 8 * s); ddX.rotate(lean);
    ddX.fillStyle = outfit; ddRR(-15 * s, -44 * s, 31 * s, 46 * s, 12 * s); ddX.fill(); // torso
    ddX.fillStyle = 'rgba(255,255,255,.9)'; ddRR(-15 * s, -16 * s, 31 * s, 7 * s, 3 * s); ddX.fill(); // sash
    ddCirc(0, -30 * s, 5 * s, '#fbbf24'); // medallion
    ddX.restore();
    var shX = rx + lean * 34 * s, shY = ry - 44 * s;
    if (cheer) {
      var wv = Math.sin(t * 9 + h) * 8 * s;
      ddLine(shX, shY, shX - 26 * s, shY - 34 * s + wv, outfit, 10 * s);
      ddLine(shX, shY, shX + 28 * s, shY - 36 * s - wv, outfit, 10 * s);
      ddCirc(shX - 27 * s, shY - 36 * s + wv, 7 * s, skin); ddCirc(shX + 29 * s, shY - 38 * s - wv, 7 * s, skin);
    } else {
      ddLine(shX, shY, shX + 30 * s, shY + 16 * s, outfit, 10 * s); // arm to reins
      ddCirc(shX + 31 * s, shY + 17 * s, 7 * s, skin);
      ddLine(shX + 31 * s, shY + 17 * s, hx2 + 16 * s, hy2 + 10 * s, '#451a03', 3 * s); // rein
    }
    // head + face
    var fX = rx + lean * 40 * s, fY = ry - 66 * s;
    ddCirc(fX, fY, 17 * s, skin);
    ddEll(fX - 15 * s, fY + 2 * s, 4 * s, 6 * s, skin); // ear
    if (h % 3 === 0) { // turban
      ddEll(fX, fY - 13 * s, 19 * s, 12 * s, outfit);
      ddEll(fX, fY - 19 * s, 13 * s, 8 * s, outfit);
      ddCirc(fX + 8 * s, fY - 14 * s, 4.5 * s, '#fbbf24');
    } else if (h % 3 === 1) { // cap
      ddEll(fX, fY - 10 * s, 18 * s, 10 * s, outfit);
      ddEll(fX + 17 * s, fY - 7 * s, 11 * s, 4 * s, outfit);
      ddCirc(fX, fY - 19 * s, 4 * s, '#fff');
    } else { // hair + headband
      ddEll(fX - 3 * s, fY - 11 * s, 17 * s, 10 * s, '#241407');
      ddX.fillStyle = outfit; ddRR(fX - 17 * s, fY - 13 * s, 34 * s, 7 * s, 3 * s); ddX.fill();
    }
    if (blink) { ddLine(fX + 3 * s, fY, fX + 9 * s, fY, '#1c0a00', 2.6 * s); }
    else { ddCirc(fX + 7 * s, fY - 1 * s, 2.8 * s, '#1c0a00'); ddCirc(fX + 8 * s, fY - 2 * s, 1 * s, '#fff'); }
    ddX.strokeStyle = '#7c2d12'; ddX.lineWidth = 2.6 * s;
    ddX.beginPath();
    if (opts.fast || cheer) ddX.arc(fX + 7 * s, fY + 6 * s, 6 * s, 0.1, Math.PI * 0.85);
    else ddX.arc(fX + 6 * s, fY + 5 * s, 6 * s, 0.2, 1.6);
    ddX.stroke();
    ddEll(fX + 1 * s, fY + 6 * s, 5 * s, 3.4 * s, 'rgba(244,114,182,.55)');
    if (opts.crown) {
      ddX.fillStyle = '#fbbf24'; ddX.beginPath();
      ddX.moveTo(fX - 15 * s, fY - 22 * s); ddX.lineTo(fX - 15 * s, fY - 38 * s); ddX.lineTo(fX - 6 * s, fY - 28 * s);
      ddX.lineTo(fX, fY - 42 * s); ddX.lineTo(fX + 7 * s, fY - 28 * s); ddX.lineTo(fX + 15 * s, fY - 38 * s);
      ddX.lineTo(fX + 15 * s, fY - 22 * s); ddX.closePath(); ddX.fill();
      ddCirc(fX, fY - 27 * s, 3.4 * s, '#dc2626');
    }
    return { headX: fX, headY: fY - 24 * s, tailX: x - 62 * s, tailY: by + 18 * s };
  }
  function ddNameTag(x, y, name, sub, crown) {
    var label = (crown ? '👑 ' : '') + name + (sub ? ' · ' + sub : '');
    ddX.font = '900 25px system-ui, sans-serif';
    var w = Math.min(360, ddX.measureText(label).width + 62);
    ddX.fillStyle = 'rgba(69,26,3,.95)'; ddRR(x - w / 2, y - 20, w, 40, 20); ddX.fill();
    ddX.strokeStyle = crown ? '#fef08a' : 'rgba(255,255,255,.75)'; ddX.lineWidth = 2.5; ddRR(x - w / 2, y - 20, w, 40, 20); ddX.stroke();
    TikLive.drawAvatar(ddX, { name: name }, x - w / 2 + 22, y, 15);
    ddX.fillStyle = '#fff'; ddX.textBaseline = 'middle';
    ddX.font = '900 25px system-ui, sans-serif'; ddX.textAlign = 'left';
    ddX.fillText(label, x - w / 2 + 44, y + 1);
    ddX.textAlign = 'center';
  }

  // PASS-19 scene density (draw only): mesa strata, ridge caravan, oasis,
  // dust devil; lane sand texture; foreground dune corners.
  function p19SkyExtra(t, scroll) {
    // strata bands across the mesas
    [[90, 300, 210, 92], [700, 292, 260, 104], [430, 312, 170, 72]].forEach(function (m) {
      var mx = m[0] - (scroll * 0.12 % 60);
      for (var b = 1; b < 4; b++) {
        var yy = m[1] - m[3] + b * (m[3] / 4), hw = m[2] * (0.34 + b * 0.055);
        ddX.save(); ddX.globalAlpha = 0.4; ddLine(mx - hw, yy, mx + hw, yy, b % 2 ? '#8a4a24' : '#e0a266', 6); ddX.restore();
      }
      ddCactus(mx - m[2] * 0.2, m[1] - m[3] + 4, 0.34);
      ddEll(mx + m[2] * 0.22, m[1] - m[3] + 2, 17, 8, '#9a6a44');
    });
    // distant caravan silhouettes walking the dune ridge
    for (var c = 0; c < 5; c++) {
      var cx2 = ((t * 15 + c * 64) % 1240) - 110;
      var cy2 = 392 + Math.sin(cx2 * 0.006 + scroll * 0.6) * 13 - c * 2;
      ddX.save(); ddX.globalAlpha = 0.52; ddX.fillStyle = '#5b3413'; ddX.strokeStyle = '#5b3413';
      ddEll(cx2, cy2 - 17, 21, 10, '#5b3413'); ddEll(cx2 - 5, cy2 - 26, 9, 8, '#5b3413'); ddEll(cx2 + 8, cy2 - 25, 8, 7, '#5b3413');
      ddLine(cx2 + 17, cy2 - 20, cx2 + 28, cy2 - 34, '#5b3413', 7); ddEll(cx2 + 31, cy2 - 35, 8, 5, '#5b3413');
      var step = Math.sin(t * 6 + c * 2) * 6;
      ddLine(cx2 - 13, cy2 - 9, cx2 - 15 + step, cy2 + 8, '#5b3413', 5);
      ddLine(cx2 + 13, cy2 - 9, cx2 + 15 - step, cy2 + 8, '#5b3413', 5);
      if (c === 2) { ddCirc(cx2 + 1, cy2 - 44, 6, '#5b3413'); ddLine(cx2 + 1, cy2 - 38, cx2 + 3, cy2 - 27, '#5b3413', 7); }
      ddX.restore();
    }
    // oasis pool glinting between the tents, reeds + sparkle
    var og = ddX.createLinearGradient(360, 428, 672, 464);
    og.addColorStop(0, '#67e8f9'); og.addColorStop(0.55, '#0ea5b7'); og.addColorStop(1, '#155e75');
    ddEll(516, 447, 158, 21, og); ddEll(516, 442, 132, 13, 'rgba(255,255,255,.34)');
    for (var sp = 0; sp < 9; sp++) {
      var sx = 396 + ((sp * 53 + t * 26) % 240);
      ddX.save(); ddX.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * 3 + sp * 1.9));
      ddLine(sx, 447 + (sp % 3) * 5 - 5, sx + 17, 447 + (sp % 3) * 5 - 5, '#fff', 3); ddX.restore();
    }
    [368, 664].forEach(function (rx) {
      for (var rd = 0; rd < 6; rd++) {
        ddX.strokeStyle = rd % 2 ? '#15803d' : '#22c55e'; ddX.lineWidth = 4; ddX.lineCap = 'round'; ddX.beginPath();
        ddX.moveTo(rx + (rd - 3) * 7, 452);
        ddX.quadraticCurveTo(rx + (rd - 3) * 10 + Math.sin(t * 2 + rd) * 4, 428, rx + (rd - 3) * 13 + Math.sin(t * 2.4 + rd) * 6, 410 - (rd % 3) * 7);
        ddX.stroke();
      }
    });
    // small dust devil wandering the far dune
    var dvx = 640 + Math.sin(t * 0.32) * 130;
    ddX.save(); ddX.globalAlpha = 0.4; ddX.strokeStyle = '#fef3c7'; ddX.lineCap = 'round';
    for (var sw = 0; sw < 4; sw++) {
      ddX.lineWidth = 5 - sw * 0.7; ddX.beginPath();
      ddX.arc(dvx + Math.sin(t * 5 + sw) * 7, 438 - sw * 17, 12 + sw * 8, t * 7 + sw, t * 7 + sw + 4.1); ddX.stroke();
    }
    ddX.restore();
    // scattered horizon rocks + dry bushes
    for (var rk = 0; rk < 12; rk++) {
      var rx2 = 36 + ((rk * 167) % 960), ry2 = 438 + (rk % 3) * 11;
      if (rk % 3 === 0) { ddEll(rx2, ry2, 15, 8, '#a9713a'); ddEll(rx2 - 4, ry2 - 4, 9, 5, '#c98d4b'); }
      else { ddX.strokeStyle = 'rgba(101,163,13,.75)'; ddX.lineWidth = 3.4; ddX.lineCap = 'round';
        for (var tw2 = 0; tw2 < 5; tw2++) { ddX.beginPath(); ddX.moveTo(rx2, ry2);
          ddX.quadraticCurveTo(rx2 + (tw2 - 2) * 9, ry2 - 13, rx2 + (tw2 - 2) * 14, ry2 - 21 - (tw2 % 2) * 6); ddX.stroke(); } }
    }
  }
  function p19LaneTexture(ly, laneH, ground, i) {
    // sand speckles, wind ripples, hoofprints, pebbles in the lane
    for (var k = 0; k < 30; k++) {
      var sx = 46 + ((k * 173 + i * 61) % 938);
      var sy = ly + 13 + ((k * 37 + i * 23) % Math.max(18, laneH - 26));
      ddEll(sx, sy, 4.6 + (k % 3) * 2.2, 2.1, k % 2 ? 'rgba(146,64,14,.30)' : 'rgba(255,251,235,.42)');
    }
    ddX.save(); ddX.strokeStyle = 'rgba(180,100,30,.34)'; ddX.lineWidth = 3; ddX.lineCap = 'round';
    for (var rp = 0; rp < 6; rp++) {
      var rx = 120 + rp * 152 + (i % 2) * 62, ry = ly + laneH * (0.34 + (rp % 3) * 0.2);
      ddX.beginPath(); ddX.arc(rx, ry, 30, Math.PI * 1.12, Math.PI * 1.78); ddX.stroke();
      ddX.beginPath(); ddX.arc(rx + 44, ry + 7, 22, Math.PI * 1.12, Math.PI * 1.78); ddX.stroke();
    }
    ddX.restore();
    for (var hp = 0; hp < 9; hp++) {
      var hx = 150 + hp * 96 + (i % 3) * 26, hy = ground - 13 - (hp % 2) * 9;
      ddEll(hx, hy, 6.5, 4, 'rgba(124,45,18,.4)', 0.4); ddEll(hx + 15, hy + 6, 6.5, 4, 'rgba(124,45,18,.32)', 0.4);
    }
    var rockX = 240 + ((i * 293) % 640);
    ddEll(rockX, ground - 5, 15, 8, '#b07d4f'); ddEll(rockX - 5, ground - 9, 9, 5.5, '#d9a45b');
    if (i % 2 === 0) { // sun-bleached bone
      ddLine(rockX + 190, ground - 8, rockX + 224, ground - 15, '#fff7ed', 7);
      ddCirc(rockX + 188, ground - 11, 6, '#fff7ed'); ddCirc(rockX + 188, ground - 4, 6, '#fff7ed');
      ddCirc(rockX + 226, ground - 18, 6, '#fff7ed'); ddCirc(rockX + 226, ground - 11, 6, '#fff7ed');
    }
  }
  function p19Front(t) {
    // foreground dune lips + cacti framing the bottom corners
    ddEll(-96, 1048, 248, 82, '#92400e'); ddEll(1128, 1048, 248, 82, '#92400e');
    ddEll(-96, 1036, 220, 66, '#b45309'); ddEll(1128, 1036, 220, 66, '#b45309');
    ddCactus(20, 1006, 0.5); ddCactus(1014, 1006, 0.56);
    [[66, 992], [966, 990], [104, 1000], [928, 1000]].forEach(function (rk, ri) {
      ddEll(rk[0], rk[1], 17 - ri * 2, 9, '#a9713a'); ddEll(rk[0] - 5, rk[1] - 5, 10, 5.5, '#deb887');
      ddX.strokeStyle = 'rgba(101,163,13,.85)'; ddX.lineWidth = 3.6; ddX.lineCap = 'round';
      for (var tw = 0; tw < 4; tw++) { ddX.beginPath(); ddX.moveTo(rk[0] + 22, rk[1] + 4);
        ddX.quadraticCurveTo(rk[0] + 22 + (tw - 2) * 7 + Math.sin(t * 2.6 + tw + ri) * 3, rk[1] - 12, rk[0] + 22 + (tw - 2) * 11, rk[1] - 24); ddX.stroke(); }
    });
    // palm fronds drooping into the top corners
    [[-8, 1], [1040, -1]].forEach(function (cn, ci) {
      for (var lf = 0; lf < 5; lf++) {
        var sway = Math.sin(t * 1.8 + lf * 1.5 + ci * 3) * 7;
        ddX.strokeStyle = lf % 2 ? 'rgba(21,101,52,.92)' : 'rgba(22,163,74,.92)';
        ddX.lineWidth = 9 - lf; ddX.lineCap = 'round'; ddX.beginPath();
        ddX.moveTo(cn[0], -10 + lf * 9);
        ddX.quadraticCurveTo(cn[0] + cn[1] * 104, 6 + lf * 15, cn[0] + cn[1] * (168 + lf * 12), 58 + lf * 24 + sway);
        ddX.stroke();
      }
    });
  }

  function ddSky(t, scroll) {
    var g = ddX.createLinearGradient(0, 0, 0, 1000);
    g.addColorStop(0, '#7dd3fc'); g.addColorStop(0.34, '#fde68a'); g.addColorStop(0.58, '#fbbf24'); g.addColorStop(1, '#d97706');
    ddX.fillStyle = g; ddX.fillRect(0, 0, 1032, 1000);
    // sun + rays
    var sg = ddX.createRadialGradient(872, 118, 10, 872, 118, 190);
    sg.addColorStop(0, 'rgba(254,249,195,.95)'); sg.addColorStop(0.35, 'rgba(253,224,71,.55)'); sg.addColorStop(1, 'rgba(253,224,71,0)');
    ddX.fillStyle = sg; ddX.fillRect(640, 0, 392, 330);
    ddCirc(872, 118, 52, '#fef08a'); ddCirc(872, 118, 44, '#fde047');
    ddCirc(858, 106, 5, '#854d0e'); ddCirc(886, 106, 5, '#854d0e');
    ddX.strokeStyle = '#854d0e'; ddX.lineWidth = 4; ddX.beginPath(); ddX.arc(872, 120, 20, 0.25, Math.PI - 0.25); ddX.stroke();
    ddEll(846, 122, 9, 6, 'rgba(251,146,60,.7)'); ddEll(898, 122, 9, 6, 'rgba(251,146,60,.7)');
    // clouds
    for (var ci = 0; ci < 4; ci++) {
      var cx = ((ci * 290 + t * (7 + ci * 3)) % 1240) - 110, cy = 62 + ci * 44;
      ddX.fillStyle = 'rgba(255,255,255,.88)';
      ddEll(cx, cy, 58, 21, 'rgba(255,255,255,.88)'); ddEll(cx - 38, cy + 7, 38, 16, 'rgba(255,255,255,.88)'); ddEll(cx + 40, cy + 7, 42, 17, 'rgba(255,255,255,.88)');
    }
    // birds
    ddX.strokeStyle = 'rgba(69,26,3,.75)'; ddX.lineWidth = 3.4; ddX.lineCap = 'round';
    for (var bi = 0; bi < 5; bi++) {
      var bx = ((bi * 230 + t * 26) % 1180) - 70, byy = 96 + (bi % 3) * 38 + Math.sin(t * 2 + bi) * 6, flap = Math.sin(t * 8 + bi * 2) * 7;
      ddX.beginPath(); ddX.moveTo(bx - 15, byy + flap); ddX.quadraticCurveTo(bx - 5, byy - 7, bx, byy);
      ddX.quadraticCurveTo(bx + 5, byy - 7, bx + 15, byy + flap); ddX.stroke();
    }
    // hot-air balloon drifting over the derby
    var balX = 196 + Math.sin(t * 0.22) * 46, balY = 158 + Math.sin(t * 0.7) * 10;
    ddX.save(); ddX.beginPath(); ddX.ellipse(balX, balY, 54, 62, 0, 0, 7); ddX.clip();
    for (var bs = 0; bs < 5; bs++) { ddX.fillStyle = ['#dc2626', '#f59e0b', '#fef3c7', '#0891b2', '#7c3aed'][bs];
      ddX.fillRect(balX - 54 + bs * 22, balY - 62, 22, 124); }
    ddX.restore();
    ddX.strokeStyle = 'rgba(69,26,3,.5)'; ddX.lineWidth = 3; ddX.beginPath(); ddX.ellipse(balX, balY, 54, 62, 0, 0, 7); ddX.stroke();
    ddLine(balX - 30, balY + 52, balX - 16, balY + 84, '#78350f', 3); ddLine(balX + 30, balY + 52, balX + 16, balY + 84, '#78350f', 3);
    ddX.fillStyle = '#92400e'; ddRR(balX - 20, balY + 84, 40, 26, 5); ddX.fill();
    ddCirc(balX, balY + 78, 10, '#f2c79b'); ddEll(balX, balY + 70, 11, 6, '#dc2626');
    // mesas + far dunes (parallax)
    ddX.fillStyle = '#c2703d';
    [[90, 300, 210, 92], [700, 292, 260, 104], [430, 312, 170, 72]].forEach(function (m) {
      var mx = m[0] - (scroll * 0.12 % 60);
      ddX.beginPath(); ddX.moveTo(mx - m[2] / 2, m[1]); ddX.lineTo(mx - m[2] / 3, m[1] - m[3]); ddX.lineTo(mx + m[2] / 3, m[1] - m[3]); ddX.lineTo(mx + m[2] / 2, m[1]); ddX.closePath(); ddX.fill();
      ddX.fillStyle = 'rgba(255,255,255,.20)'; ddX.fillRect(mx - m[2] / 3, m[1] - m[3], m[2] * 0.66, 9); ddX.fillStyle = '#c2703d';
    });
    function duneLayer(baseY, amp, color, par) {
      ddX.fillStyle = color; ddX.beginPath(); ddX.moveTo(0, 1000);
      for (var px = 0; px <= 1032; px += 24) {
        var py = baseY + Math.sin((px + scroll * par) * 0.006) * amp + Math.sin((px + scroll * par) * 0.017) * amp * 0.35;
        ddX.lineTo(px, py);
      }
      ddX.lineTo(1032, 1000); ddX.closePath(); ddX.fill();
    }
    duneLayer(356, 34, '#e8a54b', 0.35);
    duneLayer(414, 30, '#dd9435', 0.6);
    ddTent(120, 434, 0.95, '#fef3c7', '#f59e0b');
    ddTent(918, 440, 0.8, '#fee2e2', '#dc2626');
    ddPalm(232, 446, 0.95, 1); ddPalm(806, 452, 0.85, -1); ddPalm(52, 472, 0.7, 1);
    ddCactus(982, 470, 0.72);
    p19SkyExtra(t, scroll); // PASS-19 (oasis now drawn)
    // PASS-22 sky + midground (draw only, behind lanes/racers): heat
    // haze, distant ridge crowd + flags, banner plane, kite, horizon
    // fence. Deterministic by index; no mechanics touched.
    for (var hz = 0; hz < 4; hz++) {
      ddX.save(); ddX.globalAlpha = 0.16; ddX.strokeStyle = '#fff7ed';
      ddX.lineWidth = 7 - hz; ddX.lineCap = 'round'; ddX.beginPath();
      for (var hx = 0; hx <= 1032; hx += 48) {
        var hy = 318 + hz * 34 + Math.sin(hx * 0.02 + t * 2.2 + hz * 2) * 6;
        if (hx === 0) ddX.moveTo(hx, hy); else ddX.lineTo(hx, hy);
      }
      ddX.stroke(); ddX.restore();
    }
    // distant dune ridge with spectator silhouettes + flags
    ddX.fillStyle = 'rgba(146,64,14,.55)'; ddX.beginPath(); ddX.moveTo(0, 470);
    for (var rx3 = 0; rx3 <= 1032; rx3 += 36)
      ddX.lineTo(rx3, 402 + Math.sin(rx3 * 0.008 + 1.4) * 17);
    ddX.lineTo(1032, 470); ddX.closePath(); ddX.fill();
    for (var sp2 = 0; sp2 < 22; sp2++) {
      var sx3 = 26 + sp2 * 46 + (sp2 % 3) * 7;
      var sy3 = 402 + Math.sin(sx3 * 0.008 + 1.4) * 17;
      ddX.save(); ddX.globalAlpha = 0.62;
      ddCirc(sx3, sy3 - 13 + Math.abs(Math.sin(t * 3.4 + sp2)) * -3, 6, '#451a03');
      ddEll(sx3, sy3 - 2, 8, 7, '#451a03'); ddX.restore();
      if (sp2 % 5 === 2) { ddLine(sx3 + 9, sy3, sx3 + 9, sy3 - 34, '#451a03', 3);
        ddX.fillStyle = ['#dc2626', '#0891b2', '#65a30d', '#db2777'][sp2 % 4];
        ddX.beginPath(); ddX.moveTo(sx3 + 9, sy3 - 34);
        ddX.lineTo(sx3 + 31 + Math.sin(t * 6 + sp2) * 3, sy3 - 27);
        ddX.lineTo(sx3 + 9, sy3 - 20); ddX.closePath(); ddX.fill(); }
    }
    // banner plane crossing the sky (right of the ceremony card zone)
    var plX = 800 + Math.sin(t * 0.3) * 42, plY = 226 + Math.sin(t * 1.1) * 8;
    ddLine(plX - 34, plY + 4, plX - 118, plY + 16, 'rgba(69,26,3,.7)', 3);
    ddX.fillStyle = '#fffbeb'; ddRR(plX - 318, plY - 2, 200, 38, 8); ddX.fill();
    ddX.lineWidth = 3; ddX.strokeStyle = '#b45309'; ddRR(plX - 318, plY - 2, 200, 38, 8); ddX.stroke();
    ddX.fillStyle = '#9a3412'; ddX.font = '900 26px system-ui, sans-serif';
    ddX.textAlign = 'center'; ddX.textBaseline = 'middle';
    ddX.fillText('🏁 DUNE DERBY', plX - 218, plY + 18);
    ddEll(plX, plY, 40, 15, '#dc2626'); ddEll(plX + 30, plY - 6, 15, 11, '#bae6fd');
    ddX.fillStyle = '#f59e0b'; ddX.beginPath(); ddX.moveTo(plX - 6, plY - 8); ddX.lineTo(plX + 14, plY - 34); ddX.lineTo(plX + 26, plY - 8); ddX.closePath(); ddX.fill();
    ddX.beginPath(); ddX.moveTo(plX - 38, plY - 4); ddX.lineTo(plX - 56, plY - 24); ddX.lineTo(plX - 44, plY + 4); ddX.closePath(); ddX.fill();
    ddLine(plX + 42, plY - 18, plX + 42, plY + 14, '#451a03', 5);
    // kite left sky + extra bird flock
    var ktX = 118 + Math.sin(t * 0.8) * 26, ktY = 252 + Math.sin(t * 1.6) * 13;
    ddX.fillStyle = '#0891b2'; ddX.beginPath(); ddX.moveTo(ktX, ktY - 34); ddX.lineTo(ktX + 27, ktY); ddX.lineTo(ktX, ktY + 40); ddX.lineTo(ktX - 27, ktY); ddX.closePath(); ddX.fill();
    ddX.fillStyle = '#f59e0b'; ddX.beginPath(); ddX.moveTo(ktX, ktY - 34); ddX.lineTo(ktX + 27, ktY); ddX.lineTo(ktX, ktY); ddX.closePath(); ddX.fill();
    ddX.strokeStyle = 'rgba(69,26,3,.6)'; ddX.lineWidth = 2.6; ddX.beginPath();
    ddX.moveTo(ktX, ktY + 40);
    ddX.quadraticCurveTo(ktX - 26 + Math.sin(t * 3) * 9, ktY + 84, ktX - 8, ktY + 126); ddX.stroke();
    for (var bd2 = 0; bd2 < 6; bd2++) {
      var bx3 = 560 + bd2 * 44 + Math.sin(t * 0.9 + bd2) * 8, by3 = 196 + (bd2 % 3) * 26;
      var fl2 = Math.sin(t * 9 + bd2 * 2) * 6;
      ddX.strokeStyle = 'rgba(69,26,3,.8)'; ddX.lineWidth = 3.6; ddX.lineCap = 'round';
      ddX.beginPath(); ddX.moveTo(bx3 - 16, by3 + fl2);
      ddX.quadraticCurveTo(bx3 - 5, by3 - 8, bx3, by3);
      ddX.quadraticCurveTo(bx3 + 5, by3 - 8, bx3 + 16, by3 + fl2); ddX.stroke();
    }
    // horizon fence + pennants above the lanes, hay bales + trough
    for (var fp2 = 0; fp2 < 15; fp2++) {
      var fx4 = 34 + fp2 * 70;
      ddLine(fx4, 468, fx4, 438, '#78350f', 6);
      if (fp2 < 14) { ddLine(fx4, 446, fx4 + 70, 446, 'rgba(120,53,15,.8)', 4);
        ddX.fillStyle = ['#dc2626', '#f59e0b', '#0891b2', '#fef3c7'][fp2 % 4];
        ddX.beginPath(); ddX.moveTo(fx4 + 22, 446); ddX.lineTo(fx4 + 48, 446);
        ddX.lineTo(fx4 + 35 + Math.sin(t * 4 + fp2) * 3, 466); ddX.closePath(); ddX.fill(); }
    }
    [176, 856].forEach(function (hbx) {
      ddCirc(hbx, 452, 19, '#eab308'); ddCirc(hbx, 452, 12, '#facc15'); ddCirc(hbx, 452, 5, '#a16207'); });
    ddX.fillStyle = '#0e7490'; ddRR(636, 448, 74, 17, 7); ddX.fill();
    ddEll(673, 449, 33, 6, '#67e8f9');
  }
  function ddDraw(t) {
    var ranked = sortedRacers();
    var lead = ranked[0];
    var scroll = lead ? lead.distance * 6 : t * 4;
    ddSky(t, scroll);
    // reactions: phase + boost changes -> particles
    if (state.phase !== ddPrevPhase) {
      if (state.phase === 'podium') ddSpawn(516, 330, 130, ['#fbbf24', '#f472b6', '#38bdf8', '#4ade80', '#fff'], 620, 330, 15, 240);
      if (state.phase === 'racing') ddSpawn(120, 560, 60, ['#fff', '#fde68a', '#f59e0b'], 420, 260, 13, 200);
      ddPrevPhase = state.phase;
    }
    ranked.forEach(function (r) {
      ddPrevBoosts[r.name] = r.boosts;
    });
    if (state.phase === 'podium' && Math.random() < 0.5)
      ddSpawn(140 + Math.random() * 750, 300 + Math.random() * 90, 3, ['#fbbf24', '#f472b6', '#38bdf8', '#4ade80'], 130, 60, 13, 210);
    if (Date.now() < state.tailwindUntil && Math.random() < 0.1)
      ddParts.push({ x: -10, y: 380 + Math.random() * 380, vx: 330 + Math.random() * 160, vy: Math.sin(t * 6) * 26, life: 1, decay: 0.012, c: '#bbf7d0', s: 11, g: 0, rot: t * 4, vr: 0.16, rect: true });

    if (state.phase === 'podium' && state.podium.length) {
      // ground + podium steps
      ddX.fillStyle = '#b45309'; ddX.fillRect(0, 856, 1032, 144);
      ddX.fillStyle = 'rgba(255,251,235,.25)';
      for (var gi = 0; gi < 26; gi++) ddEll((gi * 83 + 30) % 1032, 876 + (gi * 37) % 100, 22, 5, 'rgba(255,251,235,.22)');
      var steps = [{ x: 516, top: 782, h: 150, c: '#f59e0b' }, { x: 252, top: 820, h: 112, c: '#d6d3d1' }, { x: 780, top: 844, h: 88, c: '#d97706' }];
      var order = [0, 1, 2];
      // side racers first, winner last (front)
      [1, 2, 0].forEach(function (idx) {
        var p = state.podium[idx]; if (!p) return;
        var st = steps[idx];
        ddX.fillStyle = st.c; ddRR(st.x - 128, st.top, 256, st.h, 12); ddX.fill();
        ddX.fillStyle = 'rgba(255,255,255,.4)'; ddRR(st.x - 128, st.top, 256, 15, 7); ddX.fill();
        ddX.fillStyle = '#451a03'; ddX.font = '900 54px system-ui, sans-serif'; ddX.textAlign = 'center'; ddX.textBaseline = 'middle';
        ddX.fillText(String(idx + 1), st.x, st.top + st.h / 2 + 16);
        var sc = idx === 0 ? 1.28 : 1.02;
        var hop = Math.abs(Math.sin(t * 4.4 + idx * 1.7)) * (idx === 0 ? 17 : 10);
        var pos = ddAnimal(st.x, st.top - hop, sc, p.name, t, { cheer: true, crown: idx === 0 });
        ddNameTag(st.x, pos.headY - 34, p.name, p.distance + 'm', idx === 0);
        if (idx === 0) { // trophy beside winner
          var tx = st.x + 168, ty = st.top - 128 + Math.sin(t * 3) * 6;
          ddX.fillStyle = '#fbbf24'; ddRR(tx - 30, ty - 38, 60, 52, 10); ddX.fill();
          ddX.strokeStyle = '#f59e0b'; ddX.lineWidth = 8;
          ddX.beginPath(); ddX.arc(tx - 36, ty - 14, 17, Math.PI * 0.5, Math.PI * 1.55); ddX.stroke();
          ddX.beginPath(); ddX.arc(tx + 36, ty - 14, 17, -Math.PI * 0.55, Math.PI * 0.5); ddX.stroke();
          ddX.fillStyle = '#d97706'; ddRR(tx - 8, ty + 14, 16, 24, 4); ddX.fill(); ddRR(tx - 26, ty + 38, 52, 12, 5); ddX.fill();
          ddCirc(tx, ty - 12, 11, '#fef08a');
          if (Math.random() < 0.4) ddSpawn(tx, ty - 30, 2, ['#fef08a', '#fff'], 90, 90, 9, 60);
        }
      });
      // cheering rest of field at edges
      ranked.slice(3, 6).forEach(function (r, i) {
        var ex = i === 0 ? 92 : i === 1 ? 946 : 516, ey = i === 2 ? 972 : 926;
        if (i === 2) return;
        ddAnimal(ex, ey, 0.72, r.name, t, { cheer: true });
      });
    } else {
      // race lanes
      var shown = ranked.slice(0, Math.min(SETTINGS.visibleRacerCap, 8));
      var top = 468, laneH = shown.length ? Math.min(104, 452 / shown.length) : 104;
      // start + finish posts
      ddX.fillStyle = '#78350f'; ddRR(66, top - 34, 13, laneH * Math.max(shown.length, 1) + 30, 6); ddX.fill();
      ddX.fillStyle = '#22c55e'; ddX.beginPath(); ddX.moveTo(79, top - 34); ddX.lineTo(128, top - 20); ddX.lineTo(79, top - 6); ddX.closePath(); ddX.fill();
      var finX = 928;
      ddX.fillStyle = '#451a03'; ddRR(finX, top - 44, 14, laneH * Math.max(shown.length, 1) + 44, 6); ddX.fill();
      for (var fy = 0; fy < 4; fy++) for (var fx2 = 0; fx2 < 5; fx2++) {
        ddX.fillStyle = (fx2 + fy) % 2 ? '#111827' : '#fff';
        ddX.fillRect(finX + 14 + fx2 * 15, top - 44 + fy * 15 + Math.sin(t * 7 + fx2) * 2.4, 15, 15);
      }
      // PASS-19: pennant bunting strung over the track
      ddX.strokeStyle = 'rgba(69,26,3,.65)'; ddX.lineWidth = 3.4; ddX.beginPath();
      ddX.moveTo(79, top - 34); ddX.quadraticCurveTo(516, top + 26, finX, top - 44); ddX.stroke();
      for (var bn = 0; bn < 15; bn++) { var bu = (bn + 0.5) / 15;
        var bxp = (1 - bu) * (1 - bu) * 79 + 2 * (1 - bu) * bu * 516 + bu * bu * finX;
        var byp = (1 - bu) * (1 - bu) * (top - 34) + 2 * (1 - bu) * bu * (top + 26) + bu * bu * (top - 44);
        var bsw = Math.sin(t * 3.4 + bn * 1.4) * 4;
        ddX.beginPath(); ddX.moveTo(bxp - 16, byp); ddX.lineTo(bxp + 16, byp); ddX.lineTo(bxp + bsw, byp + 38); ddX.closePath();
        ddX.fillStyle = ['#dc2626', '#f59e0b', '#0891b2', '#65a30d', '#db2777'][bn % 5]; ddX.fill(); }
      if (!shown.length) {
        ddAnimal(400, 836, 1.5, 'Sahara', t, {});
        ddAnimal(680, 854, 1.3, 'Mirage', t, { cheer: true });
        ddX.fillStyle = 'rgba(69,26,3,.82)'; ddRR(216, 500, 600, 64, 32); ddX.fill();
        ddX.fillStyle = '#fffbeb'; ddX.font = '900 31px system-ui, sans-serif'; ddX.textAlign = 'center'; ddX.textBaseline = 'middle';
        ddX.fillText('Comment ME — your ' + state.mode + ' lines up here!', 516, 533);
      }
      shown.forEach(function (r, i) {
        var ly = top + i * laneH, ground = ly + laneH - 8;
        ddX.fillStyle = i % 2 ? 'rgba(232,179,106,.55)' : 'rgba(245,197,120,.55)';
        ddRR(28, ly + 3, 976, laneH - 7, 16); ddX.fill();
        ddX.strokeStyle = i === 0 && state.phase === 'racing' ? '#fef08a' : 'rgba(255,251,235,.4)';
        ddX.lineWidth = i === 0 && state.phase === 'racing' ? 4 : 2;
        ddRR(28, ly + 3, 976, laneH - 7, 16); ddX.stroke();
        ddX.strokeStyle = 'rgba(255,251,235,.55)'; ddX.lineWidth = 3; ddX.setLineDash([16, 14]);
        ddX.beginPath(); ddX.moveTo(40, ground + 2); ddX.lineTo(992, ground + 2); ddX.stroke(); ddX.setLineDash([]);
        ddX.fillStyle = '#7c2d12'; ddX.font = '900 25px system-ui, sans-serif'; ddX.textAlign = 'left'; ddX.textBaseline = 'middle';
        ddX.fillText('#' + (i + 1), 44, ly + 27);
        /* PASS-6: distance flags + tufts fill the empty track ahead */
        [0.25, 0.5, 0.75].forEach(function (fp, fi) {
          var fx3 = 150 + fp * 742;
          ddX.strokeStyle = 'rgba(124,45,18,.65)'; ddX.lineWidth = 3;
          ddX.beginPath(); ddX.moveTo(fx3, ly + 8); ddX.lineTo(fx3, ly + 34); ddX.stroke();
          ddX.fillStyle = ['#dc2626', '#f59e0b', '#0891b2'][fi];
          ddX.beginPath(); ddX.moveTo(fx3, ly + 8); ddX.lineTo(fx3 + 22, ly + 15); ddX.lineTo(fx3, ly + 22); ddX.closePath(); ddX.fill();
          ddX.fillStyle = 'rgba(124,45,18,.75)'; ddX.font = '900 17px system-ui, sans-serif'; ddX.textAlign = 'center';
          ddX.fillText(Math.round(fp * SETTINGS.trackLengthM) + 'm', fx3 + 12, ly + 46);
        });
        for (var tu = 0; tu < 5; tu++) {
          var tx2 = 300 + tu * 160 + (i % 2) * 60;
          ddX.strokeStyle = 'rgba(101,163,13,.7)'; ddX.lineWidth = 3; ddX.lineCap = 'round';
          ddX.beginPath(); ddX.moveTo(tx2, ground - 2); ddX.lineTo(tx2 - 6, ground - 16);
          ddX.moveTo(tx2 + 5, ground - 2); ddX.lineTo(tx2 + 9, ground - 18); ddX.stroke();
        }
        p19LaneTexture(ly, laneH, ground, i); // PASS-19
      });
      shown.forEach(function (r, i) {
        var ly = top + i * laneH, ground = ly + laneH - 8;
        var pct = Math.max(0, Math.min(1, r.distance / SETTINGS.trackLengthM));
        var rx2 = 150 + pct * 742;
        var sc2 = Math.min(1.08, laneH / 94);
        var surge = r.activeSurge;
        if (surge) { // dust / storm trail + speed lines
          var storm = surge.kind === 'large';
          if (Math.random() < 0.38) ddSpawn(rx2 - 66 * sc2, ground - 8, storm ? 3 : 1,
            storm ? ['#fef08a', '#fbbf24', '#fff'] : ['#e7c08a', '#d9a45b', '#fff7e0'], 60, 56, storm ? 11 : 12, -26);
          ddX.strokeStyle = storm ? 'rgba(254,240,138,.9)' : 'rgba(255,255,255,.75)'; ddX.lineWidth = 4; ddX.lineCap = 'round';
          for (var sl = 0; sl < 3; sl++) {
            var sly = ground - 34 - sl * 22, sll = (storm ? 92 : 58) + Math.sin(t * 22 + sl * 2) * 14;
            ddX.beginPath(); ddX.moveTo(rx2 - 74 * sc2, sly); ddX.lineTo(rx2 - 74 * sc2 - sll, sly); ddX.stroke();
          }
          if (storm) { // golden swirl
            ddX.strokeStyle = 'rgba(251,191,36,.85)'; ddX.lineWidth = 6;
            for (var swI = 0; swI < 3; swI++) {
              ddX.beginPath(); ddX.arc(rx2 - 96 * sc2, ground - 44, 17 + swI * 13, t * 9 + swI, t * 9 + swI + 3.6); ddX.stroke();
            }
          }
        } else if (state.phase === 'racing' && Math.random() < 0.14) {
          ddSpawn(rx2 - 58 * sc2, ground - 4, 1, ['#e7c08a'], 34, 30, 10, -14);
        }
        var pos2 = ddAnimal(rx2, ground, sc2, r.name, t, { running: state.phase === 'racing', fast: !!surge, crown: i === 0 && state.phase === 'racing' });
      });
      shown.forEach(function (r, i) {
        ddNameTag(238, top + i * laneH + laneH - 26, r.name, Math.round(r.distance) + 'm', i === 0);
      });
    }
    // whole-field progress strip
    var stripY = 956;
    ddX.fillStyle = 'rgba(69,26,3,.78)'; ddRR(28, stripY - 22, 976, 44, 22); ddX.fill();
    ddX.strokeStyle = 'rgba(255,251,235,.6)'; ddX.lineWidth = 2; ddRR(28, stripY - 22, 976, 44, 22); ddX.stroke();
    ddX.fillStyle = '#fde68a'; ddX.font = '900 19px system-ui, sans-serif'; ddX.textAlign = 'left'; ddX.textBaseline = 'middle';
    ddX.fillText('FIELD', 44, stripY + 1);
    ranked.slice(0, 10).forEach(function (r, ri) { /*pass14: cap strip discs 10 +N, leader full*/
      var dx = 132 + Math.max(0, Math.min(1, r.distance / SETTINGS.trackLengthM)) * 800;
      var rr14 = ri === 0 ? 16 : 11;
      ddX.globalAlpha = ri === 0 ? 1 : 0.75;
      TikLive.drawAvatar(ddX, { name: r.name }, dx, stripY, rr14);
      ddX.strokeStyle = '#fff'; ddX.lineWidth = 2.5; ddX.beginPath(); ddX.arc(dx, stripY, rr14, 0, 7); ddX.stroke();
      ddX.globalAlpha = 1; ddX.textAlign = 'center';
    });
    if (ranked.length > 10) { ddX.fillStyle = '#fde68a'; ddX.font = '900 19px system-ui, sans-serif'; ddX.textAlign = 'right'; ddX.fillText('+' + (ranked.length - 10), 946, stripY + 1); }
    ddX.font = '26px system-ui, sans-serif'; ddX.textAlign = 'center'; ddX.fillText('🏁', 972, stripY + 1);
    p19Front(t); // PASS-19
    ddDrawParts();
  }
  function ddLoop() { ddDraw((Date.now() - ddT0) / 1000); requestAnimationFrame(ddLoop); }
  requestAnimationFrame(ddLoop);

  // ------------------------------------------------------------ boot
  restore();
  renderAll();
  feed.push({ viewer: null, text: animal() + ' Welcome to the Dune Derby! Comment ME for your own ' +
    state.mode + ' — gifts surge it home!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'me' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'me' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'me' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'me' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Host', photoUrl: '' }, text: 'horse' }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 30 }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Zoe', photoUrl: '' }, count: 30 }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 10 }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 199 }, delayMs: 400 },
    { event: { type: 'share', viewer: { name: 'Noah', photoUrl: '' } }, delayMs: 400 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Ava', photoUrl: '' }, coins: 999 }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'me' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'go go go!' }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 20 }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 199 }, delayMs: 400 }
  ];


  // ===== PASS-2 JUICE LAYER (presentation only; mechanics untouched) =====
  (function pass2() {
    var CFG = {"scene": "dd-scene", "glyphs": ["💨", "✨", "🌵", "⭐", "🏜️"], "idle": ["👀", "😤", "💨", "🐎"], "comboName": "🌪️ SURGE COMBO", "rankLabel": "👑 NEW LEADER!", "gift": {"small": "💨 BOOST", "medium": "💨💨 BIG BOOST", "large": "🌪️ DESERT STORM!"}, "endPhases": ["podium"], "attractPhases": ["lobby"], "teach": ["💬 Comment ME for your own racer!", "🎁 Gifts surge your racer across the dunes", "❤️ Likes nudge speed · 🔁 Share = free boost"], "baseFreq": 494, "decimals": 0};
    var scene = document.getElementById(CFG.scene);
    if (!scene) return;
    if (getComputedStyle(scene).position === 'static') scene.style.position = 'relative';
    function mk(cls, parent, text) { var d = document.createElement('div'); d.className = cls; if (text) d.textContent = text; (parent || scene).appendChild(d); return d; }
    ['p2-amb-far', 'p2-amb-near'].forEach(function (cls, layer) {
      var amb = mk('p2-amb ' + cls);
      for (var i = 0; i < 9; i++) {
        var s = document.createElement('span');
        s.textContent = CFG.glyphs[i % CFG.glyphs.length];
        s.style.left = ((i * 73 + layer * 31) % 100) + '%';
        s.style.top = ((i * 37 + layer * 53) % 92) + '%';
        s.style.fontSize = (layer ? 30 + (i % 3) * 12 : 20 + (i % 3) * 8) + 'px';
        s.style.animationDelay = (-i * 1.7) + 's';
        amb.appendChild(s);
      }
    });
    var root = mk('p2-root');
    var hero = mk('p2-hero', root);
    var heroMain = mk('p2-hero-main', hero), heroNum = mk('p2-hero-num', hero), heroSub = mk('p2-hero-sub', hero);
    var comboEl = mk('p2-combo', root), attractEl = mk('p2-attract', root);
    var muteBtn = document.createElement('button'); muteBtn.className = 'p2-mute'; muteBtn.type = 'button';
    function muteLabel() { muteBtn.textContent = TikLive.audio.isMuted() ? '🔇' : '🔊'; muteBtn.title = TikLive.audio.isMuted() ? 'Unmute SFX' : 'Mute SFX'; }
    muteBtn.addEventListener('click', function () { TikLive.audio.setMuted(!TikLive.audio.isMuted()); muteLabel(); if (!TikLive.audio.isMuted()) TikLive.audio.pop(); });
    muteLabel(); root.appendChild(muteBtn);
    var lastEventAt = Date.now(), combo = 0, comboTimer = 0, bestCombo = 0;
    var shownNum = null, targetNum = 0, lastKey = null, lastRankFx = 0, lastPhase = state.phase, teachIdx = 0, lastTeachAt = 0, lastLikeFx = 0;
    function sfx(tier) {
      var f = CFG.baseFreq, steps = tier === 'large' ? [1, 1.25, 1.5, 2, 2.5] : tier === 'medium' ? [1, 1.5, 2] : [1.5];
      steps.forEach(function (m, i) { setTimeout(function () { TikLive.audio.beep(Math.round(f * m), tier === 'large' ? 240 : 150); }, i * 85); });
      if (tier === 'large') setTimeout(function () { TikLive.audio.thud(); }, 60);
    }
    function burst(n, xPct, yPct, power) {
      for (var i = 0; i < n && root.childElementCount < 55; i++) {
        var p = mk('p2-part', root, CFG.glyphs[Math.floor(Math.random() * CFG.glyphs.length)]);
        var ang = Math.random() * Math.PI * 2, dist = (60 + Math.random() * 190) * power;
        var dx = Math.cos(ang) * dist, up = -Math.abs(Math.sin(ang)) * dist - 70 * power, fall = 260 + Math.random() * 320;
        p.style.left = xPct + '%'; p.style.top = yPct + '%';
        p.style.fontSize = (22 + Math.random() * 30 * power) + 'px';
        var anim = p.animate([
          { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 1 },
          { transform: 'translate(calc(-50% + ' + dx * .7 + 'px), calc(-50% + ' + up + 'px)) scale(1.15) rotate(' + (Math.random() * 220 - 110) + 'deg)', opacity: 1, offset: .38 },
          { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + (up + fall) + 'px)) scale(.8) rotate(' + (Math.random() * 420 - 210) + 'deg)', opacity: 0 }
        ], { duration: 950 + Math.random() * 750, easing: 'cubic-bezier(.17,.67,.35,1)' });
        anim.onfinish = (function (el) { return function () { el.remove(); }; })(p);
      }
    }
    function floatText(text, xPct, yPct, big) {
      /* PASS-8: lane stack — centered, 7% lanes, cap 4, identical refresh */
      var live = root.querySelectorAll('.p2-float');
      for (var i = 0; i < live.length; i++) if (live[i].textContent === text) return;
      if (live.length >= 4) live[0].remove();
      var used = {}, lane = 0;
      root.querySelectorAll('.p2-float').forEach(function (el) { used[el.dataset.lane] = 1; });
      while (used[lane]) lane++;
      var el = mk('p2-float' + (big ? ' p2-float-big' : ''), root, text);
      el.dataset.lane = lane;
      el.style.left = '50%'; el.style.top = (42 - lane * 7) + '%';
      var anim = el.animate([
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
        { transform: 'translate(-50%,-90%) scale(1.12)', opacity: 1, offset: .22 },
        { transform: 'translate(-50%,-190%) scale(1)', opacity: 1, offset: .7 },
        { transform: 'translate(-50%,-260%) scale(.96)', opacity: 0 }
      ], { duration: big ? 2100 : 1600, easing: 'ease-out' });
      anim.onfinish = function () { el.remove(); };
    }
    function shake(power) {
      scene.animate([
        { transform: 'translate(0,0)' }, { transform: 'translate(' + -9 * power + 'px,' + 5 * power + 'px)' },
        { transform: 'translate(' + 8 * power + 'px,' + -6 * power + 'px)' }, { transform: 'translate(' + -5 * power + 'px,' + -3 * power + 'px)' },
        { transform: 'translate(0,0)' }
      ], { duration: 420, easing: 'ease-out' });
    }
    function squash(el, amt) {
      if (!el) return;
      var pre = el === hero ? 'translateX(-50%) ' : '';
      el.animate([
        { transform: pre + 'scale(1,1)' },
        { transform: pre + 'scale(' + (1 + amt) + ',' + (1 - amt) + ')' },
        { transform: pre + 'scale(' + (1 - amt * .6) + ',' + (1 + amt * .8) + ')' },
        { transform: pre + 'scale(1,1)' }
      ], { duration: 460, easing: 'ease-out' });
    }
    function bumpCombo() {
      combo++; bestCombo = Math.max(bestCombo, combo);
      clearTimeout(comboTimer);
      comboTimer = setTimeout(function () { combo = 0; comboEl.classList.remove('p2-show'); }, 4500);
      if (combo >= 3) {
        comboEl.textContent = CFG.comboName + ' ×' + combo;
        comboEl.classList.add('p2-show'); squash(comboEl, .16);
        if (combo === 5 || combo === 10 || combo === 20) { floatText(CFG.comboName + ' ×' + combo + '!', 50, 38, true); burst(16, 50, 40, 1.1); sfx('medium'); }
      }
    }
    TikLive.on('*', function (ev) {
      lastEventAt = Date.now();
      var x = 22 + Math.random() * 56;
      if (ev.type === 'gift') {
        var tier = ev.tier || TikLive.tier(ev.coins);
        bumpCombo(); sfx(tier); squash(hero, tier === 'large' ? .14 : .08);
        var label = CFG.gift[tier] + ' ' + ev.viewer.name;
        setTimeout(function () {
          floatText(label, x, 46, tier !== 'small');
          burst(tier === 'large' ? 34 : tier === 'medium' ? 20 : 10, x, 48, tier === 'large' ? 1.5 : tier === 'medium' ? 1.1 : .75);
          if (tier === 'large') shake(1.4); else if (tier === 'medium') shake(.6);
        }, tier === 'small' ? 60 : 190);
      } else if (ev.type === 'like') {
        bumpCombo();
        if (Date.now() - lastLikeFx > 1100) { lastLikeFx = Date.now(); floatText('❤️ +' + (ev.count || 1), x, 62, false); burst(5, x, 64, .55); TikLive.audio.beep(CFG.baseFreq * 2, 70); }
      } else if (ev.type === 'comment') {
        bumpCombo(); floatText(CFG.idle[Math.floor(Math.random() * CFG.idle.length)], x, 58, false);
      } else if (ev.type === 'follow' || ev.type === 'share' || ev.type === 'join') {
        bumpCombo(); floatText((ev.type === 'share' ? '🔁 ' : ev.type === 'follow' ? '➕ ' : '👋 ') + ev.viewer.name, x, 54, false);
        burst(8, x, 56, .7); sfx('small');
      }
    });
    function heroInfo() { var s=sortedRacers(),lead=s[0],second=s[1];
    if(!lead)return{main:'🏜️ SADDLE UP',num:0,unit:'m',sub:'comment ME to enter the derby',key:'none'};
    var left=Math.max(0,SETTINGS.trackLengthM-lead.distance);
    if(state.phase==='podium')return{main:'🏆 '+lead.name+' WINS',num:Math.round(lead.distance),unit:'m',sub:second?'beat '+second.name+' by '+Math.round(lead.distance-second.distance)+'m · comment ME next race':'solo run',key:lead.name};
    var sub=second?Math.round(lead.distance-second.distance)+'m ahead of '+second.name:'out in front alone';
    if(second&&lead.distance-second.distance<=5)sub='📸 NECK AND NECK with '+second.name+'!';
    if(left<=20)sub='🏁 '+Math.round(left)+'m from the finish!';
    return{main:'👑 '+lead.name,num:Math.round(lead.distance),unit:'m',sub:sub,key:lead.name,hot:left<=20||(second&&lead.distance-second.distance<=5)}; }
    setInterval(function () {
      var info; try { info = heroInfo(); } catch (e) { info = null; }
      if (info) {
        heroMain.textContent = info.main;
        heroSub.textContent = info.sub || '';
        hero.classList.toggle('p2-hot', !!info.hot);
        targetNum = Number(info.num) || 0;
        if (shownNum === null || info.key === 'none') shownNum = targetNum;
        shownNum += (targetNum - shownNum) * .55;
        if (Math.abs(targetNum - shownNum) < .05) shownNum = targetNum;
        heroNum.textContent = shownNum.toFixed(CFG.decimals) + (info.unit || '');
        if (info.key && lastKey && info.key !== lastKey && Date.now() - lastRankFx > 4000 && CFG.endPhases.indexOf(state.phase) === -1) { lastRankFx = Date.now();
          floatText(CFG.rankLabel + ' ' + info.main, 50, 30, true); burst(18, 50, 34, 1.15); sfx('medium'); squash(hero, .12);
        }
        if (info.key) lastKey = info.key;
      }
      if (state.phase !== lastPhase) {
        if (CFG.endPhases.indexOf(state.phase) !== -1) {
          burst(42, 50, 30, 1.6); setTimeout(function () { burst(30, 26, 42, 1.25); burst(30, 74, 42, 1.25); }, 320);
          if (bestCombo >= 5) floatText('Best ' + CFG.comboName + ' ×' + bestCombo, 50, 66, true);
          squash(hero, .15);
        }
        lastPhase = state.phase;
      }
      var idleMs = Date.now() - lastEventAt;
      var attract = idleMs > 9000 || CFG.attractPhases.indexOf(state.phase) !== -1;
      if (attract) {
        if (Date.now() - lastTeachAt > 3400) { lastTeachAt = Date.now(); attractEl.textContent = CFG.teach[teachIdx++ % CFG.teach.length]; }
        attractEl.classList.add('p2-show');
      } else attractEl.classList.remove('p2-show');
      if (idleMs > 7000 && Math.random() < .16) floatText(CFG.idle[Math.floor(Math.random() * CFG.idle.length)], 15 + Math.random() * 70, 66, false);
    }, 150);
  })();

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      var lead = leader();
      return {
        game: SETTINGS.gameId, phase: state.phase, mode: state.mode,
        raceNumber: state.raceNumber, racesCompleted: state.racesCompleted,
        racers: state.racerOrder.length,
        bots: state.racerOrder.filter(function (n) { return state.racers[n].bot; }).length,
        leader: lead ? lead.name : null,
        leaderDistanceM: lead ? Math.round(lead.distance) : 0,
        trackLengthM: SETTINGS.trackLengthM,
        winner: state.winner, finishReason: state.finishReason,
        podium: state.podium,
        nextRaceQueue: state.nextRaceQueue.map(function (q) { return q.name; }),
        tailwindActive: Date.now() < state.tailwindUntil,
        topRacers: sortedRacers().slice(0, 5).map(function (r) {
          return { name: r.name, distanceM: Math.round(r.distance),
            giftValue: r.giftValue, boosts: r.boosts, bot: r.bot };
        }),
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        dust: D.dust, dustClaims: D.dustClaims, overflows: D.overflows,
        oasisVotes: D.oasisVotes, mirageVotes: D.mirageVotes, style: D.style,
        styleRemainingMs: D.style ? Math.max(0, D.styleUntil - Date.now()) : 0,
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        shade: D.shade ? D.shade.count : null,
        shadeWins: D.shadeWins, hazardWins: D.hazardWins,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        leaderPenalties: D.leaderPenalties,
        topStormCaller: (function () { var t = topOf(D.stormCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        caravan: D.caravan ? D.caravan.count : null, caravanTarget: D.caravanTarget,
        caravanWins: D.caravanWins, caravanUsed: D.caravanUsed,
        goldenPending: D.goldenPending, saddleClaims: D.saddleClaims,
        giftsSeen: D.giftsSeen, shield: D.shield,
        shieldedPenalties: D.shieldedPenalties,
        crew: (function () { var o = {}; for (var n in D.crew)
          o[n] = { xp: D.crew[n].xp, rank: D.crew[n].rank }; return o; })(),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })()
      };
    },
    reset: function () {
      state = freshState();
      resetDepthAll();
      bootAt = Date.now();
      $('dd-podium').classList.add('hidden');
      store.clear();
      setMoment('🌵 The dunes are quiet — comment ME and saddle up!');
      renderAll();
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
  // distant mesa silhouettes + sun glow
  E(880,1500,190,90,'rgba(255,214,140,.35)');
  poly([[300,1640],[380,1520],[560,1520],[640,1640]],'#9a3412'); poly([[620,1640],[720,1560],[900,1560],[980,1640]],'#7c2d12');
  L(400,1560,540,1560,7,'rgba(254,215,170,.5)'); L(740,1600,880,1600,7,'rgba(254,215,170,.4)');
  ground(1640,'#d97706','#92400e','rgba(255,237,213,.35)');
  // dune ridge foreground
  poly([[0,1885],[0,1760],[360,1715],[760,1765],[1080,1725],[1080,1885]],'rgba(180,83,9,.55)');
  for(var i=0;i<26;i++){var hx=320+((i*173)%720),hy=1700+((i*97)%150);E(hx,hy,13,5,'rgba(120,53,15,.45)');}
  cactus(1015,1660,1.1); cactus(345,1685,.75);
  rock(430,1790,46); rock(960,1815,60); rock(700,1845,38);
  sign(810,1662,300,62,'🏜️ DUNE DERBY →','#7c2d12','#fef3c7');
  pennants(320,1445,1060,1470,t,['#dc2626','#f59e0b','#0891b2','#fef3c7']);
  tent(905,1645,1);
  camel(560+Math.sin(t*.5)*36,1805,1.05,t); person(735,1808,.92,'#f2c49b','#0891b2','#7c2d12','#3f2d1e',t,'cap');
  person(855,1822,.8,'#c68642','#dc2626','#1e3a5f','#111',t+2,'hat');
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
