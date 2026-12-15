/* Ramwong Fair — retro Thai temple-fair dance floor. Every commenter dances,
   the chat requests the songs, and the party-energy meter drives celebrations. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '049-ramwong-fair',
    dancerCap: 30,            // on-screen dancers; rest shown in the scrolling dancer list
    stageSpots: 12,           // of the on-screen dancers, this many stand on the stage
    likesPerEnergy: 25,       // likes per +1% party energy
    shareEnergy: 5,           // energy per share (%)
    largeGiftEnergy: 25,      // energy per large gift (%)
    energyDecayPerSec: 0.5,   // energy decay per second while the room is active
    emptyDecayPerSec: 0.15,   // slower decay when no real dancers are on the floor
    emptyEnergyFloor: 20,     // energy never decays below this while the room is empty
    energyStart: 20,          // energy at stream start
    celebrationThreshold: 100,// energy that triggers a celebration
    celebrationEnergyAfter: 60, // energy once a celebration ends
    celebrationMs: 8000,      // celebration length (real stream: 15000)
    songLengthMs: 9000,       // TEST-FRIENDLY song length so the harness sees a song
                              // end + the next-song pick; real stream: 150000 (2.5 min)
    grandFinaleEvery: 5,      // every Nth song is a grand finale with all dancers on stage
    grandFinaleMs: 12000,     // grand finale length (real stream: same as a song)
    mediumGiftMode: 'lights', // medium gift job: 'lights' (stage lights change) or
                              // 'costume' (dancer costume change) — see README judgment calls
    playlist: [
      'Ramwong Lamduan', 'Sabaidee Night', 'Temple Fair Waltz',
      'Mango Sticky Rice', 'Lantern Parade', 'Chao Phraya Groove',
      'Lotus Bloom', 'Songkran Splash'
    ],
    aiDancers: ['Nok 🤖', 'Dao 🤖', 'Pim 🤖', 'Chai 🤖'], // house dancers keep the
                              // floor moving when the room is empty
    lightColors: ['#f472b6', '#fbbf24', '#2dd4bf', '#a78bfa', '#fb7185', '#38bdf8'],
    leaderboardRows: 5
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state = {
    energy: SETTINGS.energyStart,
    songIndex: 0,             // index into the playlist for rotation fallback
    currentSong: SETTINGS.playlist[0],
    songEndsAt: Date.now() + armRoundMs(),
    songsPlayed: 0,
    songNumber: 1,
    requests: {},             // title -> {count, firstAt, requesters:{name:true}}
    requestsOrder: [],        // titles in first-request order (tie-break)
    dancers: {},              // name -> {viewer, joinedAt, onStage, garland, costume, spotlightUntil, ai}
    dancerOrder: [],
    celebrating: false,
    celebrationEndsAt: 0,
    celebrations: 0,
    grandFinale: false,
    grandFinaleEndsAt: 0,
    grandFinales: 0,
    lightIdx: 0,
    costumeSet: 0,
    totalLikes: 0,
    likeRemainder: 0,
    totalGifts: 0,
    totalComments: 0,
    totalShares: 0,
    totalFollows: 0,
    giftTotals: {},           // name -> coins gifted
    spotlightName: null
  };
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var queueFx = TikLive.createQueue({ minGapMs: 250 });
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    state.likeRemainder += batch;
    var gain = Math.floor(state.likeRemainder / SETTINGS.likesPerEnergy);
    if (gain > 0) {
      state.likeRemainder -= gain * SETTINGS.likesPerEnergy;
      addEnergy(gain, 'likes');
    }
  });
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);

  var energyNumEl = document.getElementById('rf-energy-num');
  var energyFillEl = document.getElementById('rf-energy-fill');
  var dancersEl = document.getElementById('rf-dancers');
  var songsEl = document.getElementById('rf-songs');
  var giftsEl = document.getElementById('rf-gifts');
  var songNowEl = document.getElementById('rf-song-now');
  var songNextEl = document.getElementById('rf-song-next');
  var stageEl = document.getElementById('rf-stage-dancers');
  var floorEl = document.getElementById('rf-floor-dancers');
  var requestsEl = document.getElementById('rf-requests');
  var listEl = document.getElementById('rf-dancer-list');
  var giftersEl = document.getElementById('rf-gifters');
  var fxEl = document.getElementById('rf-fx');
  var stageWrapEl = document.getElementById('rf-stage-wrap');
  var celebrationEl = document.getElementById('rf-celebration');
  document.getElementById('rf-feed').appendChild(feed.root);
  document.getElementById('rf-gifters').appendChild(board.root);

  /* ---- DEPTH PASS (bespoke ramwong): KLONG DRUM charge built by comments/
     likes/gifts — DRUM at 60-99 fires +15% energy + spotlight, 100 unspent
     is a TEMPO BLOWOUT (-20%); LANTERN vs GARLAND vote, first to 3,
     switchable, 45s (lantern: energy gains x1.5; garland: decay + energy
     losses halved); periodic MONSOON RAIN (also chat-summoned RAIN) vs
     UMBRELLA x3 distinct in 10s (+8%) or -20%; ENCORE x3 comeback (+25%)
     after energy crashes 20+ below a 60+ peak, once per crash (re-arms at 70+ recovery); a GOLDEN
     GARLAND to claim (GOLD, +15%, garland + spotlight + shield vs the next
     energy loss) every 5 gifts; Fair Crew XP ranks persisted in
     localStorage. Depth words exact-match; trigger words are no-ops while
     a celebration runs (charge still builds, capped at 99). ---- */
  var CREW_KEY = TikLive.roomKey('049-ramwong-fair-fair-crew');
  var D = { drum: 0, drums: 0, blowouts: 0, blowoutUntil: 0,
    lanternVotes: 0, garlandVotes: 0, mode: null, modeUntil: 0, voters: {},
    rains: 0, lastRainAt: 0, hazardUntil: 0, umbrella: null, umbrellaWins: 0, rainWins: 0,
    nextRainAt: Date.now() + 50000, rainCallers: {},
    encore: null, encoreSaves: 0, encoreUsed: false, peakEnergy: SETTINGS.energyStart,
    goldPending: 0, goldClaimed: 0, shield: false, shieldedLosses: 0,
    garlandSaves: 0, lanternBoosts: 0,
    crew: {}, rankUps: 0, chargeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Fair Guest', 'Floor Dancer', 'Lantern Bearer', 'Stage Star', 'Ramwong Legend'];
  var RANK_SHORT = ['Guest', 'Dancer', 'Lantern', 'Star', 'Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' is now a ' + RANK_NAMES[b.rank] + ' of the Fair Crew!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null,
        rankShort: withRank ? RANK_SHORT[map[n].rank] : null }; }
    return best;
  }
  function checkComeback() {
    if (D.encore || D.encoreUsed || state.celebrating) return;
    if (D.peakEnergy < 60 || state.energy > D.peakEnergy - 20 || state.energy > 55) return;
    D.encore = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '🎤 Energy crashed to ' + Math.round(state.energy) + '% from a ' +
      Math.round(D.peakEnergy) + '% peak — chat: ENCORE x3 to bring the floor back (+25%)!' });
  }
  function loseEnergy(n, source) {
    if (n <= 0) return 0;
    var loss = n;
    if (D.mode === 'garland') { loss = Math.ceil(loss / 2); D.garlandSaves++; }
    if (D.shield) {
      D.shield = false; D.shieldedLosses++;
      feed.push({ viewer: null, text: '🌼 The GOLDEN GARLAND shield absorbs the ' + source + ' — no energy lost!' });
      return 0;
    }
    var floor = realDancerCount() === 0 ? SETTINGS.emptyEnergyFloor : 0;
    var before = state.energy;
    state.energy = Math.max(floor, state.energy - loss);
    renderHud(); checkComeback();
    return before - state.energy;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (state.celebrating) { D.drum = Math.min(99, D.drum + n); return; }
    if (D.drum + n >= 100) {
      D.drum = 0; D.blowouts++; D.blowoutUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '💥 TEMPO BLOWOUT! The klong drum hit 100 unspent — the beat bursts and energy drops 20%!' });
      TikLive.audio.thud();
      loseEnergy(20, 'tempo blowout');
    } else D.drum += n;
  }
  function startRain(caller) {
    var now = Date.now();
    D.lastRainAt = now; D.hazardUntil = now + 10000; D.rains++;
    D.nextRainAt = now + 60000;
    D.umbrella = { by: {}, count: 0 };
    if (caller) D.rainCallers[caller] = (D.rainCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🌧️ MONSOON RAIN' + (caller ? ' (summoned by ' + caller + ')' : '') +
      ' over the fair! Chat: UMBRELLA x3 in 10s or energy drops 20%!' });
    TikLive.audio.thud();
  }
  function resetDepthAll() {
    D.drum = 0; D.drums = 0; D.blowouts = 0; D.blowoutUntil = 0;
    D.lanternVotes = 0; D.garlandVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.rains = 0; D.lastRainAt = 0; D.hazardUntil = 0; D.umbrella = null;
    D.umbrellaWins = 0; D.rainWins = 0; D.nextRainAt = Date.now() + 50000; D.rainCallers = {};
    D.encore = null; D.encoreSaves = 0; D.encoreUsed = false; D.peakEnergy = SETTINGS.energyStart;
    D.goldPending = 0; D.goldClaimed = 0; D.shield = false; D.shieldedLosses = 0;
    D.garlandSaves = 0; D.lanternBoosts = 0; D.chargeAt = {};
    D.crew = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { drum: document.getElementById('d-drum'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.blowoutUntil) set(dEls.drum, '💥 BLOWOUT!', 'd-bad');
    else set(dEls.drum, D.drum >= 60 ? '🥁 DRUM ' + D.drum + '!' : '🥁 drum ' + D.drum + '/60',
      D.drum >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🏮LANTERN ' + D.lanternVotes + '·🌸GARLAND ' + D.garlandVotes +
      (D.mode === 'lantern' ? ' 🏮' : D.mode === 'garland' ? ' 🌸' : ''), D.mode ? 'd-ready' : '');
    if (D.encore) set(dEls.context, '🎤 ENCORE ' + D.encore.count + '/3!', 'd-ready');
    else if (D.umbrella) set(dEls.context, '🌧️ UMBRELLA ' + D.umbrella.count + '/3', 'd-bad');
    else if (D.goldPending > 0) set(dEls.context, '🌼 GOLD ×' + D.goldPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🌼 shield ready', 'd-ready');
    else set(dEls.context, '🌼 gold ' + (state.totalGifts % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 Fair Crew XP', '');
  }

  // ------------------------------------------------------------ helpers
  function realDancerCount() {
    return state.dancerOrder.filter(function (n) { return state.dancers[n] && !state.dancers[n].ai; }).length;
  }
  function dancerCount() { return state.dancerOrder.length; }
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function onScreenDancers() {
    // First dancerCap dancers in join order are on screen; the rest list-only.
    return state.dancerOrder.slice(0, SETTINGS.dancerCap).map(function (n) { return state.dancers[n]; }).filter(Boolean);
  }
  function addDancer(ev, opts) {
    opts = opts || {};
    var name = ev.viewer.name;
    var d = state.dancers[name];
    if (d) {
      // Rejoin: a dancer stuck in the list moves onto the stage if a spot opened.
      if (!d.onStage && stageCount() < SETTINGS.stageSpots) { d.onStage = true; }
      if (opts.garland) d.garland = true;
      renderDancers();
      return d;
    }
    d = {
      viewer: viewerObj(ev), joinedAt: Date.now(),
      onStage: stageCount() < SETTINGS.stageSpots,
      garland: !!opts.garland, costume: 0, spotlightUntil: 0,
      ai: !!opts.ai
    };
    state.dancers[name] = d;
    state.dancerOrder.push(name);
    renderDancers();
    return d;
  }
  function stageCount() {
    return state.dancerOrder.filter(function (n) { return state.dancers[n] && state.dancers[n].onStage; }).length;
  }
  function addEnergy(n, source) {
    if (n <= 0) return;
    if (D.mode === 'lantern') { var boosted = Math.ceil(n * 1.5);
      if (boosted > n) D.lanternBoosts++; n = boosted; } // depth: LANTERN gains x1.5
    state.energy = Math.min(100, state.energy + n);
    if (state.energy > D.peakEnergy) D.peakEnergy = state.energy;
    if (source !== 'encore' && state.energy >= 70) D.encoreUsed = false; // depth: ENCORE re-arms on recovery
    if (state.energy >= SETTINGS.celebrationThreshold && !state.celebrating) startCelebration(source);
    renderHud();
  }
  function startCelebration(source) {
    state.celebrating = true;
    state.celebrations++;
    state.celebrationEndsAt = Date.now() + SETTINGS.celebrationMs;
    celebrationEl.classList.remove('hidden');
    document.getElementById('rf-celebration-sub').textContent =
      'Energy hit 100% — fireworks, confetti and faster music! (' + (source || 'party') + ')';
    document.getElementById('rf-stage-wrap').classList.add('rf-fast');
    fireworks(10);
    confetti(16);
    TikLive.audio.fanfare();
    feed.push({ viewer: null, text: '🎆 CELEBRATION! Party energy hit 100% — fireworks and confetti!' });
  }
  function endCelebration() {
    state.celebrating = false;
    state.energy = SETTINGS.celebrationEnergyAfter;
    D.peakEnergy = state.energy; // depth: celebration settle is not a crash
    celebrationEl.classList.add('hidden');
    document.getElementById('rf-stage-wrap').classList.remove('rf-fast');
    renderHud();
  }
  function confetti(n) { rfSpawnConfetti(n); }
  function fireworks(n) {
    for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { rfSpawnFirework(); TikLive.audio.pop(); }, i * 160); })(i);
  }
  function spotlightRandomDancer() {
    var shown = onScreenDancers();
    if (!shown.length) return null;
    var d = shown[Math.floor(Math.random() * shown.length)];
    d.spotlightUntil = Date.now() + 6000;
    state.spotlightName = d.viewer.name;
    renderDancers();
    setTimeout(function () { if (state.spotlightName === d.viewer.name) { state.spotlightName = null; renderDancers(); } }, 6000);
    return d;
  }
  function pickNextSong() {
    // Most-requested song wins; ties go to the earlier-requested title.
    var best = null;
    state.requestsOrder.forEach(function (title) {
      var r = state.requests[title];
      if (!r) return;
      if (!best || r.count > best.count || (r.count === best.count && r.firstAt < best.firstAt)) {
        best = { title: r.title, count: r.count, firstAt: r.firstAt };
      }
    });
    if (best) {
      state.requests = {};
      state.requestsOrder = [];
      return { title: best.title, via: 'request (' + best.count + ' votes)' };
    }
    state.songIndex = (state.songIndex + 1) % SETTINGS.playlist.length;
    return { title: SETTINGS.playlist[state.songIndex], via: 'playlist' };
  }
  function nextSongPreview() {
    var best = null;
    state.requestsOrder.forEach(function (title) {
      var r = state.requests[title];
      if (!r) return;
      if (!best || r.count > best.count || (r.count === best.count && r.firstAt < best.firstAt)) best = r;
    });
    if (best) return best.title + ' ★';
    return SETTINGS.playlist[(state.songIndex + 1) % SETTINGS.playlist.length];
  }
  function endSong() {
    state.songsPlayed++;
    var picked = pickNextSong();
    var wasFinale = state.songsPlayed % SETTINGS.grandFinaleEvery === 0;
    state.currentSong = picked.title;
    state.songNumber = state.songsPlayed + 1;
    state.songEndsAt = Date.now() + armRoundMs();
    if (wasFinale) {
      state.grandFinale = true;
      state.grandFinales++;
      state.grandFinaleEndsAt = Date.now() + SETTINGS.grandFinaleMs * effRoundMs / SETTINGS.songLengthMs;
      state.dancerOrder.forEach(function (n) { if (state.dancers[n]) state.dancers[n].onStage = true; });
      feed.push({ viewer: null, text: '🌟 GRAND FINALE! Song #' + state.songsPlayed + ' — EVERY dancer on stage!' });
      fireworks(8);
      TikLive.audio.fanfare();
    } else {
      feed.push({ viewer: null, text: '🎵 Now playing: ' + picked.title + ' (' + picked.via + ')' });
      TikLive.audio.beep(660, 150);
    }
    renderHud(); renderDancers(); renderRequests(); save();
  }
  function requestSong(name, title) {
    title = (title || '').trim();
    if (!title) return false;
    var key = title.toLowerCase();
    // One request per viewer per song: a repeat vote for the same title is ignored.
    var existing = state.requests[key];
    if (existing && existing.requesters[name]) return false;
    if (!existing) {
      existing = { title: title, count: 0, firstAt: Date.now(), requesters: {} };
      state.requests[key] = existing;
      state.requestsOrder.push(key);
    }
    existing.count++;
    existing.requesters[name] = true;
    renderRequests(); renderHud();
    return true;
  }
  function parseSongRequest(text) {
    var t = (text || '').trim();
    if (!t) return null;
    var m = t.match(/^song\s+(.+)$/i);
    if (m) return m[1].trim();
    // A bare comment that names a playlist song is a request for it.
    var lower = t.toLowerCase();
    for (var i = 0; i < SETTINGS.playlist.length; i++) {
      if (SETTINGS.playlist[i].toLowerCase() === lower) return SETTINGS.playlist[i];
    }
    return null;
  }
  function save() {
    store.save({
      energy: Math.round(state.energy), currentSong: state.currentSong,
      songNumber: state.songNumber, songsPlayed: state.songsPlayed,
      dancers: dancerCount(), celebrations: state.celebrations,
      grandFinales: state.grandFinales,
      totalLikes: state.totalLikes, totalGifts: state.totalGifts
    });
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    energyNumEl.textContent = Math.round(state.energy) + '%';
    energyFillEl.style.width = Math.round(state.energy) + '%';
    energyFillEl.style.background = state.energy >= 80
      ? 'linear-gradient(90deg,#f43f5e,#fbbf24)' : 'linear-gradient(90deg,#2dd4bf,#fbbf24)';
    dancersEl.textContent = String(dancerCount());
    songsEl.textContent = String(state.songsPlayed);
    giftsEl.textContent = String(state.totalGifts);
    songNowEl.textContent = state.currentSong + ' (#' + state.songNumber + ')' +
      (state.grandFinale ? ' 🌟 GRAND FINALE' : '') + (state.celebrating ? ' 🎆 PARTY!' : '');
    songNextEl.textContent = nextSongPreview();
  }
  function dancerHTML(d, big) {
    var spot = Date.now() < d.spotlightUntil ? ' rf-spotlight' : '';
    var garland = d.garland ? '<span class="rf-garland">🌸</span>' : '';
    var costume = d.costume ? ' rf-costume-' + d.costume : '';
    return '<span class="rf-dancer' + (big ? ' rf-big' : '') + spot + costume + '">' +
      garland + TikLive.avatarHTML(d.viewer, big ? 84 : 56) +
      '<span class="rf-dancer-name">' + TikLive.escapeHtml(d.viewer.name) + '</span></span>';
  }
  function renderDancers() {
    var shown = onScreenDancers();
    var stage = shown.filter(function (d) { return d.onStage || state.grandFinale; });
    var floor = shown.filter(function (d) { return !d.onStage && !state.grandFinale; });
    stageEl.innerHTML = stage.map(function (d) { return dancerHTML(d, true); }).join('') ||
      '<span class="rf-empty">Stage is empty — comment to dance!</span>';
    floorEl.innerHTML = floor.map(function (d) { return dancerHTML(d, false); }).join('') ||
      '<span class="rf-empty">Floor is empty — comment to dance!</span>';
    var rest = state.dancerOrder.slice(SETTINGS.dancerCap);
    listEl.textContent = rest.length
      ? rest.map(function (n) { return state.dancers[n].viewer.name; }).join(' • ') +
        ' (+' + rest.length + ' dancing off-screen)'
      : (dancerCount() ? 'All ' + dancerCount() + ' dancers are on screen!' : 'No dancers yet — comment to join the floor!');
    dancersEl.textContent = String(dancerCount());
  }
  function renderRequests() {
    var rows = state.requestsOrder.map(function (k) { return state.requests[k]; }).filter(Boolean)
      .sort(function (a, b) { return b.count - a.count || a.firstAt - b.firstAt; });
    if (!rows.length) {
      requestsEl.textContent = 'No requests yet — request a song!';
      return;
    }
    requestsEl.innerHTML = rows.slice(0, 5).map(function (r, i) {
      return '<span class="rf-req">' + (i === 0 ? '👑 ' : '') + TikLive.escapeHtml(r.title) +
        ' ×' + r.count + '</span>';
    }).join(' ') + (rows.length > 5 ? ' <span class="rf-req-note">+' + (rows.length - 5) + ' more</span>' : '');
  }
  function renderGifters() {
    var rows = Object.keys(state.giftTotals)
      .sort(function (a, b) { return state.giftTotals[b] - state.giftTotals[a]; })
      .slice(0, SETTINGS.leaderboardRows)
      .map(function (n) { return { name: n, photoUrl: '', value: state.giftTotals[n], color: TikLive.colorFor(n) }; });
    board.render(rows);
  }

  // ------------------------------------------------------------ events
  // Depth words are exact-match only ("drum please" stays a normal comment).
  // Depth commenters still join the dance floor like any commenter.
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (state.celebrating) { feed.push({ viewer: ev.viewer, text: '🎆 celebration running — hold that thought!' }); return; }
    if (word === 'DRUM') {
      if (D.drum < 60) feed.push({ viewer: ev.viewer, text: '🥁 drum at ' + D.drum + '/60 — comments, likes and gifts build the beat!' });
      else {
        D.drum = 0; D.drums++; awardXP(ev.viewer, 10);
        var spot = spotlightRandomDancer(); confetti(12);
        feed.push({ viewer: null, text: '🥁 DRUM! ' + name + ' drops the klong beat — +15% energy' +
          (spot ? ' and ' + spot.viewer.name + ' takes the spotlight!' : '!') });
        TikLive.audio.fanfare();
        addEnergy(15, 'drum');
      }
    } else if (word === 'LANTERN' || word === 'GARLAND') {
      var side = word === 'LANTERN' ? 'lantern' : 'garland';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'lantern') D.lanternVotes--; else if (prev === 'garland') D.garlandVotes--;
        D.voters[name] = side;
        if (side === 'lantern') D.lanternVotes++; else D.garlandVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'lantern' ? '🏮 LANTERN' : '🌸 GARLAND') +
          ' — LANTERN ' + D.lanternVotes + ' · GARLAND ' + D.garlandVotes + ' (first to 3 sets the fair!)' });
        if (D.lanternVotes >= 3 || D.garlandVotes >= 3) {
          D.mode = D.lanternVotes >= 3 ? 'lantern' : 'garland';
          D.modeUntil = Date.now() + 45000;
          D.lanternVotes = 0; D.garlandVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'lantern'
            ? '🏮 LANTERN FAIR for 45s — every energy gain x1.5, light it up!'
            : '🌸 GARLAND FAIR for 45s — energy decay and losses halved, hold the floor!' });
          TikLive.audio.pop();
        }
      }
    } else if (word === 'RAIN') {
      if (state.energy < 30)
        feed.push({ viewer: ev.viewer, text: '🌧️ the floor is too quiet for monsoon rain — raise the energy first!' });
      else if (D.umbrella || Date.now() - D.lastRainAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🌧️ the sky needs a breather — rain recharging!' });
      else startRain(name);
    } else if (word === 'UMBRELLA') {
      if (D.umbrella && !D.umbrella.by[name]) {
        D.umbrella.by[name] = 1; D.umbrella.count++;
        awardXP(ev.viewer, 5);
        if (D.umbrella.count >= 3) {
          D.hazardUntil = 0; D.umbrella = null; D.umbrellaWins++;
          feed.push({ viewer: null, text: '☂️ UMBRELLAS UP! The floor rides out the monsoon — +8% energy!' });
          TikLive.audio.pop();
          addEnergy(8, 'umbrella');
        } else feed.push({ viewer: ev.viewer, text: '☂️ UMBRELLA ' + D.umbrella.count + '/3 — cover the dancers!' });
      }
    } else if (word === 'ENCORE') {
      if (D.encore && !D.encore.by[name]) {
        D.encore.by[name] = 1; D.encore.count++;
        awardXP(ev.viewer, 10);
        if (D.encore.count >= 3) {
          D.encore = null; D.encoreSaves++; D.encoreUsed = true;
          confetti(16); fireworks(4);
          feed.push({ viewer: null, text: '🎤 ENCORE! The crowd brings the band back — +25% energy!' });
          TikLive.audio.fanfare();
          addEnergy(25, 'encore');
        } else feed.push({ viewer: ev.viewer, text: '🎤 ENCORE ' + D.encore.count + '/3 — louder!' });
      }
    } else if (word === 'GOLD') {
      if (D.goldPending > 0) {
        D.goldPending--; D.goldClaimed++; D.shield = true;
        awardXP(ev.viewer, 15);
        var d = state.dancers[name];
        if (d) { d.garland = true; d.spotlightUntil = Date.now() + 6000; state.spotlightName = name;
          setTimeout(function () { if (state.spotlightName === name) { state.spotlightName = null; renderDancers(); } }, 6000);
          renderDancers(); }
        confetti(14);
        feed.push({ viewer: null, text: '🌼 ' + name + ' claimed the GOLDEN GARLAND — +15% energy, spotlight, and a shield vs the next energy loss!' });
        TikLive.audio.chaChing();
        addEnergy(15, 'golden garland');
      }
    }
    renderDepth(); renderHud(); save();
  }
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var d = addDancer(ev);
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (depthWord === 'DRUM' || depthWord === 'LANTERN' || depthWord === 'GARLAND' ||
        depthWord === 'RAIN' || depthWord === 'UMBRELLA' || depthWord === 'ENCORE' || depthWord === 'GOLD') {
      handleDepthWord(ev, depthWord);
      return;
    }
    if (Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3); renderDepth();
    }
    var songTitle = parseSongRequest(ev.text);
    if (songTitle) {
      if (requestSong(ev.viewer.name, songTitle)) {
        feed.push({ viewer: ev.viewer, text: '🎵 requested "' + songTitle + '"!' });
        TikLive.audio.pop();
      } else {
        feed.push({ viewer: ev.viewer, text: '🎵 already requested a song this round — one per viewer per song!' });
      }
    } else {
      feed.push({ viewer: ev.viewer, text: '💃 joined the dance floor!' });
    }
    renderHud(); save();
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    addCharge(Math.min(25, Math.floor(n / 10))); renderDepth(); // depth: likes stir the drum
    likeMeter.add(n);
    save();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    state.giftTotals[ev.viewer.name] = (state.giftTotals[ev.viewer.name] || 0) + ev.coins;
    addDancer(ev);
    // depth: gifts build the drum, earn Fair Crew XP, drop golden garlands
    if (ev.tier === 'large') { awardXP(ev.viewer, 20); addCharge(18); }
    else if (ev.tier === 'medium') { awardXP(ev.viewer, 8); addCharge(12); }
    else { awardXP(ev.viewer, 5); addCharge(8); }
    if (state.totalGifts % 5 === 0 && D.goldPending < 3) {
      D.goldPending++;
      feed.push({ viewer: null, text: '🌼 Every 5th gift drops a GOLDEN GARLAND — first GOLD claims +15% + spotlight + shield!' });
    }
    renderDepth();
    queueFx.push({
      run: function () {
        if (ev.tier === 'small') {
          var spot = spotlightRandomDancer();
          confetti(8);
          feed.push({ viewer: ev.viewer, text: '🎁 Spotlight! ' + (spot ? spot.viewer.name : 'A dancer') + ' takes centre stage + confetti burst!' });
        } else if (ev.tier === 'medium') {
          if (SETTINGS.mediumGiftMode === 'costume') {
            state.costumeSet = (state.costumeSet + 1) % 3;
            state.dancerOrder.forEach(function (n) { if (state.dancers[n]) state.dancers[n].costume = state.costumeSet; });
            renderDancers();
            feed.push({ viewer: ev.viewer, text: '🎁 COSTUME CHANGE! Every dancer swaps outfit!' });
          } else {
            state.lightIdx = (state.lightIdx + 1) % SETTINGS.lightColors.length;
            stageWrapEl.style.setProperty('--rf-light', SETTINGS.lightColors[state.lightIdx]);
            feed.push({ viewer: ev.viewer, text: '🎁 Stage lights change to ' + SETTINGS.lightColors[state.lightIdx] + '!' });
          }
          confetti(5);
        } else {
          fireworks(8);
          addEnergy(SETTINGS.largeGiftEnergy, 'large gift');
          feed.push({ viewer: ev.viewer, text: '🎁 FIREWORKS! 🎆 +' + SETTINGS.largeGiftEnergy + '% party energy!' });
        }
        TikLive.audio.chaChing();
        renderGifters(); renderHud(); save();
      }
    });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    awardXP(ev.viewer, 3); renderDepth(); // depth: Fair Crew XP
    addEnergy(SETTINGS.shareEnergy, 'share');
    feed.push({ viewer: ev.viewer, text: '🔁 shared the fair! +' + SETTINGS.shareEnergy + '% energy!' });
    save();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    awardXP(ev.viewer, 5); renderDepth(); // depth: Fair Crew XP
    addDancer(ev, { garland: true });
    feed.push({ viewer: ev.viewer, text: '➕ followed and joins the floor with a flower garland! 🌸' });
    TikLive.audio.pop();
    save();
  });
  TikLive.on('join', function (ev) {
    feed.push({ viewer: ev.viewer, text: 'walked in at the fair entrance! 🎡' });
  });

  // ------------------------------------------------------------ loop
  setInterval(function () {
    if (!TikLive.isConnected()) return; // disconnect: freeze song timer + energy
    var now = Date.now();
    // Energy decay: slower in an empty room, floored at 20% there.
    var decayRate = realDancerCount() === 0 ? SETTINGS.emptyDecayPerSec : SETTINGS.energyDecayPerSec;
    if (D.mode === 'garland') decayRate *= 0.5; // depth: GARLAND decay halved
    if (!state.celebrating) {
      state.energy = Math.max(realDancerCount() === 0 ? SETTINGS.emptyEnergyFloor : 0,
        state.energy - decayRate * 0.25);
    }
    if (state.celebrating && now >= state.celebrationEndsAt) endCelebration();
    if (state.grandFinale && now >= state.grandFinaleEndsAt) {
      state.grandFinale = false;
      // After the finale, dancers return to their stage/floor spots.
      var onStage = 0;
      state.dancerOrder.forEach(function (n) {
        var d = state.dancers[n];
        if (!d) return;
        d.onStage = onStage < SETTINGS.stageSpots;
        if (d.onStage) onStage++;
      });
      renderDancers();
    }
    if (!state.celebrating && now >= state.songEndsAt) endSong();
    // depth: periodic monsoon, rain expiry, fair-mode expiry, encore watch
    if (!state.celebrating && realDancerCount() > 0 && state.energy >= 30 && now >= D.nextRainAt &&
        !D.umbrella && now - D.lastRainAt >= 20000) startRain(null);
    if (D.umbrella && !state.celebrating && now >= D.hazardUntil) {
      D.umbrella = null; D.rainWins++;
      feed.push({ viewer: null, text: '🌧️ The monsoon soaks the dance floor — energy drops 20%!' });
      loseEnergy(20, 'monsoon rain');
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
    renderHud();
  }, 250);

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state, never mutates mechanics.
  var rfCanvas = document.getElementById('rf-canvas');
  var rctx = rfCanvas.getContext('2d');
  var RFW = 1032, RFH = 1008;
  var rfParticles = [];
  var rfPos = {}; // name -> {x,y,s} last drawn (spotlight cone)
  var rfPills = [];
  var rfImgCache = {};
  function rfHash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
  function rfPick(arr, h, shift) { return arr[(h >>> (shift || 0)) % arr.length]; }
  function rfRR(x, y, w, h, r) { rctx.beginPath(); rctx.moveTo(x + r, y); rctx.arcTo(x + w, y, x + w, y + h, r); rctx.arcTo(x + w, y + h, x, y + h, r); rctx.arcTo(x, y + h, x, y, r); rctx.arcTo(x, y, x + w, y, r); rctx.closePath(); }
  function rfCirc(x, y, r, fill) { rctx.beginPath(); rctx.arc(x, y, r, 0, Math.PI * 2); rctx.fillStyle = fill; rctx.fill(); }
  function rfEll(x, y, rx, ry, fill) { rctx.beginPath(); rctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); rctx.fillStyle = fill; rctx.fill(); }
  function rfLine(x1, y1, x2, y2, w, col) { rctx.beginPath(); rctx.moveTo(x1, y1); rctx.lineTo(x2, y2); rctx.lineWidth = w; rctx.strokeStyle = col; rctx.lineCap = 'round'; rctx.stroke(); }
  function rfPhoto(url) {
    if (!url) return null;
    if (!rfImgCache[url]) { var im = new Image(); im.src = url; rfImgCache[url] = im; }
    var i2 = rfImgCache[url];
    return (i2.complete && i2.naturalWidth > 0) ? i2 : null;
  }
  function rfSpawnConfetti(n) {
    var cols = ['#f472b6', '#fbbf24', '#2dd4bf', '#a78bfa', '#fb7185', '#38bdf8', '#fde68a'];
    for (var i = 0; i < n * 7; i++) rfParticles.push({ kind: 'conf', x: 60 + Math.random() * (RFW - 120), y: 120 + Math.random() * 260, vx: (Math.random() - .5) * 90, vy: 60 + Math.random() * 130, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 9, w: 9 + Math.random() * 9, h: 5 + Math.random() * 6, col: cols[i % cols.length], life: 2.6 + Math.random(), t: 0 });
  }
  function rfSpawnFirework() {
    var cx = 130 + Math.random() * (RFW - 260), cy = 90 + Math.random() * 240;
    var cols = ['#fbbf24', '#f472b6', '#38bdf8', '#2dd4bf', '#fb7185', '#fde68a'];
    var col = cols[Math.floor(Math.random() * cols.length)];
    for (var i = 0; i < 46; i++) { var a = (i / 46) * Math.PI * 2 + Math.random() * .12, sp = 130 + Math.random() * 190; rfParticles.push({ kind: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, col: col, life: 1.15 + Math.random() * .5, t: 0, r: 3 + Math.random() * 3 }); }
    rfParticles.push({ kind: 'ring', x: cx, y: cy, col: col, life: .55, t: 0 });
  }
  function rfNamePill(x, y, text, gold) {
    rctx.font = '800 21px system-ui, sans-serif';
    var w = Math.min(190, rctx.measureText(text).width + 26);
    rfRR(x - w / 2, y, w, 30, 15);
    rctx.fillStyle = gold ? 'rgba(146,64,14,.92)' : 'rgba(18,10,38,.82)'; rctx.fill();
    rctx.lineWidth = 2; rctx.strokeStyle = gold ? '#fbbf24' : 'rgba(255,255,255,.55)'; rctx.stroke();
    rctx.fillStyle = gold ? '#fde68a' : '#fff'; rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
    rctx.save(); rctx.beginPath(); rctx.rect(x - w / 2 + 4, y, w - 8, 30); rctx.clip();
    rctx.fillText(text, x, y + 16); rctx.restore();
  }
  var RF_SKIN = ['#f6c99b', '#eeb287', '#d99a68', '#b97a4e', '#8d5a36', '#ffd9b3'];
  var RF_OUTFIT = [
    ['#db2777', '#fbbf24', '#7c2d12'], ['#0d9488', '#fde68a', '#134e4a'], ['#7c3aed', '#f472b6', '#312e81'],
    ['#ea580c', '#fef3c7', '#7c2d12'], ['#0284c7', '#fbbf24', '#0c2d48'], ['#be123c', '#2dd4bf', '#4c0519'],
    ['#65a30d', '#fde68a', '#365314'], ['#c026d3', '#38bdf8', '#4a044e']
  ];
  var RF_HAIR = ['#1f130c', '#2d1a10', '#0f0f14', '#4a2c14', '#111827'];
  // Detailed ramwong dancer: sabai sash, patterned sinh/pants, curved arms,
  // bun + flower or short hair, blinking smiling face, garland, name pill.
  function rfDancer(x, feetY, s, d, t, phase) {
    var name = d.viewer.name, h = rfHash(name);
    var skin = rfPick(RF_SKIN, h, 3), hair = rfPick(RF_HAIR, h, 7);
    var outfit = RF_OUTFIT[(h + (d.costume || 0) * 3) % RF_OUTFIT.length];
    var female = (h % 2 === 0);
    var speed = state.celebrating ? 2.1 : 0.75 + state.energy / 90;
    var sway = Math.sin(t * 2.6 * speed + phase) ;
    var bob = Math.abs(Math.sin(t * 3.4 * speed + phase)) * 9 * s;
    var pop = Math.min(1, (Date.now() - d.joinedAt) / 450);
    s = s * (0.55 + 0.45 * pop);
    var lean = sway * 0.06;
    rfEll(x, feetY + 6 * s, 42 * s, 10 * s, 'rgba(0,0,0,.35)');
    rctx.save(); rctx.translate(x, feetY - bob); rctx.rotate(lean); rctx.scale(s, s);
    var hipY = -72, shY = -118, headY = -146;
    // legs / sinh skirt
    if (female) {
      rctx.beginPath(); rctx.moveTo(-20, hipY); rctx.lineTo(20, hipY); rctx.lineTo(30, -6); rctx.lineTo(-30, -6); rctx.closePath();
      rctx.fillStyle = outfit[2]; rctx.fill();
      rctx.save(); rctx.clip();
      for (var i = -3; i < 4; i++) { rctx.fillStyle = i % 2 ? 'rgba(251,191,36,.5)' : 'rgba(255,255,255,.16)'; rctx.fillRect(i * 11 - 3, hipY, 5, 70); }
      rctx.fillStyle = outfit[1]; rctx.fillRect(-32, -16, 64, 7); rctx.restore();
      rfEll(-15, -3, 11, 5, skin); rfEll(15, -3, 11, 5, skin);
    } else {
      rfLine(-11, hipY, -17 + sway * 5, -6, 17, outfit[2]); rfLine(11, hipY, 17 - sway * 5, -6, 17, outfit[2]);
      rctx.fillStyle = outfit[1]; rctx.fillRect(-24, -14, 15, 6); rctx.fillRect(10, -14, 15, 6);
      rfEll(-18 + sway * 5, -3, 11, 5, skin); rfEll(18 - sway * 5, -3, 11, 5, skin);
    }
    // torso + sabai sash
    rctx.beginPath(); rctx.moveTo(-21, hipY + 4); rctx.lineTo(-17, shY); rctx.quadraticCurveTo(0, shY - 9, 17, shY); rctx.lineTo(21, hipY + 4); rctx.closePath();
    rctx.fillStyle = outfit[0]; rctx.fill();
    rctx.save(); rctx.clip();
    rctx.beginPath(); rctx.moveTo(-22, shY - 4); rctx.lineTo(4, shY - 10); rctx.lineTo(22, hipY + 2); rctx.lineTo(2, hipY + 6); rctx.closePath();
    rctx.fillStyle = outfit[1]; rctx.fill();
    rctx.fillStyle = 'rgba(255,255,255,.35)';
    for (var j = 0; j < 4; j++) { rctx.beginPath(); rctx.arc(-8 + j * 8, shY + 12 + j * 10, 2.6, 0, 6.29); rctx.fill(); }
    rctx.restore();
    rctx.fillStyle = outfit[1]; rctx.fillRect(-21, hipY - 3, 42, 8); // belt
    rfCirc(0, hipY + 1, 5, '#fff7ed');
    // ramwong arms: one curved up, one curved out, hands flexed back
    var a1 = Math.sin(t * 2.6 * speed + phase) * .35, a2 = Math.cos(t * 2.6 * speed + phase) * .35;
    rctx.lineCap = 'round';
    rctx.beginPath(); rctx.moveTo(-16, shY + 6); rctx.quadraticCurveTo(-42, shY - 6 + a1 * 26, -40, shY - 38 + a1 * 20); rctx.lineWidth = 13; rctx.strokeStyle = skin; rctx.stroke();
    rctx.beginPath(); rctx.moveTo(16, shY + 6); rctx.quadraticCurveTo(44, shY + 16 + a2 * 22, 52, shY - 4 + a2 * 18); rctx.lineWidth = 13; rctx.strokeStyle = skin; rctx.stroke();
    rfCirc(-40, shY - 40 + a1 * 20, 8, skin); rfCirc(53, shY - 6 + a2 * 18, 8, skin);
    // gold armlets
    rfCirc(-31, shY - 2 + a1 * 12, 7, '#fbbf24'); rfCirc(32, shY + 12 + a2 * 10, 7, '#fbbf24');
    // neck + head
    rctx.fillStyle = skin; rctx.fillRect(-7, shY - 16, 14, 16);
    var photo = rfPhoto(d.viewer.photoUrl);
    if (photo) {
      TikLive.drawAvatar(rctx, d.viewer, 0, headY, 27); // pass13: engine avatar
      rctx.beginPath(); rctx.arc(0, headY, 27, 0, 6.29); rctx.lineWidth = 3; rctx.strokeStyle = '#fde68a'; rctx.stroke();
    } else {
      rfCirc(0, headY, 27, skin);
      rfEll(-27, headY + 2, 6, 9, skin); rfEll(27, headY + 2, 6, 9, skin); // ears
      // hair
      rctx.beginPath(); rctx.arc(0, headY - 3, 27.5, Math.PI * 1.02, Math.PI * 1.98); rctx.quadraticCurveTo(0, headY - 34, -27, headY - 4); rctx.closePath(); rctx.fillStyle = hair; rctx.fill();
      if (female) {
        rfCirc(19, headY - 27, 11, hair); // bun
        rfCirc(27, headY - 33, 6, '#f472b6'); rfCirc(27, headY - 33, 2.6, '#fde68a'); // flower
        rctx.fillStyle = hair; rctx.fillRect(-28, headY - 8, 7, 30); rctx.fillRect(21, headY - 8, 7, 30);
      } else {
        rctx.fillStyle = '#fbbf24'; rctx.fillRect(-24, headY - 24, 48, 7); // mongkol headband
        rfCirc(0, headY - 20, 4, '#db2777');
      }
      var blink = ((t * 0.55 + phase) % 3.4) < 0.11;
      rctx.fillStyle = '#221610';
      if (blink) { rctx.fillRect(-15, headY + 1, 9, 2.6); rctx.fillRect(6, headY + 1, 9, 2.6); }
      else { rfEll(-10.5, headY + 1, 3.4, 4.6, '#221610'); rfEll(10.5, headY + 1, 3.4, 4.6, '#221610'); rfCirc(-9.4, headY - .6, 1.3, '#fff'); rfCirc(11.6, headY - .6, 1.3, '#fff'); }
      rctx.beginPath(); rctx.moveTo(-15, headY - 8); rctx.quadraticCurveTo(-10, headY - 11, -5, headY - 8); rctx.moveTo(5, headY - 8); rctx.quadraticCurveTo(10, headY - 11, 15, headY - 8);
      rctx.lineWidth = 2.6; rctx.strokeStyle = 'rgba(34,22,16,.8)'; rctx.stroke();
      rfEll(-17, headY + 10, 6, 4, 'rgba(244,114,182,.55)'); rfEll(17, headY + 10, 6, 4, 'rgba(244,114,182,.55)');
      var open = state.celebrating || (Date.now() < d.spotlightUntil);
      rctx.beginPath();
      if (open) { rctx.ellipse(0, headY + 13, 7, 6, 0, 0, 6.29); rctx.fillStyle = '#7f1d2d'; rctx.fill(); rctx.fillStyle = '#fff'; rctx.fillRect(-6, headY + 8, 12, 4); }
      else { rctx.arc(0, headY + 8, 9, .25, Math.PI - .25); rctx.lineWidth = 3; rctx.strokeStyle = '#8a3b2e'; rctx.stroke(); }
    }
    // garland necklace (followers) / gold necklace
    if (d.garland) {
      for (var g = 0; g < 9; g++) { var ga = Math.PI * (0.15 + g * 0.0875); var gx = Math.cos(ga) * 24, gy = shY - 8 + Math.sin(ga) * 30; rfCirc(gx, gy, 6.5, g % 2 ? '#f9a8d4' : '#fff7ed'); rfCirc(gx, gy, 2.4, '#fbbf24'); }
    } else {
      rctx.beginPath(); rctx.arc(0, shY - 12, 17, .35, Math.PI - .35); rctx.lineWidth = 3.4; rctx.strokeStyle = '#fbbf24'; rctx.stroke();
      rfCirc(0, shY + 6, 4.5, '#f472b6');
    }
    rctx.restore();
    rfPos[name] = { x: x, y: feetY - bob, s: s };
    var spot = Date.now() < d.spotlightUntil;
    if (spot) {
      rctx.beginPath(); rctx.ellipse(x, feetY + 8 * s, 58 * s, 15 * s, 0, 0, 6.29);
      rctx.lineWidth = 5; rctx.strokeStyle = '#fbbf24'; rctx.stroke();
    }
    if (!d.noName) rfPills.push({ x: x, y: feetY + 12 * s, text: name.replace(' 🤖', ''), gold: spot });
  }
  function rfMusician(x, feetY, s, kind, t, phase) {
    var d = { viewer: { name: 'band' + kind, photoUrl: '' }, joinedAt: 0, costume: kind, garland: false, spotlightUntil: 0, noName: true };
    // simplified body via dancer then instrument overlay
    rfDancer(x, feetY, s, d, t, phase);
    rctx.save(); rctx.translate(x, feetY); rctx.scale(s, s);
    if (kind === 0) { // klong drum
      rctx.beginPath(); rctx.moveTo(-26, -66); rctx.lineTo(26, -66); rctx.lineTo(18, -26); rctx.lineTo(-18, -26); rctx.closePath(); rctx.fillStyle = '#b45309'; rctx.fill();
      rfEll(0, -66, 26, 8, '#fef3c7'); rfLine(-24, -92 + Math.sin(t * 7) * 7, -8, -68, 5, '#92400e'); rfLine(24, -92 + Math.cos(t * 7) * 7, 8, -68, 5, '#92400e');
    } else if (kind === 1) { // khim hammered dulcimer
      rctx.beginPath(); rctx.moveTo(-38, -52); rctx.lineTo(38, -62); rctx.lineTo(30, -38); rctx.lineTo(-30, -32); rctx.closePath(); rctx.fillStyle = '#92400e'; rctx.fill();
      rctx.strokeStyle = 'rgba(254,243,199,.8)'; rctx.lineWidth = 1.6;
      for (var i = 0; i < 5; i++) { rctx.beginPath(); rctx.moveTo(-34, -50 + i * 4); rctx.lineTo(34, -60 + i * 4); rctx.stroke(); }
    } else if (kind === 2) { // phin lute
      rfEll(8, -58, 20, 24, '#b45309'); rfEll(8, -58, 8, 10, '#451a03');
      rfLine(16, -74, 44, -112, 8, '#78350f'); rfCirc(46, -115, 7, '#fbbf24');
    } else { // ching cymbals
      var cl = Math.abs(Math.sin(t * 5 + phase)) * 10;
      rfCirc(-34 + cl, -84, 13, '#fbbf24'); rfCirc(34 - cl, -84, 13, '#f59e0b');
      rfCirc(-34 + cl, -84, 5, '#fff7ed'); rfCirc(34 - cl, -84, 5, '#fff7ed');
    }
    rctx.restore();
    // cover musician name pill
    rctx.fillStyle = 'rgba(49,10,60,0)'; // no-op keep
  }
  function rfTemple(cx, baseY, s) {
    rctx.save(); rctx.translate(cx, baseY); rctx.scale(s, s);
    // prang spire
    rctx.beginPath(); rctx.moveTo(-26, 0); rctx.quadraticCurveTo(-20, -120, 0, -196); rctx.quadraticCurveTo(20, -120, 26, 0); rctx.closePath();
    var g = rctx.createLinearGradient(0, -196, 0, 0); g.addColorStop(0, '#fbbf24'); g.addColorStop(1, '#9a3412'); rctx.fillStyle = g; rctx.fill();
    rctx.strokeStyle = 'rgba(69,26,3,.55)'; rctx.lineWidth = 3;
    for (var i = 1; i < 6; i++) { var yy = -i * 30, ww = 26 - i * 3.4; rctx.beginPath(); rctx.moveTo(-ww, yy); rctx.quadraticCurveTo(0, yy + 9, ww, yy); rctx.stroke(); }
    rfCirc(0, -202, 7, '#fde68a');
    // tiered roofs
    [[-150, 300, -38], [-118, 236, -78], [-84, 168, -112]].forEach(function (r) {
      rctx.beginPath(); rctx.moveTo(r[0], r[2]); rctx.quadraticCurveTo(0, r[2] - 42, -r[0], r[2]); rctx.lineTo(-r[0] - 16, r[2] + 16); rctx.quadraticCurveTo(0, r[2] - 8, r[0] + 16, r[2] + 16); rctx.closePath();
      rctx.fillStyle = '#7f1d2d'; rctx.fill(); rctx.strokeStyle = '#fbbf24'; rctx.lineWidth = 3; rctx.stroke();
      rfCirc(r[0] - 8, r[2] + 8, 6, '#fbbf24'); rfCirc(-r[0] + 8, r[2] + 8, 6, '#fbbf24'); // chofa tips
    });
    rctx.fillStyle = '#451a03'; rctx.fillRect(-118, -34, 236, 34);
    for (var wnd = -4; wnd < 5; wnd++) { rctx.fillStyle = wnd % 2 ? '#fde68a' : '#fbbf24'; rfRR(wnd * 26 - 8, -28, 16, 24, 7); rctx.fill(); }
    rctx.restore();
  }
  function rfStall(x, y, s, flip, colA, colB, label) {
    rctx.save(); rctx.translate(x, y); rctx.scale(flip * s, s);
    rctx.fillStyle = '#5b3413'; rctx.fillRect(-58, -86, 116, 86);
    rctx.fillStyle = '#7c4a1e'; rctx.fillRect(-58, -86, 116, 12);
    for (var i = 0; i < 6; i++) { rctx.fillStyle = i % 2 ? colA : colB; rctx.beginPath(); rctx.moveTo(-70 + i * 23.4, -122); rctx.lineTo(-46.6 + i * 23.4, -122); rctx.lineTo(-52 + i * 23.4, -88); rctx.lineTo(-76 + i * 23.4, -88); rctx.closePath(); rctx.fill(); }
    for (var j = 0; j < 6; j++) rfCirc(-64 + j * 25.6, -86, 8, j % 2 ? colB : colA);
    // goods: fruit piles + jars
    ['#f97316', '#84cc16', '#ec4899', '#fbbf24'].forEach(function (c, k) {
      var gx = -40 + k * 27;
      rfCirc(gx, -62, 11, c); rfCirc(gx - 9, -52, 9, c); rfCirc(gx + 9, -52, 9, c);
    });
    rctx.fillStyle = '#fef3c7'; rfRR(-46, -44, 92, 26, 8); rctx.fill();
    rctx.fillStyle = '#7c2d12'; rctx.font = '900 19px system-ui, sans-serif'; rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
    rctx.save(); rctx.scale(flip, 1); rctx.fillText(label, 0, -30); rctx.restore();
    rfLine(-54, -88, -54, 0, 7, '#3f2410'); rfLine(54, -88, 54, 0, 7, '#3f2410');
    rctx.restore();
  }
  function rfStringLights(y0, sag, n, t, cols) {
    rctx.beginPath(); rctx.moveTo(-10, y0);
    rctx.quadraticCurveTo(RFW / 2, y0 + sag * 2, RFW + 10, y0);
    rctx.lineWidth = 3; rctx.strokeStyle = 'rgba(20,12,30,.75)'; rctx.stroke();
    for (var i = 0; i < n; i++) {
      var u = (i + .5) / n, x = -10 + u * (RFW + 20);
      var y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + sag * 2) + u * u * y0;
      var col = cols[i % cols.length], tw = .72 + .28 * Math.sin(t * 3 + i * 1.7);
      var grd = rctx.createRadialGradient(x, y + 13, 2, x, y + 13, 30);
      grd.addColorStop(0, col); grd.addColorStop(1, 'rgba(0,0,0,0)');
      rctx.globalAlpha = .5 * tw; rfCirc(x, y + 13, 30, grd); rctx.globalAlpha = 1;
      rfLine(x, y, x, y + 7, 3, '#1f130c');
      rfEll(x, y + 15, 8, 11, col); rfCirc(x - 2.5, y + 11, 2.6, 'rgba(255,255,255,.9)');
    }
  }

  // PASS-19 scene density (draw only): sky lanterns, corner fireworks,
  // bunting to the stage, vertical lantern strings; garland foreground.
  function p19Back(t) {
    // faint periodic firework bursts, top corners
    [[148, 118], [884, 96], [516, 66]].forEach(function (fw, fi) {
      var ph = (t * 0.16 + fi * 0.37) % 1, rad = 26 + ph * 96;
      rctx.save(); rctx.globalAlpha = Math.max(0, 0.75 * (1 - ph));
      for (var i = 0; i < 16; i++) { var a = i / 16 * 6.29;
        rfCirc(fw[0] + Math.cos(a) * rad, fw[1] + Math.sin(a) * rad * 0.82, 3.6, ['#fbbf24', '#f472b6', '#2dd4bf'][fi % 3]);
        rfLine(fw[0] + Math.cos(a) * rad * 0.55, fw[1] + Math.sin(a) * rad * 0.45, fw[0] + Math.cos(a) * rad * 0.9, fw[1] + Math.sin(a) * rad * 0.74, 2.6, ['#fde68a', '#f9a8d4', '#5eead4'][fi % 3]); }
      rctx.restore();
    });
    // khom loi sky lanterns drifting up past the fair
    for (var li = 0; li < 10; li++) {
      var lx = 54 + ((li * 149 + Math.sin(t * 0.4 + li * 2.4) * 22) % 924);
      var ly = 470 - ((t * 17 + li * 113) % 500);
      var ls = 0.62 + (li % 3) * 0.24, flick = 0.8 + 0.2 * Math.sin(t * 5 + li * 3);
      var grd = rctx.createRadialGradient(lx, ly, 3, lx, ly, 52 * ls);
      grd.addColorStop(0, 'rgba(251,191,36,.55)'); grd.addColorStop(1, 'rgba(251,191,36,0)');
      rctx.save(); rctx.globalAlpha = flick; rfCirc(lx, ly, 52 * ls, grd); rctx.restore();
      rctx.beginPath(); rctx.moveTo(lx - 17 * ls, ly - 22 * ls); rctx.lineTo(lx + 17 * ls, ly - 22 * ls);
      rctx.lineTo(lx + 12 * ls, ly + 20 * ls); rctx.lineTo(lx - 12 * ls, ly + 20 * ls); rctx.closePath();
      rctx.fillStyle = li % 2 ? 'rgba(254,243,199,.94)' : 'rgba(253,224,171,.94)'; rctx.fill();
      rfEll(lx, ly + 4 * ls, 6 * ls, 9 * ls, '#f59e0b'); rfCirc(lx, ly + 6 * ls, 3.4 * ls, '#fff7ed');
    }
    // bunting from stage top corners out to the frame edges
    [[128, 306, -8, 196], [904, 306, RFW + 8, 196]].forEach(function (st, si) {
      rctx.strokeStyle = 'rgba(20,12,30,.8)'; rctx.lineWidth = 3; rctx.beginPath();
      rctx.moveTo(st[0], st[1]); rctx.quadraticCurveTo((st[0] + st[2]) / 2, (st[1] + st[3]) / 2 + 58, st[2], st[3]); rctx.stroke();
      for (var i = 0; i < 6; i++) { var u = (i + 0.5) / 6;
        var px = (1 - u) * (1 - u) * st[0] + 2 * (1 - u) * u * ((st[0] + st[2]) / 2) + u * u * st[2];
        var py = (1 - u) * (1 - u) * st[1] + 2 * (1 - u) * u * ((st[1] + st[3]) / 2 + 58) + u * u * st[3];
        var sway = Math.sin(t * 2.6 + i * 1.5 + si * 3) * 4;
        rctx.beginPath(); rctx.moveTo(px - 15, py); rctx.lineTo(px + 15, py); rctx.lineTo(px + sway, py + 36); rctx.closePath();
        rctx.fillStyle = ['#db2777', '#fbbf24', '#2dd4bf', '#fb7185', '#a78bfa'][i % 5]; rctx.fill(); }
    });
    // vertical paper-lantern strings at both edges
    [36, RFW - 36].forEach(function (vx, vi) {
      rfLine(vx, 150, vx + Math.sin(t * 1.6 + vi * 3) * 8, 548, 3, 'rgba(20,12,30,.8)');
      for (var i = 0; i < 7; i++) { var ly2 = 182 + i * 54, lx2 = vx + Math.sin(t * 1.6 + vi * 3 + i * 0.5) * 8;
        var col = ['#f472b6', '#fbbf24', '#2dd4bf', '#fb923c'][i % 4];
        var g2 = rctx.createRadialGradient(lx2, ly2, 2, lx2, ly2, 34);
        g2.addColorStop(0, col); g2.addColorStop(1, 'rgba(0,0,0,0)');
        rctx.save(); rctx.globalAlpha = 0.42 + 0.16 * Math.sin(t * 3 + i * 1.8); rfCirc(lx2, ly2, 34, g2); rctx.restore();
        rfEll(lx2, ly2, 15, 19, col); rfEll(lx2 - 4, ly2 - 6, 5, 8, 'rgba(255,255,255,.65)');
        rctx.fillStyle = '#7c2d12'; rctx.fillRect(lx2 - 8, ly2 - 23, 16, 6); rctx.fillRect(lx2 - 8, ly2 + 17, 16, 6);
        rfLine(lx2, ly2 + 23, lx2, ly2 + 36, 3, '#db2777'); }
    });
  }
  function p19Front(t) {
    // incense smoke curls above the side stalls
    [96, RFW - 96].forEach(function (sx, si) {
      for (var w = 0; w < 3; w++) {
        rctx.save(); rctx.globalAlpha = 0.3 - w * 0.07;
        rctx.strokeStyle = '#e7e5e4'; rctx.lineWidth = 6 - w; rctx.lineCap = 'round'; rctx.beginPath();
        var baseY = 812 - w * 8;
        rctx.moveTo(sx + (w - 1) * 16, baseY);
        rctx.bezierCurveTo(sx - 26 + Math.sin(t * 1.8 + w) * 12, baseY - 44, sx + 28 + Math.cos(t * 1.5 + w) * 12, baseY - 82, sx + Math.sin(t * 1.2 + w * 2) * 20, baseY - 126);
        rctx.stroke(); rctx.restore();
      }
    });
    // marigold garland swags + offering bowls framing the bottom corners
    [[8, 318], [RFW - 318, RFW - 8]].forEach(function (seg) {
      for (var i = 0; i <= 22; i++) { var u = i / 22;
        var gx = seg[0] + u * (seg[1] - seg[0]);
        var gy = RFH - 26 + Math.sin(u * Math.PI) * 30 + Math.sin(t * 2.4 + i) * 2.4;
        rfCirc(gx, gy, 11, i % 2 ? '#f59e0b' : '#fbbf24'); rfCirc(gx, gy, 5, i % 2 ? '#ea580c' : '#fef3c7');
        if (i % 3 === 0) rfEll(gx + 9, gy + 8, 10, 5, '#15803d'); }
    });
    [72, RFW - 72].forEach(function (bx) {
      rfEll(bx, RFH - 44, 46, 13, '#92400e'); rfEll(bx, RFH - 52, 40, 11, '#b45309');
      for (var f = 0; f < 7; f++) rfCirc(bx - 30 + f * 10, RFH - 62 - (f % 2) * 8, 8.5, f % 2 ? '#f472b6' : '#fbbf24');
      rfLine(bx, RFH - 66, bx, RFH - 96, 4, '#78350f'); rfCirc(bx, RFH - 102 + Math.sin(t * 6 + bx) * 2, 7, '#fde68a'); rfCirc(bx, RFH - 102, 3.4, '#fff7ed');
    });
  }

  function rfDraw(now) {
    var t = now / 1000;
    var lightCol = SETTINGS.lightColors[state.lightIdx % SETTINGS.lightColors.length];
    // sky
    var sky = rctx.createLinearGradient(0, 0, 0, RFH);
    sky.addColorStop(0, '#191038'); sky.addColorStop(.34, '#5b21b6'); sky.addColorStop(.58, '#c2410c'); sky.addColorStop(.78, '#7c2d12'); sky.addColorStop(1, '#134e4a');
    rctx.fillStyle = sky; rctx.fillRect(0, 0, RFW, RFH);
    // stars + moon
    for (var i = 0; i < 70; i++) { var sx = (rfHash('s' + i) % RFW), sy = (rfHash('y' + i) % 300); rctx.globalAlpha = .35 + .6 * Math.abs(Math.sin(t * 1.4 + i)); rfCirc(sx, sy, i % 5 ? 1.8 : 3, '#fff7ed'); }
    rctx.globalAlpha = 1;
    rfCirc(928, 84, 40, '#fef3c7'); rfCirc(912, 74, 34, '#3b1d6e'); rfCirc(940, 96, 5, 'rgba(217,180,110,.7)');
    // ferris wheel (left, behind stage)
    rctx.save(); rctx.translate(118, 268);
    rfLine(0, 0, -64, 168, 9, 'rgba(30,16,54,.9)'); rfLine(0, 0, 64, 168, 9, 'rgba(30,16,54,.9)');
    rctx.rotate(t * .12);
    rctx.beginPath(); rctx.arc(0, 0, 112, 0, 6.29); rctx.lineWidth = 6; rctx.strokeStyle = 'rgba(253,230,138,.85)'; rctx.stroke();
    rctx.beginPath(); rctx.arc(0, 0, 84, 0, 6.29); rctx.lineWidth = 3; rctx.strokeStyle = 'rgba(244,114,182,.7)'; rctx.stroke();
    var cabCols = ['#f472b6', '#fbbf24', '#2dd4bf', '#38bdf8', '#fb7185', '#a78bfa'];
    for (var c = 0; c < 10; c++) {
      var ca = c / 10 * Math.PI * 2, cx = Math.cos(ca) * 112, cy = Math.sin(ca) * 112;
      rfLine(0, 0, cx, cy, 3, 'rgba(253,230,138,.55)');
      rctx.save(); rctx.translate(cx, cy); rctx.rotate(-t * .12);
      rfRR(-17, 2, 34, 27, 8); rctx.fillStyle = cabCols[c % cabCols.length]; rctx.fill();
      rctx.fillStyle = 'rgba(255,255,255,.85)'; rctx.fillRect(-11, 8, 22, 10); rctx.restore();
    }
    rfCirc(0, 0, 13, '#fbbf24'); rctx.restore();
    // temple behind stage
    rfTemple(596, 300, 1.06);
    // distant rooftops + palms
    rctx.fillStyle = 'rgba(24,10,44,.88)';
    rctx.beginPath(); rctx.moveTo(0, 452); rctx.lineTo(120, 408); rctx.lineTo(250, 452); rctx.lineTo(760, 452); rctx.lineTo(890, 402); rctx.lineTo(1032, 452); rctx.lineTo(1032, 520); rctx.lineTo(0, 520); rctx.closePath(); rctx.fill();
    [52, 982].forEach(function (px, pi) {
      rctx.strokeStyle = 'rgba(16,40,32,.95)'; rctx.lineWidth = 11; rctx.lineCap = 'round';
      rctx.beginPath(); rctx.moveTo(px, 560); rctx.quadraticCurveTo(px + (pi ? -16 : 16), 430, px + (pi ? -30 : 30), 348); rctx.stroke();
      for (var f = 0; f < 7; f++) { var fa = -2.7 + f * .48 + (pi ? .5 : 0); rctx.lineWidth = 7; rctx.beginPath(); var tx = px + (pi ? -30 : 30); rctx.moveTo(tx, 348); rctx.quadraticCurveTo(tx + Math.cos(fa) * 62, 348 + Math.sin(fa) * 52 - 18, tx + Math.cos(fa) * 104, 348 + Math.sin(fa) * 66 + 26); rctx.stroke(); }
    });
    p19Back(t); // PASS-19
    // stage backdrop
    var bx = 128, bw = RFW - 256, by = 292, bh = 372;
    var bg = rctx.createLinearGradient(0, by, 0, by + bh);
    bg.addColorStop(0, '#4c1d95'); bg.addColorStop(1, '#1e1b4b');
    rfRR(bx, by, bw, bh, 22); rctx.fillStyle = bg; rctx.fill();
    rctx.save(); rfRR(bx, by, bw, bh, 22); rctx.clip();
    // curtain folds + light wash
    for (var cf = 0; cf < 16; cf++) { rctx.fillStyle = cf % 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.16)'; rctx.fillRect(bx + cf * (bw / 16), by, bw / 16, bh); }
    rctx.globalAlpha = .20 + .07 * Math.sin(t * 2.2); rctx.fillStyle = lightCol; rctx.fillRect(bx, by, bw, bh); rctx.globalAlpha = 1;
    // spot beams
    [bx + 90, RFW / 2, bx + bw - 90].forEach(function (lx, li) {
      var swayX = Math.sin(t * 1.1 + li * 2.1) * 90;
      var beam = rctx.createLinearGradient(lx, by, lx + swayX, by + bh);
      beam.addColorStop(0, 'rgba(253,230,138,.5)'); beam.addColorStop(1, 'rgba(253,230,138,0)');
      rctx.beginPath(); rctx.moveTo(lx - 14, by + 6); rctx.lineTo(lx + 14, by + 6); rctx.lineTo(lx + swayX + 96, by + bh); rctx.lineTo(lx + swayX - 96, by + bh); rctx.closePath(); rctx.fillStyle = beam; rctx.fill();
      rfCirc(lx, by + 12, 13, '#fde68a'); rfCirc(lx, by + 12, 7, '#fff7ed');
    });
    // garland swags on backdrop
    for (var gs = 0; gs < 3; gs++) {
      var gx0 = bx + 60 + gs * (bw - 120) / 2;
      for (var gp = 0; gp <= 12; gp++) { var gu = gp / 12; var gxx = gx0 + (gu - .5) * 220, gyy = by + 54 + Math.sin(gu * Math.PI) * 40; rfCirc(gxx, gyy, 7, gp % 2 ? '#f9a8d4' : '#fef3c7'); rfCirc(gxx, gyy, 2.6, '#f59e0b'); }
    }
    rctx.restore();
    rfRR(bx, by, bw, bh, 22); rctx.lineWidth = 5; rctx.strokeStyle = lightCol; rctx.stroke();
    // scalloped valance + sign
    for (var v = 0; v < 13; v++) { rfCirc(bx + 34 + v * ((bw - 68) / 12), by + 4, 30, v % 2 ? '#be123c' : '#db2777'); rfCirc(bx + 34 + v * ((bw - 68) / 12), by + 18, 6, '#fbbf24'); }
    rfRR(RFW / 2 - 252, by - 44, 504, 62, 31); rctx.fillStyle = '#451a03'; rctx.fill(); rctx.lineWidth = 4; rctx.strokeStyle = '#fbbf24'; rctx.stroke();
    rctx.fillStyle = '#fde68a'; rctx.font = '900 36px system-ui, sans-serif'; rctx.textAlign = 'center'; rctx.textBaseline = 'middle';
    rctx.fillText(state.grandFinale ? '🌟 GRAND FINALE 🌟' : '✦ RAMWONG STAGE ✦', RFW / 2, by - 12);
    // stage platform
    rctx.beginPath(); rctx.moveTo(bx - 34, by + bh); rctx.lineTo(bx + bw + 34, by + bh); rctx.lineTo(bx + bw + 62, by + bh + 44); rctx.lineTo(bx - 62, by + bh + 44); rctx.closePath();
    var pg = rctx.createLinearGradient(0, by + bh, 0, by + bh + 44); pg.addColorStop(0, '#b45309'); pg.addColorStop(1, '#5b3413'); rctx.fillStyle = pg; rctx.fill();
    rctx.strokeStyle = 'rgba(69,26,3,.6)'; rctx.lineWidth = 3;
    for (var pl = 0; pl < 9; pl++) { rctx.beginPath(); rctx.moveTo(bx - 40 + pl * ((bw + 80) / 8), by + bh + 3); rctx.lineTo(bx - 56 + pl * ((bw + 112) / 8), by + bh + 42); rctx.stroke(); }
    rctx.fillStyle = '#fbbf24'; rctx.fillRect(bx - 62, by + bh + 40, bw + 124, 7);
    // band (rear, smaller) — names hidden by drawing pill cover via backdrop patch
    var bandY = by + 146;
    [0, 1, 2, 3].forEach(function (k) { rfMusician(300 + k * 144, bandY, .56, k, t, k * 1.9); });
    // cover band name pills
    rctx.fillStyle = 'rgba(30,16,66,.0)';
    // dancers
    var shown = onScreenDancers();
    var stage = shown.filter(function (d) { return d.onStage || state.grandFinale; });
    var floor = shown.filter(function (d) { return !d.onStage && !state.grandFinale; });
    rfPos = {}; rfPills = [];
    var perRow = stage.length > 12 ? 8 : 6;
    var rows = Math.max(1, Math.ceil(stage.length / perRow));
    var sScale = rows > 2 ? .62 : .8;
    stage.forEach(function (d, idx) {
      var row = Math.floor(idx / perRow), col = idx % perRow;
      var inRow = Math.min(perRow, stage.length - row * perRow);
      var spacing = Math.min(126, (bw - 90) / Math.max(1, inRow));
      var x = RFW / 2 + (col - (inRow - 1) / 2) * spacing;
      var feet = by + bh + 2 - (rows - 1 - row) * 164;
      if (rows > 1 && row === 0) x += spacing / 2;
      if (rows === 1) feet = by + bh - 16;
      rfDancer(x, feet, sScale, d, t, idx * 1.37);
    });
    if (!stage.length) {
      rctx.fillStyle = 'rgba(255,255,255,.92)'; rctx.font = '800 30px system-ui, sans-serif'; rctx.textAlign = 'center';
      rctx.fillText('Stage is empty — comment to dance!', RFW / 2, by + bh - 90);
    }
    // floor ground
    var fy = by + bh + 47;
    var fg = rctx.createLinearGradient(0, fy, 0, RFH);
    fg.addColorStop(0, '#7c2d12'); fg.addColorStop(.5, '#5b2110'); fg.addColorStop(1, '#0f3d39');
    rctx.fillStyle = fg; rctx.fillRect(0, fy, RFW, RFH - fy);
    // woven mat pattern
    rctx.save(); rctx.beginPath(); rctx.rect(0, fy, RFW, RFH - fy); rctx.clip();
    for (var m = 0; m < 12; m++) { rctx.fillStyle = m % 2 ? 'rgba(251,191,36,.07)' : 'rgba(45,212,191,.06)'; rctx.beginPath(); rctx.moveTo(m * 96 - 120, RFH); rctx.lineTo(m * 96 + 180, fy); rctx.lineTo(m * 96 + 228, fy); rctx.lineTo(m * 96 - 72, RFH); rctx.closePath(); rctx.fill(); }
    rfEll(RFW / 2, fy + 168, 430, 104, 'rgba(251,191,36,.10)');
    rctx.beginPath(); rctx.ellipse(RFW / 2, fy + 168, 430, 104, 0, 0, 6.29); rctx.lineWidth = 4; rctx.strokeStyle = 'rgba(251,191,36,.45)'; rctx.stroke();
    rctx.beginPath(); rctx.ellipse(RFW / 2, fy + 168, 330, 76, 0, 0, 6.29); rctx.strokeStyle = 'rgba(244,114,182,.4)'; rctx.stroke();
    rctx.restore();
    rctx.fillStyle = '#fde68a'; rctx.font = '900 25px system-ui, sans-serif'; rctx.textAlign = 'center';
    rctx.fillText('— THE DANCE FLOOR —', RFW / 2, fy + 30);
    // stalls + lantern poles framing floor
    rfStall(96, fy + 238, .92, 1, '#db2777', '#fef3c7', 'MANGO');
    rfStall(RFW - 96, fy + 238, .92, -1, '#0d9488', '#fef3c7', 'NOODLES');
    [196, RFW - 196].forEach(function (lx) {
      rfLine(lx, fy + 250, lx, fy + 66, 8, '#2d1a10');
      var flick = .8 + .2 * Math.sin(t * 6 + lx);
      var lg = rctx.createRadialGradient(lx, fy + 48, 4, lx, fy + 48, 66);
      lg.addColorStop(0, 'rgba(251,191,36,.85)'); lg.addColorStop(1, 'rgba(251,191,36,0)');
      rctx.globalAlpha = flick; rfCirc(lx, fy + 48, 66, lg); rctx.globalAlpha = 1;
      rfEll(lx, fy + 48, 21, 27, '#f59e0b'); rfEll(lx, fy + 48, 13, 20, '#fde68a');
      rctx.fillStyle = '#7c2d12'; rctx.fillRect(lx - 12, fy + 18, 24, 7); rctx.fillRect(lx - 12, fy + 71, 24, 7);
      rfLine(lx, fy + 78, lx, fy + 100, 4, '#db2777'); rfCirc(lx, fy + 104, 6, '#db2777');
    });
    // flower baskets + festival drums
    [252, RFW - 252].forEach(function (px2) {
      rctx.beginPath(); rctx.moveTo(px2 - 34, fy + 226); rctx.lineTo(px2 + 34, fy + 226); rctx.lineTo(px2 + 24, fy + 258); rctx.lineTo(px2 - 24, fy + 258); rctx.closePath(); rctx.fillStyle = '#92400e'; rctx.fill();
      for (var fb = 0; fb < 7; fb++) { rfCirc(px2 - 28 + fb * 9.5, fy + 220 - (fb % 2) * 9, 9, ['#f472b6', '#fbbf24', '#fff7ed'][fb % 3]); rfCirc(px2 - 28 + fb * 9.5, fy + 220 - (fb % 2) * 9, 3.4, '#db2777'); }
    });
    [332, RFW - 332].forEach(function (px3) {
      rctx.beginPath(); rctx.moveTo(px3 - 30, fy + 196); rctx.lineTo(px3 + 30, fy + 196); rctx.lineTo(px3 + 22, fy + 252); rctx.lineTo(px3 - 22, fy + 252); rctx.closePath(); rctx.fillStyle = '#be123c'; rctx.fill();
      rfEll(px3, fy + 196, 30, 10, '#fef3c7'); rfCirc(px3, fy + 224, 9, '#fbbf24');
    });
    // floor dancers
    var fPer = floor.length > 12 ? 8 : 6;
    var fRows = Math.max(1, Math.ceil(floor.length / fPer));
    floor.forEach(function (d, idx) {
      var row = Math.floor(idx / fPer), col = idx % fPer;
      var inRow = Math.min(fPer, floor.length - row * fPer);
      var spacing = Math.min(132, 640 / Math.max(1, inRow));
      var x = RFW / 2 + (col - (inRow - 1) / 2) * spacing;
      var feet = fy + 216 - (fRows - 1 - row) * 128;
      if (fRows > 1 && row === 0) x += spacing / 2;
      rfDancer(x, feet, fRows > 2 ? .66 : (floor.length <= 3 ? 1.04 : .88), d, t, idx * 2.1 + 4);
    });
    if (!floor.length && !state.grandFinale) {
      rctx.fillStyle = 'rgba(255,255,255,.85)'; rctx.font = '800 27px system-ui, sans-serif'; rctx.textAlign = 'center';
      rctx.fillText('Floor is open — comment to join!', RFW / 2, fy + 196);
    }
    // foreground crowd silhouettes (heads + raised hands)
    rctx.fillStyle = 'rgba(12,6,26,.92)';
    for (var ci = 0; ci < 11; ci++) {
      var cx2 = 36 + ci * 96 + Math.sin(t * 2.2 + ci * 1.8) * 5;
      var cy2 = RFH + 16 - Math.abs(Math.sin(t * 3 + ci)) * 12;
      rfCirc(cx2, cy2 - 34, 30, 'rgba(12,6,26,.92)');
      rctx.beginPath(); rctx.ellipse(cx2, cy2 + 26, 44, 40, 0, Math.PI, 0); rctx.fill();
      if (ci % 2 === 0) { rfLine(cx2 + 30, cy2 - 6, cx2 + 52, cy2 - 66 + Math.sin(t * 4 + ci) * 9, 13, 'rgba(12,6,26,.92)'); rfCirc(cx2 + 53, cy2 - 70 + Math.sin(t * 4 + ci) * 9, 10, 'rgba(12,6,26,.92)'); }
    }
    p19Front(t); // PASS-19
    // string lights (front layer)
    rfStringLights(26, 54, 13, t, ['#f472b6', '#fbbf24', '#2dd4bf', '#38bdf8', '#fb7185']);
    rfStringLights(96, 40, 11, t + 2, ['#fbbf24', '#fb7185', '#a78bfa', '#2dd4bf']);
    rfPills.forEach(function (pl) { rfNamePill(pl.x, pl.y, pl.text, pl.gold); });
    // spotlight cone
    if (state.spotlightName && rfPos[state.spotlightName]) {
      var p = rfPos[state.spotlightName];
      var cone = rctx.createLinearGradient(p.x, 120, p.x, p.y);
      cone.addColorStop(0, 'rgba(253,230,138,.55)'); cone.addColorStop(1, 'rgba(253,230,138,.06)');
      rctx.beginPath(); rctx.moveTo(p.x - 22, 110); rctx.lineTo(p.x + 22, 110); rctx.lineTo(p.x + 96 * p.s, p.y + 14); rctx.lineTo(p.x - 96 * p.s, p.y + 14); rctx.closePath();
      rctx.fillStyle = cone; rctx.fill();
      rfCirc(p.x, 104, 17, '#fde68a');
      rctx.fillStyle = '#92400e'; rctx.font = '900 24px system-ui, sans-serif'; rctx.textAlign = 'center';
      rctx.fillText('⭐ SPOTLIGHT ⭐', p.x, p.y - 196 * p.s);
    }
    // ambient music notes
    if (Math.random() < .16) rfParticles.push({ kind: 'note', x: 180 + Math.random() * (RFW - 360), y: by + 240, vx: (Math.random() - .5) * 26, vy: -44 - Math.random() * 30, col: ['#fde68a', '#f9a8d4', '#5eead4'][Math.floor(Math.random() * 3)], life: 2.8, t: 0, ch: Math.random() < .5 ? '♪' : '♫', sz: 30 + Math.random() * 22 });
    // particles
    var dt = 1 / 60;
    rfParticles = rfParticles.filter(function (p) { p.t += dt; return p.t < p.life; });
    rfParticles.forEach(function (p) {
      var a = 1 - p.t / p.life;
      if (p.kind === 'conf') {
        p.x += p.vx * dt + Math.sin(t * 7 + p.rot) * 1.6; p.y += p.vy * dt; p.rot += p.vr * dt;
        rctx.save(); rctx.translate(p.x, p.y); rctx.rotate(p.rot); rctx.globalAlpha = a; rctx.fillStyle = p.col; rctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); rctx.restore();
      } else if (p.kind === 'spark') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.vx *= .985;
        rctx.globalAlpha = a; rfCirc(p.x, p.y, p.r, p.col); rctx.globalAlpha = 1;
      } else if (p.kind === 'ring') {
        rctx.globalAlpha = a * .8; rctx.beginPath(); rctx.arc(p.x, p.y, 14 + p.t * 230, 0, 6.29); rctx.lineWidth = 5; rctx.strokeStyle = p.col; rctx.stroke(); rctx.globalAlpha = 1;
      } else if (p.kind === 'note') {
        p.x += p.vx * dt + Math.sin(t * 3 + p.y * .02) * 1.2; p.y += p.vy * dt;
        rctx.globalAlpha = a * .95; rctx.fillStyle = p.col; rctx.font = '900 ' + p.sz + 'px system-ui, sans-serif'; rctx.textAlign = 'center'; rctx.fillText(p.ch, p.x, p.y); rctx.globalAlpha = 1;
      }
    });
    requestAnimationFrame(rfDraw);
  }
  requestAnimationFrame(rfDraw);

  // ------------------------------------------------------------ boot
  // House dancers keep the floor moving when the room is empty.
  SETTINGS.aiDancers.forEach(function (name) {
    addDancer({ viewer: { name: name, photoUrl: '' } }, { ai: true });
  });
  renderHud(); renderDancers(); renderRequests(); renderGifters(); renderDepth();
  feed.push({ viewer: null, text: '🎡 Welcome to the Ramwong Fair! Comment to dance, request a song!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'let\'s dance!' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'song Lotus Bloom' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'song Lotus Bloom' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'Mango Sticky Rice' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Zoe', photoUrl: '' }, count: 50 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 10 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ruby', photoUrl: '' }, coins: 199 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Leo', photoUrl: '' }, coins: 999 }, delayMs: 800 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'this is so fun!' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Ivy', photoUrl: '' }, count: 25 }, delayMs: 800 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId, energy: Math.round(state.energy),
        currentSong: state.currentSong, songNumber: state.songNumber,
        songsPlayed: state.songsPlayed, celebrations: state.celebrations,
        grandFinales: state.grandFinales, grandFinale: state.grandFinale,
        celebrating: state.celebrating,
        dancers: dancerCount(), realDancers: realDancerCount(),
        onStage: stageCount(),
        requests: state.requestsOrder.map(function (k) {
          return { title: state.requests[k].title, count: state.requests[k].count };
        }),
        spotlight: state.spotlightName,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows,
        drum: D.drum, drums: D.drums, blowouts: D.blowouts,
        blowoutActive: Date.now() < D.blowoutUntil,
        lanternVotes: D.lanternVotes, garlandVotes: D.garlandVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        rains: D.rains, rainActive: !!D.umbrella,
        rainInMs: Math.max(0, D.nextRainAt - Date.now()),
        umbrella: D.umbrella ? D.umbrella.count : null,
        umbrellaWins: D.umbrellaWins, rainWins: D.rainWins,
        encore: D.encore ? D.encore.count : null, encoreSaves: D.encoreSaves,
        encoreUsed: D.encoreUsed, peakEnergy: Math.round(D.peakEnergy),
        goldPending: D.goldPending, goldClaimed: D.goldClaimed,
        shield: D.shield, shieldedLosses: D.shieldedLosses,
        garlandSaves: D.garlandSaves, lanternBoosts: D.lanternBoosts,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topRainCaller: (function () { var t = topOf(D.rainCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      state.energy = SETTINGS.energyStart;
      state.songIndex = 0;
      state.currentSong = SETTINGS.playlist[0];
      state.songEndsAt = Date.now() + armRoundMs();
      state.songsPlayed = 0;
      state.songNumber = 1;
      state.requests = {};
      state.requestsOrder = [];
      state.dancers = {};
      state.dancerOrder = [];
      state.celebrating = false;
      state.celebrations = 0;
      state.grandFinale = false;
      state.grandFinales = 0;
      state.lightIdx = 0;
      state.costumeSet = 0;
      state.totalLikes = 0;
      state.likeRemainder = 0;
      state.totalGifts = 0;
      state.totalComments = 0;
      state.totalShares = 0;
      state.totalFollows = 0;
      state.giftTotals = {};
      state.spotlightName = null;
      celebrationEl.classList.add('hidden');
      stageWrapEl.style.removeProperty('--rf-light');
      stageWrapEl.classList.remove('rf-fast');
      resetDepthAll();
      store.clear();
      SETTINGS.aiDancers.forEach(function (name) {
        addDancer({ viewer: { name: name, photoUrl: '' } }, { ai: true });
      });
      renderHud(); renderDancers(); renderRequests(); renderGifters(); renderDepth();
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
  // temple silhouette + stalls
  poly([[760,1640],[790,1540],[860,1490],[930,1540],[960,1640]],'rgba(69,10,10,.8)');
  poly([[835,1495],[860,1438],[885,1495]],'#f59e0b'); C(860,1432,9,'#fde68a');
  stall(430,1645,'#db2777','🍜'); stall(985,1645,'#0d9488','🧋');
  ground(1645,'#134e4a','#052e2b','rgba(251,191,36,.28)');
  for(var i=0;i<5;i++){E(360+i*165,1745+(i%2)*70,78,20,i%2?'rgba(219,39,119,.5)':'rgba(245,158,11,.5)');}
  stringLights(315,1450,1065,1450,13,t,['#fbbf24','#f472b6','#2dd4bf','#fef3c7']);
  lantern(380,1545,t,'#f59e0b'); lantern(1010,1535,t+1,'#ec4899'); lantern(650,1515,t+2,'#14b8a6');
  dancer(585,1815,1,'#db2777',t); dancer(730,1828,.88,'#0d9488',t+2); dancer(465,1838,.78,'#f59e0b',t+4);
  garlandBasket(855,1815);
  sign(185,1621,310,66,'🌺 RAMWONG FAIR','#7e22ce','#fef3c7'); // PASS-22 clear-zone sign, drawn last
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
    R(cx-w/2-9,cy-h/2-9,w+18,h+18,20,'rgba(0,0,0,.62)');R(cx-w/2,cy-h/2,w,h,14,bg);x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=5;x.beginPath();x.roundRect(cx-w/2+5,cy-h/2+5,w-10,h-10,10);x.stroke();T(txt,cx,cy+2,Math.min(34,w/Math.max(6,txt.length)*1.55),fg);}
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
