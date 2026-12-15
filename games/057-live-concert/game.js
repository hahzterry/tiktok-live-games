/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Live Concert — viewers join the crowd in front of the stage, dance and
   jump on the beat, crowd surf, and light up the show with gifts. A hype
   meter rises with chat activity; songs play in sets, the top contributor
   of each song/set is crowned, and high hype at set end triggers an encore. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '057-live-concert',
    surfWord: 'surf',          // exact comment keyword for a crowd-surf request
    fanCap: 40,                // on-screen fans; the rest stay in the crowd list
    playlist: ['Neon Skyline', 'Midnight Static', 'Golden Hour Drive',
               'Electric Hearts', 'Paper Moon Parade', 'Ultraviolet'],
    songLengthMs: 4000,        // TEST-FRIENDLY so the harness sees songs end,
                               // a set finish and an encore; real stream: 150000
                               // (2.5 min per song, prompt suggests 2-3 min)
    songsPerSet: 3,            // prompt: 3-4 songs per set, then encore check
    encoreThreshold: 60,       // hype % needed at set end for an encore song
    bannerMs: 2600,            // fan-of-the-song / encore banner length
    hypeStart: 35,             // hype % at doors-open
    hypeFloor: 20,             // hype never decays below this (empty room)
    hypeDecayPerSec: 0.25,     // hype % lost per second without activity
    likesPerHypePercent: 25,   // every 25 likes = +1% hype (prompt suggestion)
    shareHype: 5,              // +5% hype per share (prompt suggestion)
    followHype: 3,             // +3% hype per follow (front-row wristband)
    commentHype: 0.2,          // small hype drip per comment
    // Gift -> show moment mapping (prompt suggestion, editable):
    giftHype: { small: 2, medium: 5, large: 10, veryLarge: 25 },
    veryLargeCoins: 1000,      // >= this many coins = very large (light show)
    surfDurationMs: 3600,      // one crowd surf crossing the crowd
    surfPerViewerPerSong: 1,   // surf requests rate-limited per viewer per song
    // Contribution points (decide fan of the song / fan of the set):
    commentPoints: 2,
    commentCooldownMs: 5000,
    likesPerPoint: 25,
    sharePoints: 10,
    followPoints: 10,
    giftCoinsPerPoint: 1,      // 1 coin = 1 contribution point
    showLevels: [              // hype milestones level the show up
      { min: 0, name: 'Warm-Up', icon: '🌙' },
      { min: 40, name: 'Lights Up', icon: '💡' },
      { min: 60, name: 'Confetti Cannons', icon: '🎊' },
      { min: 80, name: 'Pyrotechnics', icon: '🎆' },
      { min: 95, name: 'FULL SEND', icon: '🔥' }
    ],
    aiFans: ['Nova 🤖', 'Beat 🤖', 'Echo 🤖', 'Lyric 🤖', 'Tempo 🤖', 'Vinyl 🤖'],
                               // house fans keep the crowd moving when empty
    leaderboardRows: 5,
    saveIntervalMs: 30000
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshState() {
    return {
      fans: {}, fanOrder: [],       // name -> {viewer, frontRow, wristband,
                                    //   phoneLight, spotlitUntil, ai, joinedAt}
      hype: SETTINGS.hypeStart,
      setNumber: 1, songInSet: 1, songIndex: 0, encore: false,
      songEndsAt: Date.now() + armRoundMs(),
      songPoints: {}, setPoints: {}, firstPointAt: {},
      fanOfSong: null, fanOfSet: null, encores: 0, songsPlayed: 0,
      surfQueue: [], surfing: null, surfEndsAt: 0, surfsDone: 0,
      surfRequestsThisSong: {},     // name -> count this song
      bannerUntil: 0,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalCoins: 0,
      likeRemainder: 0, likePointRemainder: {}
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var queueFx = TikLive.createQueue({ minGapMs: 250 });
  var cooldowns = TikLive.createCooldowns();
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var hypeBar = TikLive.progressBar('HYPE');

  var hypeEl = document.getElementById('lc-hype');
  var songNumEl = document.getElementById('lc-song-num');
  var crowdEl = document.getElementById('lc-crowd');
  var surfQEl = document.getElementById('lc-surf-q');
  var showLevelEl = document.getElementById('lc-show-level');
  var venueEl = document.getElementById('lc-venue');
  var ledSongEl = document.getElementById('lc-led-song');
  var ledSubEl = document.getElementById('lc-led-sub');
  var crowdFloorEl = document.getElementById('lc-crowd-floor');
  var surferEl = document.getElementById('lc-surfer');
  var bannerEl = document.getElementById('lc-banner');
  var fxEl = document.getElementById('lc-fx');
  var fanSongEl = document.getElementById('lc-fan-song');
  var rosterEl = document.getElementById('lc-roster');
  document.getElementById('lc-hype-bar').appendChild(hypeBar.root);
  document.getElementById('lc-feed').appendChild(feed.root);
  document.getElementById('lc-leaderboard').appendChild(board.root);

  var likeMeter = TikLive.createLikeMeter(800, function (batch) {
    state.likeRemainder += batch;
    var gain = Math.floor(state.likeRemainder / SETTINGS.likesPerHypePercent);
    if (gain > 0) {
      state.likeRemainder -= gain * SETTINGS.likesPerHypePercent;
      addHype(gain, 'likes');
    }
    renderHud();
  });

  // ------------------------------------------------------------ helpers
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function realFans() {
    return state.fanOrder.filter(function (n) { return state.fans[n] && !state.fans[n].ai; });
  }
  function songTitle() {
    return SETTINGS.playlist[state.songIndex % SETTINGS.playlist.length];
  }
  function showLevelFor(hype) {
    var lvl = SETTINGS.showLevels[0];
    SETTINGS.showLevels.forEach(function (l) { if (hype >= l.min) lvl = l; });
    return lvl;
  }
  function addFan(ev, opts) {
    opts = opts || {};
    var name = ev.viewer.name;
    var f = state.fans[name];
    if (f) {
      if (opts.frontRow) { f.frontRow = true; f.wristband = true; }
      return f;
    }
    f = {
      viewer: viewerObj(ev), frontRow: !!opts.frontRow,
      wristband: !!opts.frontRow, phoneLight: false,
      spotlitUntil: 0, ai: !!opts.ai, joinedAt: Date.now()
    };
    state.fans[name] = f;
    state.fanOrder.push(name);
    renderCrowd(); renderRoster(); renderHud();
    return f;
  }
  function addHype(n, reason) {
    var before = showLevelFor(state.hype).name;
    state.hype = Math.max(SETTINGS.hypeFloor, Math.min(100, state.hype + n));
    var after = showLevelFor(state.hype);
    if (after.name !== before && n > 0) {
      feed.push({ viewer: null, text: after.icon + ' SHOW LEVEL UP: ' + after.name + '! Hype ' + Math.round(state.hype) + '%' });
      burst(['🎊', '✨', '🎉'], 8);
      TikLive.audio.pop();
    }
    renderHud();
  }
  function addPoints(name, n) {
    if (!state.fans[name] || state.fans[name].ai || n <= 0) return;
    if (!state.firstPointAt[name]) state.firstPointAt[name] = Date.now();
    state.songPoints[name] = (state.songPoints[name] || 0) + n;
    state.setPoints[name] = (state.setPoints[name] || 0) + n;
    renderLeaderboard();
  }
  function topContributor(points) {
    // Highest points; ties go to the earlier top contributor (prompt rule).
    var best = null;
    Object.keys(points).forEach(function (name) {
      if (!best || points[name] > points[best] ||
          (points[name] === points[best] &&
           (state.firstPointAt[name] || 0) < (state.firstPointAt[best] || 0))) {
        best = name;
      }
    });
    return best ? { name: best, points: points[best] } : null;
  }
  function burst(icons, n) {
    if (typeof lcFxHook === 'function') lcFxHook(icons, n);
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'lc-burst';
          s.textContent = icons[i % icons.length];
          s.style.left = (6 + Math.random() * 86) + '%';
          s.style.top = (4 + Math.random() * 55) + '%';
          s.style.fontSize = (40 + Math.random() * 46) + 'px';
          fxEl.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1600);
        }, i * 130);
      })(i);
    }
  }
  function showBanner(emoji, title, sub) {
    document.getElementById('lc-banner-emoji').textContent = emoji;
    document.getElementById('lc-banner-title').textContent = title;
    document.getElementById('lc-banner-sub').textContent = sub;
    bannerEl.classList.remove('hidden');
    state.bannerUntil = Date.now() + SETTINGS.bannerMs;
  }
  function requestSurf(name, why) {
    var used = state.surfRequestsThisSong[name] || 0;
    if (used >= SETTINGS.surfPerViewerPerSong && why === 'comment') {
      feed.push({ viewer: state.fans[name] ? state.fans[name].viewer : null,
        text: '🏄 already surfed/requested this song — one per fan per song!' });
      return false;
    }
    if (state.surfing === name || state.surfQueue.indexOf(name) !== -1) return false;
    state.surfRequestsThisSong[name] = used + 1;
    state.surfQueue.push(name);
    feed.push({ viewer: state.fans[name] ? state.fans[name].viewer : null,
      text: '🏄 joins the crowd-surf queue (#' + state.surfQueue.length + ')!' });
    renderHud();
    return true;
  }
  function startNextSurf() {
    if (state.surfing || !state.surfQueue.length) return;
    var name = state.surfQueue.shift();
    state.surfing = name;
    state.surfEndsAt = Date.now() + SETTINGS.surfDurationMs;
    var f = state.fans[name];
    document.getElementById('lc-surfer-avatar').innerHTML =
      TikLive.avatarHTML(f ? f.viewer : TikLive.viewerFrom(name), 110);
    document.getElementById('lc-surfer-name').textContent = '🏄 ' + name + ' IS CROWD SURFING! 🙌';
    // Restart the crossing animation for each surfer.
    surferEl.classList.add('hidden');
    void surferEl.offsetWidth;
    surferEl.classList.remove('hidden');
    feed.push({ viewer: f ? f.viewer : null, text: '🙌🏄 CROWD SURF! The crowd roars!' });
    burst(['🙌', '✨', '🎊'], 7);
    TikLive.audio.fanfare();
    renderHud();
  }
  function endSong() {
    state.songsPlayed++;
    var top = topContributor(state.songPoints);
    if (top) {
      state.fanOfSong = { name: top.name, points: top.points, song: songTitle() };
      showBanner('🌟', 'FAN OF THE SONG',
        top.name + ' (' + top.points + ' pts) ruled "' + songTitle() + '"!');
      feed.push({ viewer: state.fans[top.name] ? state.fans[top.name].viewer : null,
        text: '🌟 FAN OF THE SONG: ' + top.name + ' (' + top.points + ' pts)!' });
      TikLive.audio.fanfare();
    }
    state.songPoints = {};
    state.surfRequestsThisSong = {};
    state.songIndex++;

    if (state.encore) {
      // Encore finished: crown fan of the set, start a fresh set.
      crownFanOfSet();
      state.encore = false;
      rearmLift();
      state.setNumber++;
      state.songInSet = 1;
      state.setPoints = {};
    } else if (state.songInSet >= SETTINGS.songsPerSet) {
      if (state.hype >= SETTINGS.encoreThreshold) {
        state.encore = true;
        state.encores++;
        showBanner('🔥', 'ENCORE!',
          'Hype ' + Math.round(state.hype) + '% — the band comes back for one more!');
        feed.push({ viewer: null, text: '🔥 ENCORE! Hype ' + Math.round(state.hype) + '% ≥ ' + SETTINGS.encoreThreshold + '% — one more song!' });
        burst(['🎆', '🎇', '✨'], 10);
        TikLive.audio.fanfare();
      } else {
        crownFanOfSet();
        rearmLift();
        feed.push({ viewer: null, text: '🎵 Set over — hype ' + Math.round(state.hype) + '% was under the ' + SETTINGS.encoreThreshold + '% encore line. Next set!' });
        state.setNumber++;
        state.songInSet = 1;
        state.setPoints = {};
      }
    } else {
      state.songInSet++;
    }
    state.songEndsAt = Date.now() + armRoundMs();
    renderAll();
    save();
  }
  function crownFanOfSet() {
    var top = topContributor(state.setPoints);
    if (!top) return;
    state.fanOfSet = { name: top.name, points: top.points, set: state.setNumber };
    feed.push({ viewer: state.fans[top.name] ? state.fans[top.name].viewer : null,
      text: '👑 FAN OF THE SET #' + state.setNumber + ': ' + top.name + ' (' + top.points + ' pts)!' });
  }
  function save() {
    store.save({
      hype: state.hype, setNumber: state.setNumber, encores: state.encores,
      songsPlayed: state.songsPlayed, surfsDone: state.surfsDone,
      fanOfSong: state.fanOfSong, fanOfSet: state.fanOfSet,
      totalLikes: state.totalLikes, totalGifts: state.totalGifts,
      totalCoins: state.totalCoins,
      fans: realFans().map(function (n) {
        return { name: n, frontRow: state.fans[n].frontRow, setPoints: state.setPoints[n] || 0 };
      })
    });
  }
  function restore() {
    var saved = store.load();
    if (!saved || !Array.isArray(saved.fans)) return;
    saved.fans.forEach(function (sf) {
      addFan({ viewer: { name: sf.name, photoUrl: '' } }, { frontRow: sf.frontRow });
      if (sf.setPoints) state.setPoints[sf.name] = sf.setPoints;
    });
    state.hype = Math.max(SETTINGS.hypeFloor, Math.min(100, saved.hype || SETTINGS.hypeStart));
    state.setNumber = saved.setNumber || 1;
    state.encores = saved.encores || 0;
    state.songsPlayed = saved.songsPlayed || 0;
    state.surfsDone = saved.surfsDone || 0;
    state.fanOfSong = saved.fanOfSong || null;
    state.fanOfSet = saved.fanOfSet || null;
    state.totalLikes = saved.totalLikes || 0;
    state.totalGifts = saved.totalGifts || 0;
    state.totalCoins = saved.totalCoins || 0;
    if (saved.fans.length) {
      feed.push({ viewer: null, text: '🎸 Concert restored — set #' + state.setNumber + ', crowd of ' + saved.fans.length + ' back in!' });
    }
  }

  // ------------------------------------------------------------ rendering
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }
  function renderHud() {
    hypeEl.textContent = Math.round(state.hype) + '%';
    hypeBar.set(Math.round(state.hype), 100);
    songNumEl.textContent = state.encore ? 'ENCORE' : state.songInSet + ' / ' + SETTINGS.songsPerSet;
    crowdEl.textContent = String(state.fanOrder.length);
    surfQEl.textContent = String(state.surfQueue.length + (state.surfing ? 1 : 0));
    var lvl = showLevelFor(state.hype);
    showLevelEl.textContent = lvl.icon + ' Show level: ' + lvl.name +
      ' · encore at ' + SETTINGS.encoreThreshold + '% hype';
    venueEl.classList.toggle('lvl-high', state.hype >= 60);
    ledSongEl.textContent = (state.encore ? '🔥 ENCORE: ' : '🎵 ') + songTitle();
    ledSubEl.textContent = 'Set ' + state.setNumber +
      (state.encore ? ' · ENCORE' : ' · Song ' + state.songInSet + ' of ' + SETTINGS.songsPerSet) +
      ' · ' + fmtClock(state.songEndsAt - Date.now()) + ' left';
    fanSongEl.textContent = state.fanOfSong
      ? state.fanOfSong.name + ' (' + state.fanOfSong.points + ' pts, "' + state.fanOfSong.song + '")' +
        (state.fanOfSet ? ' · 👑 Fan of set #' + state.fanOfSet.set + ': ' + state.fanOfSet.name : '')
      : '— not crowned yet —';
  }
  function renderCrowd() {
    // Front-row (followers) first, then join order; cap on-screen fans.
    var ordered = state.fanOrder.slice().sort(function (a, b) {
      var fa = state.fans[a], fb = state.fans[b];
      if (fa.frontRow !== fb.frontRow) return fa.frontRow ? -1 : 1;
      return fa.joinedAt - fb.joinedAt;
    });
    var shown = ordered.slice(0, SETTINGS.fanCap);
    var now = Date.now();
    crowdFloorEl.innerHTML = shown.map(function (n, i) {
      var f = state.fans[n];
      var badge = f.spotlitUntil > now ? '🔦 SPOTLIGHT'
        : f.phoneLight ? '📱✨'
        : f.wristband ? '🌈 wristband'
        : f.ai ? '🤖 house fan' : '🙌';
      var cls = 'lc-fan' + (f.frontRow ? ' front-row' : '') +
        (f.spotlitUntil > now ? ' spotlit' : '');
      return '<span class="' + cls + '" style="animation-delay:' + ((i % 8) * 0.07) + 's">' +
        TikLive.avatarHTML(f.viewer, 56) +
        '<span class="lc-fan-name">' + TikLive.escapeHtml(n) + '</span>' +
        '<span class="lc-fan-badge">' + badge + '</span></span>';
    }).join('') || '<span class="lc-empty">The floor is empty — comment to join the crowd!</span>';
  }
  function renderLeaderboard() {
    var rows = Object.keys(state.setPoints)
      .sort(function (a, b) {
        if (state.setPoints[b] !== state.setPoints[a]) return state.setPoints[b] - state.setPoints[a];
        return (state.firstPointAt[a] || 0) - (state.firstPointAt[b] || 0);
      })
      .slice(0, SETTINGS.leaderboardRows)
      .map(function (n) {
        var f = state.fans[n];
        return { name: n, photoUrl: f ? f.viewer.photoUrl || '' : '',
                 value: state.setPoints[n], color: TikLive.colorFor(n) };
      });
    board.render(rows);
  }
  function renderRoster() {
    var all = state.fanOrder.map(function (n) {
      var f = state.fans[n];
      return (f.frontRow ? '🌟' : '🎧') + ' ' + n;
    });
    rosterEl.textContent = all.length
      ? all.slice(0, 14).join(' • ') + (all.length > 14 ? '  (+' + (all.length - 14) + ' more in the crowd)' : '')
      : 'No fans yet — comment to join the crowd!';
  }
  function renderAll() { renderHud(); renderCrowd(); renderLeaderboard(); renderRoster(); }


  /* ---- DEPTH PASS (bespoke live concert): AMP charge — SOLO calls for a
     guitar solo (+6 amp, 5s per-viewer, joins the crowd) and normal
     comments/likes/gifts/shares/follows also charge it; at 60-99 SOLO
     unleashes the solo (+8% hype, +15 contribution pts, caller spotlit),
     at 100 unspent the amps FEEDBACK (-6% hype). BALLAD vs ANTHEM vote,
     first to 3, switchable, 45s (ballad: share/follow +5 bonus pts;
     anthem: gifts +10 bonus pts). Periodic rain shower (also chat-spotted
     RAIN once 3+ real fans are in) vs UMBRELLA x3 distinct in 8s
     (+10 amp) or the rain costs -6% hype and douses every phone light.
     LIFT x3 comeback: once 6+ real fans stand, the back 3 real fans are
     lifted to the front row with wristbands (+4% hype), once per set.
     A GOLDEN PICK to claim (PICK: front row + wristband + spotlight +
     shield vs the next feedback/rain penalty) every 5 gifts. Pit Crew XP
     ranks persisted in localStorage. Depth words exact-match only, so
     "solo please" stays a normal comment; SURF is untouched. ---- */
  var CREW_KEY = TikLive.roomKey('057-live-concert-pit-crew');
  var D = { amp: 0, solos: 0, feedbacks: 0, feedbackUntil: 0,
    balladVotes: 0, anthemVotes: 0, mode: null, modeUntil: 0, voters: {},
    rains: 0, lastRainAt: 0, hazardUntil: 0, umbrella: null, umbrellaWins: 0, rainWins: 0,
    nextRainAt: Date.now() + 50000, rainCallers: {},
    lift: null, liftWins: 0, liftUsed: false,
    goldenPending: 0, pickClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, soloAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['New Fan', 'Lightstick Regular', 'Front-Row Faithful', 'Crowd-Surf Captain', 'Legend of the Pit'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the Pit Crew!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null }; }
    return best;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '✨ The golden pick shields the show from the ' + reason + ' — the band plays on!' });
    renderDepth();
    return true;
  }
  function addAmp(n) {
    if (n <= 0) return;
    if (D.amp + n >= 100) {
      D.amp = 0; D.feedbacks++; D.feedbackUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🔊 The amp charge hit 100 unspent — FEEDBACK squeal over the venue!' });
      if (!consumeShield('feedback squeal')) {
        addHype(-6, 'feedback');
        feed.push({ viewer: null, text: '🙉 Hands over ears — hype -6% while the sound crew kills the squeal.' });
      }
    } else D.amp += n;
    renderDepth();
  }
  function checkLift() {
    if (D.lift || D.liftUsed || realFans().length < 6) return;
    D.lift = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '🙌 The back rows can barely see — chat: LIFT x3 to lift the last 3 fans to the front row!' });
    renderDepth();
  }
  function rearmLift() { // depth: LIFT comeback re-arms each new set
    if (typeof D === 'undefined' || !D) return;
    D.lift = null; D.liftUsed = false;
  }
  function startRain(caller) {
    var now = Date.now();
    D.lastRainAt = now; D.hazardUntil = now + 8000; D.rains++;
    D.nextRainAt = now + 60000;
    D.umbrella = { by: {}, count: 0 };
    if (caller) D.rainCallers[caller] = (D.rainCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🌧️ A rain shower sweeps the venue' + (caller ? ' (spotted by ' + caller + ')' : '') +
      ' — chat: UMBRELLA x3 in 8s or the phone lights go out!' });
    renderDepth();
  }
  function resetDepthAll() {
    D.amp = 0; D.solos = 0; D.feedbacks = 0; D.feedbackUntil = 0;
    D.balladVotes = 0; D.anthemVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.rains = 0; D.lastRainAt = 0; D.hazardUntil = 0; D.umbrella = null;
    D.umbrellaWins = 0; D.rainWins = 0; D.nextRainAt = Date.now() + 50000; D.rainCallers = {};
    D.lift = null; D.liftWins = 0; D.liftUsed = false;
    D.goldenPending = 0; D.pickClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0; D.chargeAt = {}; D.soloAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { amp: document.getElementById('d-amp'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.feedbackUntil) set(dEls.amp, '🔊 FEEDBACK!', 'd-bad');
    else set(dEls.amp, D.amp >= 60 ? '🎸 SOLO ' + D.amp + '!' : '🎸 amp ' + D.amp + '/60',
      D.amp >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🕯️BALLAD ' + D.balladVotes + '·📣ANTHEM ' + D.anthemVotes +
      (D.mode === 'ballad' ? ' 🕯️' : D.mode === 'anthem' ? ' 📣' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '☔ UMBRELLA ' + (D.umbrella ? D.umbrella.count : 0) + '/3', 'd-bad');
    else if (D.lift) set(dEls.context, '🙌 LIFT ' + D.lift.count + '/3!', 'd-ready');
    else if (D.goldenPending > 0) set(dEls.context, '✨ PICK ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '✨ golden pick shield up', 'd-ready');
    else set(dEls.context, '✨ pick ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Pit Crew XP', '');
  }
  // Depth words are exact-match only ("solo please" stays a normal comment).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (word === 'SOLO') {
      if (D.amp >= 60) {
        D.amp = 0; D.solos++; awardXP(ev.viewer, 10);
        var sf = addFan(ev); sf.spotlitUntil = Date.now() + 6000;
        addPoints(name, 15);
        addHype(8, 'solo');
        feed.push({ viewer: ev.viewer, text: '🎸 SOLO! The guitarist shreds for ' + name + ' — +8% hype, +15 pts, spotlight on!' });
        burst(['🎸', '🎆', '✨'], 10);
        TikLive.audio.fanfare();
        renderCrowd(); checkLift();
      } else if (Date.now() - (D.soloAt[name] || 0) >= 5000) {
        D.soloAt[name] = Date.now();
        addFan(ev);
        feed.push({ viewer: ev.viewer, text: '🎸 calls for a solo — amp charge ' + (D.amp + 6) + '/60 (SOLO shreds at 60-99).' });
        addAmp(6);
        checkLift();
      }
    } else if (word === 'BALLAD' || word === 'ANTHEM') {
      var side = word === 'BALLAD' ? 'ballad' : 'anthem';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'ballad') D.balladVotes--; else if (prev === 'anthem') D.anthemVotes--;
        D.voters[name] = side;
        if (side === 'ballad') D.balladVotes++; else D.anthemVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'ballad' ? '🕯️ BALLAD' : '📣 ANTHEM') +
          ' — BALLAD ' + D.balladVotes + ' · ANTHEM ' + D.anthemVotes + ' (first to 3 sets the next vibe).' });
        if (D.balladVotes >= 3 || D.anthemVotes >= 3) {
          D.mode = D.balladVotes >= 3 ? 'ballad' : 'anthem';
          D.modeUntil = Date.now() + 45000;
          D.balladVotes = 0; D.anthemVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'ballad'
            ? '🕯️ BALLAD for 45s — phone lights up: share/follow earn +5 bonus pts.'
            : '📣 ANTHEM for 45s — sing it loud: gifts earn +10 bonus pts.' });
          burst(D.mode === 'ballad' ? ['🕯️', '📱', '✨'] : ['📣', '🎊', '🔥'], 8);
        }
      }
    } else if (word === 'RAIN') {
      if (realFans().length < 3)
        feed.push({ viewer: ev.viewer, text: '🌤️ the sky is clear — gather 3 real fans first.' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastRainAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🌤️ the shower has passed — the sky settles.' });
      else startRain(name);
    } else if (word === 'UMBRELLA') {
      if (Date.now() < D.hazardUntil && D.umbrella && !D.umbrella.by[name]) {
        D.umbrella.by[name] = 1; D.umbrella.count++;
        awardXP(ev.viewer, 5);
        if (D.umbrella.count >= 3) {
          D.hazardUntil = 0; D.umbrella = null; D.umbrellaWins++;
          feed.push({ viewer: null, text: '☔ UMBRELLA — a canopy over the crowd, the shower passes, +10 amp charge.' });
          addAmp(10);
        } else feed.push({ viewer: ev.viewer, text: '☔ UMBRELLA ' + D.umbrella.count + '/3 — cover the crowd!' });
      }
    } else if (word === 'LIFT') {
      if (D.lift && !D.lift.by[name]) {
        D.lift.by[name] = 1; D.lift.count++;
        awardXP(ev.viewer, 10);
        if (D.lift.count >= 3) {
          D.lift = null; D.liftUsed = true; D.liftWins++;
          var back = realFans().slice(-3);
          back.forEach(function (n) { state.fans[n].frontRow = true; state.fans[n].wristband = true; });
          addHype(4, 'lift');
          feed.push({ viewer: null, text: '🙌 LIFT — ' + back.join(', ') +
            ' are lifted from the back rows to the front row, wristbands glowing, +4% hype!' });
          burst(['🙌', '🌈', '✨'], 8);
          renderCrowd(); renderRoster();
        } else feed.push({ viewer: ev.viewer, text: '🙌 LIFT ' + D.lift.count + '/3 — lift them up!' });
      }
    } else if (word === 'PICK') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.pickClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var pf = addFan(ev, { frontRow: true }); pf.spotlitUntil = Date.now() + 6000;
        feed.push({ viewer: null, text: '✨ ' + name + ' catches the GOLDEN PICK — front row, spotlight, and it shields the show from the next feedback or rain.' });
        burst(['✨', '🎸', '🌈'], 8);
        renderCrowd(); renderRoster(); renderHud();
        checkLift();
      }
    }
    renderDepth(); renderHud(); save();
  }

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (['SOLO', 'BALLAD', 'ANTHEM', 'RAIN', 'UMBRELLA', 'LIFT', 'PICK'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); return;
    }
    var name = ev.viewer.name;
    var isNew = !state.fans[name];
    var f = addFan(ev);
    if (isNew) {
      feed.push({ viewer: ev.viewer, text: '🎧 joined the crowd!' });
      TikLive.audio.pop();
    }
    addHype(SETTINGS.commentHype, 'comment');
    var words = String(ev.text || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (words.indexOf(SETTINGS.surfWord) !== -1) requestSurf(name, 'comment');
    if (cooldowns.check('comment:' + name, SETTINGS.commentCooldownMs)) {
      addPoints(name, SETTINGS.commentPoints);
    }
    if (Date.now() - (D.chargeAt[name] || 0) >= 5000) {
      D.chargeAt[name] = Date.now(); awardXP(ev.viewer, 1); addAmp(3); // depth: comments charge the amp
    }
    checkLift(); renderDepth();
    renderCrowd(); renderHud(); save();
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    likeMeter.add(n);
    addAmp(Math.min(10, Math.floor(n / 20))); // depth: likes charge the amp
    var name = ev.viewer.name;
    if (state.fans[name] && !state.fans[name].ai) {
      state.likePointRemainder[name] = (state.likePointRemainder[name] || 0) + n;
      var gain = Math.floor(state.likePointRemainder[name] / SETTINGS.likesPerPoint);
      if (gain > 0) {
        state.likePointRemainder[name] -= gain * SETTINGS.likesPerPoint;
        addPoints(name, gain);
      }
    }
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    state.totalCoins += ev.coins;
    addFan(ev);
    queueFx.push({
      run: function () {
        var name = ev.viewer.name;
        var f = state.fans[name];
        { // depth: gifts charge the amp, earn XP, drop golden picks
          var dtier = TikLive.tier(ev.coins);
          if (dtier === 'large') { awardXP(ev.viewer, 20); addAmp(14); }
          else if (dtier === 'medium') { awardXP(ev.viewer, 8); addAmp(10); }
          else { awardXP(ev.viewer, 5); addAmp(6); }
          D.giftsSeen++;
          if (D.giftsSeen % 5 === 0 && D.goldenPending < 3) {
            D.goldenPending++;
            feed.push({ viewer: null, text: '✨ Every 5th gift, the guitarist flicks a GOLDEN PICK into the crowd — first PICK catches it (front row + shield).' });
          }
          if (D.mode === 'anthem') addPoints(name, 10); // depth: anthem gift bonus
          renderDepth();
        }
        var veryLarge = ev.coins >= SETTINGS.veryLargeCoins;
        var tier = veryLarge ? 'veryLarge' : TikLive.tier(ev.coins);
        addPoints(name, Math.max(1, Math.round(ev.coins * SETTINGS.giftCoinsPerPoint)));
        addHype(SETTINGS.giftHype[tier], 'gift');
        if (tier === 'small') {
          if (f) f.phoneLight = true;
          feed.push({ viewer: ev.viewer, text: '🎁 phone light up! 📱✨ +' + SETTINGS.giftHype.small + '% hype' });
          burst(['📱', '✨'], 5);
          TikLive.audio.pop();
        } else if (tier === 'medium') {
          if (f) f.spotlitUntil = Date.now() + 6000;
          feed.push({ viewer: ev.viewer, text: '🎁🔦 SPOTLIGHT + confetti! +' + SETTINGS.giftHype.medium + '% hype' });
          burst(['🎊', '🎉', '✨'], 9);
          TikLive.audio.chaChing();
        } else if (tier === 'large') {
          feed.push({ viewer: ev.viewer, text: '🎁🎆 PYRO + a crowd surf! +' + SETTINGS.giftHype.large + '% hype' });
          burst(['🎆', '🎇', '🔥'], 11);
          TikLive.audio.thud();
          requestSurf(name, 'gift');
        } else {
          feed.push({ viewer: ev.viewer, text: '🎁🌈 FULL STAGE LIGHT SHOW! +' + SETTINGS.giftHype.veryLarge + '% hype!' });
          burst(['🌈', '🎆', '🎇', '✨', '🎊'], 14);
          TikLive.audio.fanfare();
          requestSurf(name, 'gift');
        }
        checkLift(); renderDepth();
        renderCrowd(); renderHud(); save();
      }
    });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    addFan(ev);
    addHype(SETTINGS.shareHype, 'share');
    addPoints(ev.viewer.name, SETTINGS.sharePoints);
    awardXP(ev.viewer, 3); addAmp(5); // depth: shares charge the amp
    if (D.mode === 'ballad') addPoints(ev.viewer.name, 5); // depth: ballad bonus
    feed.push({ viewer: ev.viewer, text: '🔁 shared the concert! +' + SETTINGS.shareHype + '% hype!' });
    burst(['🔁', '✨'], 5);
    TikLive.audio.pop();
    checkLift(); renderDepth();
    renderHud(); save();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    var isNew = !state.fans[ev.viewer.name];
    addFan(ev, { frontRow: true });
    addHype(SETTINGS.followHype, 'follow');
    addPoints(ev.viewer.name, SETTINGS.followPoints);
    awardXP(ev.viewer, 5); addAmp(5); // depth: follows charge the amp
    if (D.mode === 'ballad') addPoints(ev.viewer.name, 5); // depth: ballad bonus
    feed.push({ viewer: ev.viewer, text: isNew
      ? '➕ followed — front row with a glowing wristband! 🌈'
      : '➕ followed — moved to the front row! 🌈' });
    TikLive.audio.pop();
    checkLift(); renderDepth();
    renderCrowd(); renderHud(); save();
  });
  TikLive.on('join', function (ev) {
    addFan(ev); // walks into the crowd at the back (cosmetic)
    feed.push({ viewer: ev.viewer, text: 'walked in at the back of the crowd 🎧' });
    checkLift(); renderDepth();
    renderHud();
  });

  // ------------------------------------------------------------ loop
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    if (!TikLive.isConnected()) { lastTick = now; return; } // frozen while offline
    var dtSec = (now - lastTick) / 1000;
    lastTick = now;
    if (state.hype > SETTINGS.hypeFloor) {
      state.hype = Math.max(SETTINGS.hypeFloor, state.hype - SETTINGS.hypeDecayPerSec * dtSec);
    }
    if (state.bannerUntil && now >= state.bannerUntil) {
      bannerEl.classList.add('hidden');
      state.bannerUntil = 0;
    }
    if (state.surfing && now >= state.surfEndsAt) {
      state.surfing = null;
      state.surfsDone++;
      surferEl.classList.add('hidden');
      renderHud();
    }
    startNextSurf();
    // depth: periodic rain, hazard expiry, vibe expiry, lift watch
    if (realFans().length >= 3 && now >= D.nextRainAt &&
        now >= D.hazardUntil && now - D.lastRainAt >= 20000) startRain(null);
    if (D.umbrella && now >= D.hazardUntil) {
      D.umbrella = null; D.rainWins++;
      feed.push({ viewer: null, text: '🌧️ The rain soaks the crowd — hype -6%, phone lights doused.' });
      if (!consumeShield('rain shower')) {
        addHype(-6, 'rain');
        state.fanOrder.forEach(function (n) { state.fans[n].phoneLight = false; });
        renderCrowd();
      }
      save();
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkLift();
    renderDepth();
    if (now >= state.songEndsAt) endSong();
    renderHud();
  }, 250);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);
  // Spotlight badges expire — refresh the crowd periodically.
  setInterval(function () { renderCrowd(); }, 3000);

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state, never mutates mechanics.
  var lcFxHook = null;
  var lcCanvas = document.getElementById('lc-canvas');
  var lctx = lcCanvas.getContext('2d');
  var LCW = 1032, LCH = 1000;
  var lcParticles = [], lcPills = [], lcPos = {}, lcImgCache = {};
  var lcLastFw = 0, lcLastConf = 0, lcLastNote = 0;
  function lcHash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
  function lcPick(a, h, sh) { return a[(h >>> (sh || 0)) % a.length]; }
  function lcRR(x, y, w, h, r) { lctx.beginPath(); lctx.moveTo(x + r, y); lctx.arcTo(x + w, y, x + w, y + h, r); lctx.arcTo(x + w, y + h, x, y + h, r); lctx.arcTo(x, y + h, x, y, r); lctx.arcTo(x, y, x + w, y, r); lctx.closePath(); }
  function lcCirc(x, y, r, f) { lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fillStyle = f; lctx.fill(); }
  function lcEll(x, y, rx, ry, f) { lctx.beginPath(); lctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); lctx.fillStyle = f; lctx.fill(); }
  function lcLine(x1, y1, x2, y2, w, c) { lctx.beginPath(); lctx.moveTo(x1, y1); lctx.lineTo(x2, y2); lctx.lineWidth = w; lctx.strokeStyle = c; lctx.lineCap = 'round'; lctx.stroke(); }
  function lcPhoto(url) {
    if (!url) return null;
    if (!lcImgCache[url]) { var im = new Image(); im.src = url; lcImgCache[url] = im; }
    var i2 = lcImgCache[url];
    return (i2.complete && i2.naturalWidth > 0) ? i2 : null;
  }
  var LC_COLS = ['#f472b6', '#38bdf8', '#fbbf24', '#a78bfa', '#34d399', '#fb7185', '#fde68a', '#22d3ee'];
  function lcFirework() {
    var cx = 120 + Math.random() * (LCW - 240), cy = 70 + Math.random() * 240;
    var col = LC_COLS[Math.floor(Math.random() * LC_COLS.length)];
    for (var i = 0; i < 52; i++) { var a = (i / 52) * Math.PI * 2 + Math.random() * .1, sp = 140 + Math.random() * 210;
      lcParticles.push({ kind: 'spark', x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, col: col, life: 1.2 + Math.random() * .5, t: 0, r: 3 + Math.random() * 3 }); }
    lcParticles.push({ kind: 'ring', x: cx, y: cy, col: col, life: .55, t: 0 });
  }
  function lcConfetti(n, y0) {
    for (var i = 0; i < n; i++) lcParticles.push({ kind: 'conf', x: 40 + Math.random() * (LCW - 80),
      y: (y0 || 40) + Math.random() * 200, vx: (Math.random() - .5) * 90, vy: 80 + Math.random() * 140,
      rot: Math.random() * 6.28, vr: (Math.random() - .5) * 10, w: 9 + Math.random() * 9, h: 5 + Math.random() * 6,
      col: LC_COLS[i % LC_COLS.length], life: 2.6 + Math.random(), t: 0 });
  }
  lcFxHook = function (icons, n) {
    var joined = icons.join(' ');
    if (joined.indexOf('🎆') !== -1 || joined.indexOf('🎇') !== -1) { lcFirework(); lcFirework(); }
    if (joined.indexOf('🎊') !== -1 || joined.indexOf('🎉') !== -1 || joined.indexOf('🌈') !== -1) lcConfetti(26, 30);
    for (var i = 0; i < Math.min(n, 4); i++) {
      lcParticles.push({ kind: 'glyph', ch: icons[i % icons.length],
        x: 90 + Math.random() * (LCW - 180), y: 540 + Math.random() * 300,
        vx: (Math.random() - .5) * 70, vy: -70 - Math.random() * 90,
        life: 1.3 + Math.random() * .5, t: 0, sz: 26 + Math.random() * 16, col: '#fff' });
    }
  };
  function lcPill(x, y, text, gold, cyan, maxW) {
    lctx.font = '800 20px system-ui, sans-serif';
    var w = Math.min(maxW || 196, lctx.measureText(text).width + 26);
    x = Math.max(w / 2 + 4, Math.min(LCW - w / 2 - 4, x));
    lcRR(x - w / 2, y, w, 30, 15);
    lctx.fillStyle = gold ? 'rgba(120,53,15,.95)' : cyan ? 'rgba(8,47,73,.94)' : 'rgba(10,6,32,.86)'; lctx.fill();
    lctx.lineWidth = 2; lctx.strokeStyle = gold ? '#fbbf24' : cyan ? '#22d3ee' : 'rgba(255,255,255,.5)'; lctx.stroke();
    lctx.fillStyle = gold ? '#fde68a' : '#fff'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    lctx.save(); lctx.beginPath(); lctx.rect(x - w / 2 + 4, y, w - 8, 30); lctx.clip();
    lctx.fillText(text, x, y + 16); lctx.restore();
  }
  var LC_SKIN = ['#f6c99b', '#eeb287', '#d99a68', '#b97a4e', '#8d5a36', '#ffd9b3'];
  var LC_HAIR = ['#17101f', '#2d1a10', '#0f0f14', '#4a2c14', '#7c3aed', '#db2777', '#0ea5e9', '#b45309'];
  var LC_TOP = ['#db2777', '#0284c7', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0f766e', '#4338ca', '#be185d', '#65a30d'];
  var LC_PANTS = ['#1e293b', '#312e81', '#500724', '#164e63', '#3b0764', '#111827'];
  // Head in local coords: centre (0,-144), r 27. expr: 'sing'|'cheer'|'smile'
  function lcHead(h, t, phase, expr, photoUrl, ai) {
    var skin = lcPick(LC_SKIN, h, 3), hair = lcPick(LC_HAIR, h, 7);
    var female = (h % 2 === 0), style = h % 4;
    lctx.fillStyle = skin; lctx.fillRect(-7, -132, 14, 18);
    var photo = lcPhoto(photoUrl);
    if (photo) {
      TikLive.drawAvatar(lctx, { photoUrl: photoUrl }, 0, -144, 27); // pass13: engine avatar
      lctx.beginPath(); lctx.arc(0, -144, 27, 0, 6.29); lctx.lineWidth = 3; lctx.strokeStyle = '#f0abfc'; lctx.stroke();
      return;
    }
    if (female && style !== 3) { // long hair behind shoulders
      lctx.fillStyle = hair;
      lcRR(-31, -160, 13, 66, 6); lctx.fill(); lcRR(18, -160, 13, 66, 6); lctx.fill();
    }
    lcCirc(0, -144, 27, skin);
    lcEll(-27, -142, 6, 9, skin); lcEll(27, -142, 6, 9, skin);
    // hair styles
    lctx.fillStyle = hair;
    if (style === 0) { // sweep fringe
      lctx.beginPath(); lctx.arc(0, -148, 27.5, Math.PI * 1.02, Math.PI * 1.98);
      lctx.quadraticCurveTo(14, -158, -4, -152); lctx.quadraticCurveTo(-20, -160, -27, -150); lctx.closePath(); lctx.fill();
    } else if (style === 1) { // spiky
      lctx.beginPath(); lctx.moveTo(-27, -150);
      for (var sp = 0; sp < 6; sp++) { lctx.lineTo(-27 + sp * 10.8 + 5, -178 - (sp % 2) * 7); lctx.lineTo(-27 + (sp + 1) * 10.8, -156); }
      lctx.quadraticCurveTo(0, -164, -27, -150); lctx.closePath(); lctx.fill();
    } else if (style === 2) { // bun / topknot
      lctx.beginPath(); lctx.arc(0, -150, 27.5, Math.PI, Math.PI * 2); lctx.quadraticCurveTo(0, -168, -27, -150); lctx.closePath(); lctx.fill();
      lcCirc(0, -176, 11, hair); lcCirc(-3, -180, 4, 'rgba(255,255,255,.35)');
    } else { // cap backwards
      lctx.beginPath(); lctx.arc(0, -152, 28, Math.PI, Math.PI * 2); lctx.closePath();
      lctx.fillStyle = lcPick(LC_TOP, h, 11); lctx.fill();
      lcEll(-30, -152, 15, 5.5, lcPick(LC_TOP, h, 11)); lcCirc(0, -180, 5, '#fbbf24');
      lctx.fillStyle = hair; lctx.fillRect(-24, -156, 48, 7);
    }
    if (ai) { // house-fan antenna
      lcLine(0, -172, 0, -192, 3.4, '#94a3b8');
      var glow = .6 + .4 * Math.sin(t * 6 + phase);
      lcCirc(0, -196, 6, 'rgba(56,189,248,' + glow + ')'); lcCirc(0, -196, 2.6, '#e0f2fe');
    }
    var blink = ((t * 0.55 + phase) % 3.4) < 0.11;
    if (expr === 'cheer') { // happy closed arcs
      lctx.lineWidth = 3.2; lctx.strokeStyle = '#221610'; lctx.lineCap = 'round';
      lctx.beginPath(); lctx.arc(-10.5, -140, 5.5, Math.PI * 1.1, Math.PI * 1.9); lctx.stroke();
      lctx.beginPath(); lctx.arc(10.5, -140, 5.5, Math.PI * 1.1, Math.PI * 1.9); lctx.stroke();
    } else if (blink) {
      lctx.fillStyle = '#221610'; lctx.fillRect(-15, -143, 9, 2.6); lctx.fillRect(6, -143, 9, 2.6);
    } else {
      lcEll(-10.5, -143, 3.4, 4.8, '#221610'); lcEll(10.5, -143, 3.4, 4.8, '#221610');
      lcCirc(-9.3, -144.8, 1.3, '#fff'); lcCirc(11.7, -144.8, 1.3, '#fff');
    }
    lctx.beginPath();
    lctx.moveTo(-15, -152); lctx.quadraticCurveTo(-10, -155.5, -5, -152);
    lctx.moveTo(5, -152); lctx.quadraticCurveTo(10, -155.5, 15, -152);
    lctx.lineWidth = 2.6; lctx.strokeStyle = 'rgba(34,22,16,.8)'; lctx.stroke();
    lcLine(0, -140, -2, -133, 2.2, 'rgba(146,90,50,.65)'); // nose
    lcEll(-17, -134, 6, 4, 'rgba(244,114,182,.55)'); lcEll(17, -134, 6, 4, 'rgba(244,114,182,.55)');
    if (expr === 'sing' || expr === 'cheer') {
      lctx.beginPath(); lctx.ellipse(0, -129, 7.5, 6.5, 0, 0, 6.29); lctx.fillStyle = '#7f1d2d'; lctx.fill();
      lctx.fillStyle = '#fff'; lctx.fillRect(-6.5, -135, 13, 4.4);
      lcEll(0, -125.5, 4.6, 2.6, '#fb7185');
    } else {
      lctx.beginPath(); lctx.arc(0, -136, 9.5, .25, Math.PI - .25);
      lctx.lineWidth = 3; lctx.strokeStyle = '#8a3b2e'; lctx.stroke();
    }
    if (h % 5 === 0) { // glasses
      lctx.lineWidth = 2.8; lctx.strokeStyle = '#fbbf24';
      lctx.beginPath(); lctx.arc(-10.5, -143, 8.5, 0, 6.29); lctx.stroke();
      lctx.beginPath(); lctx.arc(10.5, -143, 8.5, 0, 6.29); lctx.stroke();
      lcLine(-2, -144, 2, -144, 2.8, '#fbbf24');
    }
    if (h % 6 === 0 && !ai) { // headphones
      lctx.beginPath(); lctx.arc(0, -146, 30, Math.PI * 1.08, Math.PI * 1.92);
      lctx.lineWidth = 6; lctx.strokeStyle = '#1f2937'; lctx.stroke();
      lcRR(-34, -150, 10, 20, 5); lctx.fillStyle = '#db2777'; lctx.fill();
      lcRR(24, -150, 10, 20, 5); lctx.fill();
    }
  }
  // Full fan: jumping, arms up waving / lightstick / phone light.
  function lcFan(x, feet, s, f, t, phase) {
    var name = f.viewer.name, h = lcHash(name);
    var top = lcPick(LC_TOP, h, 0), pants = lcPick(LC_PANTS, h, 5), skin = lcPick(LC_SKIN, h, 3);
    var beat = Math.abs(Math.sin(t * 3.4 + phase));
    var jump = beat * (10 + state.hype * .14) * s;
    var pop = Math.min(1, (Date.now() - f.joinedAt) / 450);
    s = s * (0.55 + 0.45 * pop);
    lcEll(x, feet + 7 * s, 42 * s, 10 * s, 'rgba(0,0,0,.42)');
    if (f.spotlitUntil > Date.now()) {
      var grd = lctx.createRadialGradient(x, feet - 90 * s, 8, x, feet - 90 * s, 150 * s);
      grd.addColorStop(0, 'rgba(125,211,252,.55)'); grd.addColorStop(1, 'rgba(125,211,252,0)');
      lcCirc(x, feet - 90 * s, 150 * s, grd);
      lctx.beginPath(); lctx.ellipse(x, feet + 6 * s, 52 * s, 14 * s, 0, 0, 6.29);
      lctx.lineWidth = 4; lctx.strokeStyle = '#22d3ee'; lctx.stroke();
    }
    if (f.frontRow) {
      lctx.beginPath(); lctx.ellipse(x, feet + 6 * s, 50 * s, 13 * s, 0, 0, 6.29);
      lctx.lineWidth = 3.4; lctx.strokeStyle = 'rgba(251,191,36,.9)'; lctx.stroke();
    }
    lctx.save(); lctx.translate(x, feet - jump); lctx.rotate(Math.sin(t * 3.4 + phase) * .045); lctx.scale(s, s);
    var hipY = -70, shY = -116;
    // legs (kick mid-jump)
    var kick = beat * 10;
    lcLine(-11, hipY, -17, -10 - kick * .4, 16, pants); lcLine(11, hipY, 18, -8 - kick, 16, pants);
    lcEll(-19, -6 - kick * .4, 12, 6, '#f8fafc'); lcEll(20, -4 - kick, 12, 6, '#f8fafc');
    lctx.fillStyle = top; lctx.fillRect(-25, -13 - kick * .4, 13, 5); lctx.fillRect(13, -11 - kick, 13, 5);
    // torso: tee / hoodie with graphic
    lctx.beginPath(); lctx.moveTo(-21, hipY + 4); lctx.lineTo(-17, shY);
    lctx.quadraticCurveTo(0, shY - 9, 17, shY); lctx.lineTo(21, hipY + 4); lctx.closePath();
    lctx.fillStyle = top; lctx.fill();
    lctx.save(); lctx.clip();
    lctx.fillStyle = 'rgba(255,255,255,.2)'; lctx.fillRect(-21, shY + 20, 42, 7);
    if (h % 3 === 0) { // lightning graphic
      lctx.beginPath(); lctx.moveTo(3, shY + 12); lctx.lineTo(-7, shY + 32); lctx.lineTo(0, shY + 32);
      lctx.lineTo(-3, shY + 46); lctx.lineTo(8, shY + 26); lctx.lineTo(1, shY + 26); lctx.closePath();
      lctx.fillStyle = '#fde68a'; lctx.fill();
    } else if (h % 3 === 1) { // star
      lctx.fillStyle = '#fff'; lctx.font = '900 26px system-ui, sans-serif';
      lctx.textAlign = 'center'; lctx.fillText('★', 0, shY + 38);
    } else { // stripes
      lctx.fillStyle = 'rgba(0,0,0,.25)'; lctx.fillRect(-21, shY + 34, 42, 6);
    }
    lctx.restore();
    lctx.fillStyle = 'rgba(0,0,0,.35)'; lctx.fillRect(-20, hipY - 2, 40, 7); // belt line
    // arms up, waving on the beat
    var w1 = Math.sin(t * 6.8 + phase) * 13, w2 = Math.sin(t * 6.8 + phase + 1.6) * 13;
    var handL = { x: -40 + w1, y: shY - 46 }, handR = { x: 40 + w2, y: shY - 46 };
    lctx.lineCap = 'round';
    lctx.beginPath(); lctx.moveTo(-16, shY + 6); lctx.quadraticCurveTo(-38, shY - 18, handL.x, handL.y);
    lctx.lineWidth = 13; lctx.strokeStyle = top; lctx.stroke();
    lctx.beginPath(); lctx.moveTo(16, shY + 6); lctx.quadraticCurveTo(38, shY - 18, handR.x, handR.y);
    lctx.stroke();
    lcCirc(handL.x, handL.y, 8, skin); lcCirc(handR.x, handR.y, 8, skin);
    // lightstick in left hand for many fans
    if (h % 2 === 0 && !f.phoneLight) {
      var stickCol = LC_COLS[h % LC_COLS.length];
      lcLine(handL.x, handL.y, handL.x - 4, handL.y - 26, 5, '#e5e7eb');
      var sg = lctx.createRadialGradient(handL.x - 5, handL.y - 34, 2, handL.x - 5, handL.y - 34, 26);
      sg.addColorStop(0, stickCol); sg.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.globalAlpha = .75; lcCirc(handL.x - 5, handL.y - 34, 26, sg); lctx.globalAlpha = 1;
      lcCirc(handL.x - 5, handL.y - 34, 8, stickCol); lcCirc(handL.x - 7, handL.y - 37, 3, '#fff');
    }
    if (f.phoneLight) { // phone torch in right hand
      lctx.save(); lctx.translate(handR.x + 4, handR.y - 16); lctx.rotate(.18);
      lcRR(-10, -19, 20, 38, 5); lctx.fillStyle = '#111827'; lctx.fill();
      lcRR(-7, -15, 14, 29, 3); lctx.fillStyle = '#fef9c3'; lctx.fill();
      lctx.restore();
      var pg = lctx.createRadialGradient(handR.x + 4, handR.y - 20, 2, handR.x + 4, handR.y - 20, 44);
      pg.addColorStop(0, 'rgba(254,249,195,.9)'); pg.addColorStop(1, 'rgba(254,249,195,0)');
      lcCirc(handR.x + 4, handR.y - 20, 44, pg);
    }
    if (f.wristband) { // glowing rainbow wristband
      var wbCols = ['#ef4444', '#f59e0b', '#84cc16', '#06b6d4', '#8b5cf6'];
      for (var wi = 0; wi < 5; wi++) lcCirc(handR.x - 6 + wi * 3, handR.y + 9, 3.6, wbCols[wi]);
      var wg = lctx.createRadialGradient(handR.x, handR.y + 9, 2, handR.x, handR.y + 9, 30);
      wg.addColorStop(0, 'rgba(251,191,36,.75)'); wg.addColorStop(1, 'rgba(251,191,36,0)');
      lcCirc(handR.x, handR.y + 9, 30, wg);
    }
    lcHead(h, t, phase, state.hype >= 55 ? 'cheer' : 'sing', f.viewer.photoUrl, f.ai);
    lctx.restore();
    lcPos[name] = { x: x, y: feet - jump, s: s };
    var label = name.replace(' 🤖', '') +
      (f.spotlitUntil > Date.now() ? ' 🔦' : f.phoneLight ? ' 📱' : f.frontRow ? ' 🌟' : f.ai ? ' 🤖' : '');
    lcPills.push({ x: x, y: feet + 12 * s, text: label, gold: f.frontRow, cyan: f.spotlitUntil > Date.now() });
  }
  // Band member: role guitar|singer|drums|keys, fixed stage outfit.
  function lcBand(x, feet, s, role, t, phase) {
    var h = lcHash('band-' + role);
    var outfits = { guitar: '#111827', singer: '#be185d', drums: '#0f766e', keys: '#4338ca' };
    var top = outfits[role], skin = lcPick(LC_SKIN, h, 3);
    var bob = Math.abs(Math.sin(t * 3.4 + phase)) * 8 * s;
    lcEll(x, feet + 6 * s, 46 * s, 10 * s, 'rgba(0,0,0,.5)');
    lctx.save(); lctx.translate(x, feet - bob); lctx.rotate(Math.sin(t * 3.4 + phase) * .04); lctx.scale(s, s);
    var hipY = -70, shY = -116;
    lcLine(-11, hipY, -17, -9, 16, '#111827'); lcLine(11, hipY, 18, -9, 16, '#111827');
    lcEll(-19, -5, 12, 6, '#f8fafc'); lcEll(20, -5, 12, 6, '#f8fafc');
    lctx.beginPath(); lctx.moveTo(-21, hipY + 4); lctx.lineTo(-17, shY);
    lctx.quadraticCurveTo(0, shY - 9, 17, shY); lctx.lineTo(21, hipY + 4); lctx.closePath();
    lctx.fillStyle = top; lctx.fill();
    lctx.save(); lctx.clip();
    if (role === 'singer') { // sequin sparkle dress top
      for (var q = 0; q < 26; q++) lcCirc(-19 + (q * 37) % 38, shY + 6 + (q * 23) % 44, 2.2, q % 2 ? '#fde68a' : '#fbcfe8');
      lctx.beginPath(); lctx.moveTo(-21, hipY + 2); lctx.lineTo(21, hipY + 2); lctx.lineTo(30, -6); lctx.lineTo(-30, -6); lctx.closePath();
      lctx.fillStyle = '#9d174d'; lctx.fill();
    } else {
      lctx.fillStyle = 'rgba(255,255,255,.22)'; lctx.fillRect(-21, shY + 18, 42, 7);
      lctx.fillStyle = '#fbbf24'; lctx.font = '900 24px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillText(role === 'guitar' ? '⚡' : role === 'drums' ? '★' : '♪', 0, shY + 42);
    }
    lctx.restore();
    lctx.lineCap = 'round';
    if (role === 'guitar') {
      // electric guitar across body, strumming arm
      lctx.save(); lctx.translate(4, -78); lctx.rotate(-.5);
      lcEll(0, 0, 40, 31, '#dc2626'); lcEll(-16, -9, 23, 19, '#ef4444');
      lcCirc(2, -2, 10, '#7f1d1d'); lcCirc(2, -2, 5, '#fde68a');
      lctx.fillStyle = '#78350f'; lctx.fillRect(24, -6, 74, 11);
      lctx.fillStyle = '#451a03'; lctx.fillRect(92, -9, 20, 16);
      lctx.strokeStyle = 'rgba(255,255,255,.75)'; lctx.lineWidth = 1.6;
      for (var gs = 0; gs < 3; gs++) { lctx.beginPath(); lctx.moveTo(-24, -4 + gs * 4); lctx.lineTo(104, -4 + gs * 4); lctx.stroke(); }
      lctx.restore();
      var strum = Math.sin(t * 10 + phase) * 12;
      lctx.beginPath(); lctx.moveTo(-16, shY + 6); lctx.quadraticCurveTo(-44, -92, -30, -66);
      lctx.lineWidth = 13; lctx.strokeStyle = top; lctx.stroke(); lcCirc(-30, -66, 8, skin);
      lctx.beginPath(); lctx.moveTo(16, shY + 6); lctx.quadraticCurveTo(40, -96, 26 + strum * .4, -72 + strum);
      lctx.stroke(); lcCirc(26 + strum * .4, -72 + strum, 8, skin);
      lcLine(-14, shY + 2, 30, hipY + 6, 7, '#fbbf24'); // strap
    } else if (role === 'singer') {
      var wv = Math.sin(t * 5 + phase) * 14;
      lctx.beginPath(); lctx.moveTo(-16, shY + 6); lctx.quadraticCurveTo(-42, shY - 20, -44 + wv, shY - 52);
      lctx.lineWidth = 13; lctx.strokeStyle = top; lctx.stroke(); lcCirc(-44 + wv, shY - 54, 8, skin);
      lctx.beginPath(); lctx.moveTo(16, shY + 6); lctx.quadraticCurveTo(38, -104, 30, -126);
      lctx.stroke(); lcCirc(30, -128, 8, skin);
      // handheld mic to mouth
      lcLine(30, -128, 12, -136, 7, '#1f2937'); lcCirc(9, -137, 9, '#374151'); lcCirc(6, -140, 3.4, '#9ca3af');
    } else if (role === 'drums') {
      var hitL = Math.max(0, Math.sin(t * 6.8 + phase)) * 26, hitR = Math.max(0, Math.sin(t * 6.8 + phase + 3.1)) * 26;
      lctx.beginPath(); lctx.moveTo(-16, shY + 6); lctx.quadraticCurveTo(-42, -100, -38, -88 - hitL);
      lctx.lineWidth = 13; lctx.strokeStyle = top; lctx.stroke(); lcCirc(-38, -88 - hitL, 8, skin);
      lctx.beginPath(); lctx.moveTo(16, shY + 6); lctx.quadraticCurveTo(42, -100, 38, -88 - hitR);
      lctx.stroke(); lcCirc(38, -88 - hitR, 8, skin);
      lcLine(-38, -88 - hitL, -52, -112 - hitL, 4.4, '#d6b48a');
      lcLine(38, -88 - hitR, 52, -112 - hitR, 4.4, '#d6b48a');
    } else { // keys: arms forward playing
      var tap = Math.sin(t * 9 + phase) * 5;
      lctx.beginPath(); lctx.moveTo(-16, shY + 6); lctx.quadraticCurveTo(-40, -92, -30, -74 + tap);
      lctx.lineWidth = 13; lctx.strokeStyle = top; lctx.stroke(); lcCirc(-30, -72 + tap, 8, skin);
      lctx.beginPath(); lctx.moveTo(16, shY + 6); lctx.quadraticCurveTo(40, -92, 30, -74 - tap);
      lctx.stroke(); lcCirc(30, -72 - tap, 8, skin);
    }
    lcHead(h, t, phase, 'sing', '', false);
    if (role === 'singer') { // star hair clip
      lctx.fillStyle = '#fde68a'; lctx.font = '900 22px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillText('★', 20, -162);
    }
    lctx.restore();
    // instruments in front of drummer / keyboardist
    if (role === 'drums') {
      lctx.save(); lctx.translate(x, feet); lctx.scale(s, s);
      lcEll(-58, -86, 34, 9, '#fbbf24'); lcEll(58, -86, 34, 9, '#fbbf24'); // cymbals
      lcLine(-58, -84, -58, -6, 4, '#6b7280'); lcLine(58, -84, 58, -6, 4, '#6b7280');
      lcCirc(0, -38, 40, '#7c3aed'); lcCirc(0, -38, 31, '#ede9fe');
      lctx.fillStyle = '#7c3aed'; lctx.font = '900 30px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillText('★', 0, -27);
      lcEll(-42, -62, 24, 13, '#db2777'); lcEll(-42, -66, 24, 9, '#fdf2f8');
      lcEll(42, -62, 24, 13, '#0284c7'); lcEll(42, -66, 24, 9, '#f0f9ff');
      lctx.restore();
    }
    if (role === 'keys') {
      lctx.save(); lctx.translate(x, feet); lctx.scale(s, s);
      lcLine(-44, -52, -58, 0, 6, '#374151'); lcLine(44, -52, 58, 0, 6, '#374151');
      lcRR(-66, -76, 132, 28, 7); lctx.fillStyle = '#111827'; lctx.fill();
      lctx.strokeStyle = '#38bdf8'; lctx.lineWidth = 2.4; lctx.stroke();
      for (var kk = 0; kk < 14; kk++) { lctx.fillStyle = '#f8fafc'; lctx.fillRect(-60 + kk * 8.8, -66, 7.4, 15); }
      for (var kb = 0; kb < 10; kb++) { lctx.fillStyle = '#111827'; lctx.fillRect(-54 + kb * 12.4, -66, 5, 9); }
      lcCirc(-52, -70, 3.4, '#ef4444'); lcCirc(-40, -70, 3.4, '#22c55e');
      lctx.restore();
    }
  }
  function lcSpeaker(x, y, s, t) {
    lctx.save(); lctx.translate(x, y); lctx.scale(s, s);
    lcRR(-42, -150, 84, 150, 10); lctx.fillStyle = '#111827'; lctx.fill();
    lctx.lineWidth = 3; lctx.strokeStyle = '#374151'; lctx.stroke();
    [[0, -112, 27], [0, -52, 33]].forEach(function (w, i) {
      var pulse = 1 + Math.sin(t * 6.8 + i) * .06;
      lcCirc(w[0], w[1], w[2] * pulse, '#1f2937');
      lcCirc(w[0], w[1], w[2] * .68 * pulse, '#374151');
      lcCirc(w[0], w[1], w[2] * .34, '#6b7280');
      lcCirc(w[0] - w[2] * .3, w[1] - w[2] * .3, 4, 'rgba(255,255,255,.5)');
    });
    lcCirc(0, -140, 7, '#db2777');
    lctx.restore();
  }
  function lcLayout() {
    var ordered = state.fanOrder.slice().sort(function (a, b) {
      var fa = state.fans[a], fb = state.fans[b];
      if (fa.frontRow !== fb.frontRow) return fa.frontRow ? -1 : 1;
      return fa.joinedAt - fb.joinedAt;
    }).slice(0, SETTINGS.fanCap);
    var front = ordered.filter(function (n) { return state.fans[n].frontRow; });
    var rest = ordered.filter(function (n) { return !state.fans[n].frontRow; });
    var total = ordered.length;
    var perRow = total <= 10 ? 5 : total <= 18 ? 8 : 10;
    var rows = [];
    for (var i = 0; i < rest.length; i += perRow) rows.push(rest.slice(i, i + perRow));
    if (!rows.length) rows.push([]);
    if (front.length) {
      var last = rows[rows.length - 1].concat(front);
      if (last.length > perRow + 2 && rows.length > 1) {
        rows[rows.length - 1] = last.slice(0, perRow);
        rows.push(last.slice(perRow));
      } else rows[rows.length - 1] = last;
      // front-row fans centre stage in the front row
      var lr = rows[rows.length - 1];
      var nonFront = lr.filter(function (n) { return !state.fans[n].frontRow; });
      var fr = lr.filter(function (n) { return state.fans[n].frontRow; });
      var mid = Math.floor(nonFront.length / 2);
      rows[rows.length - 1] = nonFront.slice(0, mid).concat(fr, nonFront.slice(mid));
    }
    var out = [], nRows = rows.length;
    rows.forEach(function (row, ri) {
      var depth = nRows - 1 - ri; // 0 = front
      var spacing = Math.min(124, 920 / Math.max(1, row.length));
      var feet = 952 - depth * (nRows === 2 ? 212 : 118);
      var s = Math.max(.56, .96 - depth * .14);
      row.forEach(function (n, ci) {
        out.push({ name: n, f: state.fans[n],
          x: LCW / 2 + (ci - (row.length - 1) / 2) * spacing, feet: feet, s: s });
      });
    });
    return out;
  }
  function lcDraw(now) {
    var t = now / 1000;
    // night sky + stars + moon
    var sky = lctx.createLinearGradient(0, 0, 0, LCH);
    sky.addColorStop(0, '#0b0620'); sky.addColorStop(.34, '#2e1065');
    sky.addColorStop(.58, '#4c1d95'); sky.addColorStop(1, '#111827');
    lctx.fillStyle = sky; lctx.fillRect(0, 0, LCW, LCH);
    for (var st = 0; st < 90; st++) {
      var sx = (st * 173) % LCW, sy = (st * 97) % 430;
      lctx.globalAlpha = .35 + .6 * Math.abs(Math.sin(t * 1.7 + st));
      lcCirc(sx, sy, st % 7 === 0 ? 2.6 : 1.5, '#e0e7ff');
    }
    lctx.globalAlpha = 1;
    var mg = lctx.createRadialGradient(932, 74, 6, 932, 74, 92);
    mg.addColorStop(0, 'rgba(254,249,195,.9)'); mg.addColorStop(1, 'rgba(254,249,195,0)');
    lcCirc(932, 74, 92, mg); lcCirc(932, 74, 34, '#fef9c3'); lcCirc(920, 64, 30, '#2e1065');
    // distant skyline silhouette
    lctx.fillStyle = 'rgba(15,10,40,.85)';
    var bld = [[0, 300, 90], [86, 240, 70], [152, 330, 96], [760, 320, 88], [844, 250, 72], [912, 310, 120]];
    bld.forEach(function (b, bi) {
      lctx.fillRect(b[0], 470 - b[1] + 190, b[2], b[1] - 190 + 60);
      for (var wy = 0; wy < 6; wy++) for (var wx = 0; wx < 3; wx++) {
        if ((bi * 7 + wy * 3 + wx) % 3 === 0) continue;
        lctx.fillStyle = 'rgba(253,230,138,.75)';
        lctx.fillRect(b[0] + 12 + wx * (b[2] / 3), 500 - b[1] + 190 + wy * 34, 10, 13);
        lctx.fillStyle = 'rgba(15,10,40,.85)';
      }
    });
    // stage glow wash by hype
    var wash = lctx.createRadialGradient(516, 300, 60, 516, 300, 640);
    wash.addColorStop(0, 'rgba(217,70,239,' + (.16 + state.hype / 320) + ')');
    wash.addColorStop(1, 'rgba(217,70,239,0)');
    lcCirc(516, 300, 640, wash);
    // sweeping beams
    var beamCols = ['rgba(34,211,238,', 'rgba(217,70,239,', 'rgba(251,191,36,', 'rgba(52,211,153,'];
    var beamA = .13 + state.hype / 260;
    for (var bm = 0; bm < 4; bm++) {
      var bx = 150 + bm * 244, sway = Math.sin(t * (1.1 + bm * .23) + bm * 1.7) * 300;
      var bg2 = lctx.createLinearGradient(bx, 44, bx + sway, 760);
      bg2.addColorStop(0, beamCols[bm] + (beamA + .25) + ')'); bg2.addColorStop(1, beamCols[bm] + '0)');
      lctx.beginPath(); lctx.moveTo(bx - 13, 44); lctx.lineTo(bx + 13, 44);
      lctx.lineTo(bx + sway + 96, 780); lctx.lineTo(bx + sway - 96, 780); lctx.closePath();
      lctx.fillStyle = bg2; lctx.fill();
      lcEll(bx + sway, 782, 96, 20, beamCols[bm] + (beamA * .8) + ')');
    }
    // truss + light cans
    lctx.fillStyle = '#1f2937'; lctx.fillRect(40, 30, LCW - 80, 16);
    lctx.strokeStyle = 'rgba(156,163,175,.8)'; lctx.lineWidth = 3;
    for (var tr = 0; tr < 24; tr++) {
      lctx.beginPath(); lctx.moveTo(48 + tr * 40, 46); lctx.lineTo(68 + tr * 40, 30); lctx.stroke();
    }
    for (var lc2 = 0; lc2 < 4; lc2++) {
      var lx = 150 + lc2 * 244;
      lcRR(lx - 17, 44, 34, 30, 6); lctx.fillStyle = '#111827'; lctx.fill();
      lcCirc(lx, 68, 10, LC_COLS[lc2 * 2 % LC_COLS.length]);
      lcCirc(lx - 3, 65, 3.4, '#fff');
    }
    // LED screen with song + equalizer
    var ledX = 216, ledY = 92, ledW = 600, ledH = 168;
    lcRR(ledX - 8, ledY - 8, ledW + 16, ledH + 16, 22);
    lctx.fillStyle = '#0f172a'; lctx.fill();
    lctx.lineWidth = 4; lctx.strokeStyle = state.encore ? '#f59e0b' : '#22d3ee'; lctx.stroke();
    var ledG = lctx.createLinearGradient(ledX, ledY, ledX + ledW, ledY + ledH);
    ledG.addColorStop(0, '#3b0764'); ledG.addColorStop(.55, '#831843'); ledG.addColorStop(1, '#164e63');
    lcRR(ledX, ledY, ledW, ledH, 16); lctx.fillStyle = ledG; lctx.fill();
    lctx.save(); lcRR(ledX, ledY, ledW, ledH, 16); lctx.clip();
    for (var eq = 0; eq < 30; eq++) { // equalizer bars
      var eh = 12 + Math.abs(Math.sin(t * 5.2 + eq * .75)) * (20 + state.hype * .3);
      lctx.fillStyle = LC_COLS[eq % LC_COLS.length] + 'cc';
      lctx.fillRect(ledX + 14 + eq * 19.4, ledY + ledH - eh, 13, eh);
    }
    lctx.fillStyle = 'rgba(255,255,255,.14)';
    lctx.beginPath(); lctx.moveTo(ledX, ledY + ledH); lctx.lineTo(ledX + 250, ledY);
    lctx.lineTo(ledX + 420, ledY); lctx.lineTo(ledX + 170, ledY + ledH); lctx.closePath(); lctx.fill();
    lctx.restore();
    lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    var title = (state.encore ? '🔥 ENCORE: ' : '🎵 ') + songTitle();
    var tSize = 52;
    lctx.font = '900 ' + tSize + 'px system-ui, sans-serif';
    while (lctx.measureText(title).width > ledW - 40 && tSize > 30) {
      tSize -= 4; lctx.font = '900 ' + tSize + 'px system-ui, sans-serif';
    }
    lctx.fillStyle = '#fff'; lctx.shadowColor = '#22d3ee'; lctx.shadowBlur = 18;
    lctx.fillText(title, LCW / 2, ledY + 58);
    lctx.shadowBlur = 0;
    lctx.font = '800 27px system-ui, sans-serif'; lctx.fillStyle = '#f0abfc';
    lctx.fillText('Set ' + state.setNumber +
      (state.encore ? ' · ENCORE' : ' · Song ' + state.songInSet + ' of ' + SETTINGS.songsPerSet) +
      ' · ' + fmtClock(state.songEndsAt - Date.now()) + ' left', LCW / 2, ledY + 108);
    // side LED wings with notes
    [86, LCW - 86].forEach(function (wx, wi) {
      lcRR(wx - 52, 120, 104, 150, 14); lctx.fillStyle = 'rgba(15,23,42,.92)'; lctx.fill();
      lctx.lineWidth = 3; lctx.strokeStyle = wi ? '#d946ef' : '#22d3ee'; lctx.stroke();
      lctx.font = '900 54px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillStyle = wi ? '#f0abfc' : '#67e8f9';
      lctx.fillText(wi ? '♪' : '♫', wx, 176 + Math.sin(t * 3.4 + wi * 2) * 7);
      /* PASS-6: wing no longer duplicates HUD hype %/bar — bigger note */
      lctx.font = '900 40px system-ui, sans-serif'; lctx.fillStyle = '#fde68a';
      lctx.fillText(wi ? '✦' : '★', wx, 240);
    });
    // stage platform + footlights
    lctx.fillStyle = '#1e1b4b'; lctx.fillRect(56, 472, LCW - 112, 54);
    lctx.fillStyle = '#312e81'; lctx.fillRect(56, 472, LCW - 112, 12);
    lctx.strokeStyle = 'rgba(240,171,252,.65)'; lctx.lineWidth = 3;
    lctx.strokeRect(56, 472, LCW - 112, 54);
    for (var fl = 0; fl < 15; fl++) {
      var fx2 = 92 + fl * 60, fOn = Math.sin(t * 6.8 + fl * 1.3) > -0.2;
      var fg = lctx.createRadialGradient(fx2, 500, 2, fx2, 500, 30);
      fg.addColorStop(0, fOn ? 'rgba(253,230,138,.95)' : 'rgba(253,230,138,.25)');
      fg.addColorStop(1, 'rgba(253,230,138,0)');
      lcCirc(fx2, 500, 30, fg); lcCirc(fx2, 500, 7, fOn ? '#fef3c7' : '#92400e');
    }
    // band
    lcBand(262, 474, 1.02, 'guitar', t, 0);
    lcBand(688, 466, .96, 'drums', t, 2.1);
    lcBand(842, 474, 1.0, 'keys', t, 4.0);
    lcBand(488, 486, 1.16, 'singer', t, 1.2);
    lcSpeaker(84, 486, 1.06, t); lcSpeaker(LCW - 84, 486, 1.06, t + 1);
    // crowd floor + barrier
    var floorG = lctx.createLinearGradient(0, 526, 0, LCH);
    floorG.addColorStop(0, '#241243'); floorG.addColorStop(1, '#0a0618');
    lctx.fillStyle = floorG; lctx.fillRect(0, 526, LCW, LCH - 526);
    for (var fp = 0; fp < 70; fp++) { // confetti litter on floor
      lctx.save(); lctx.translate((fp * 149) % LCW, 560 + (fp * 83) % 420); lctx.rotate(fp);
      lctx.globalAlpha = .5; lctx.fillStyle = LC_COLS[fp % LC_COLS.length];
      lctx.fillRect(-6, -3, 12, 6); lctx.restore();
    }
    lctx.globalAlpha = 1;
    lctx.fillStyle = '#374151'; lctx.fillRect(36, 536, LCW - 72, 10);
    for (var bar = 0; bar < 16; bar++) lctx.fillRect(52 + bar * 60, 536, 7, 44);
    lctx.fillStyle = '#4b5563'; lctx.fillRect(36, 572, LCW - 72, 8);
    // ambient silhouette crowd behind the named fans
    for (var amb = 0; amb < 22; amb++) {
      var ax = 40 + amb * 46 + ((amb * 37) % 17), ay = 626 + (amb % 3) * 26;
      var ab = Math.abs(Math.sin(t * 3.4 + amb * 1.31)) * 9;
      lctx.fillStyle = 'rgba(8,5,24,.88)';
      lctx.beginPath(); lctx.arc(ax, ay - ab, 19, 0, 6.29); lctx.fill();
      lctx.beginPath(); lctx.ellipse(ax, ay + 34 - ab, 26, 24, 0, 0, 6.29); lctx.fill();
      lcLine(ax - 20, ay + 22 - ab, ax - 34, ay - 26 - ab + Math.sin(t * 6.8 + amb) * 7, 10, 'rgba(8,5,24,.88)');
      lcLine(ax + 20, ay + 22 - ab, ax + 34, ay - 26 - ab + Math.cos(t * 6.8 + amb) * 7, 10, 'rgba(8,5,24,.88)');
      if (amb % 4 === 0) lcCirc(ax + 36, ay - 34 - ab, 5, LC_COLS[amb % LC_COLS.length]);
    }
    // spotlight cone on a spotlit fan (uses last frame positions)
    var layout = lcLayout();
    layout.forEach(function (it) {
      if (it.f.spotlitUntil > Date.now()) {
        var cg = lctx.createLinearGradient(516, 60, it.x, it.feet);
        cg.addColorStop(0, 'rgba(186,230,253,.5)'); cg.addColorStop(1, 'rgba(186,230,253,.05)');
        lctx.beginPath(); lctx.moveTo(500, 60); lctx.lineTo(532, 60);
        lctx.lineTo(it.x + 92, it.feet + 8); lctx.lineTo(it.x - 92, it.feet + 8); lctx.closePath();
        lctx.fillStyle = cg; lctx.fill();
      }
    });
    lcPills = [];
    layout.forEach(function (it, i) { lcFan(it.x, it.feet, it.s, it.f, t, i * 1.37); });
    if (!layout.length) {
      lctx.fillStyle = '#fff'; lctx.font = '800 30px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillText('The floor is empty — comment to join the crowd!', LCW / 2, 760);
    }
    // crowd surfer crossing over raised hands
    if (state.surfing) {
      var prog = 1 - Math.max(0, state.surfEndsAt - Date.now()) / SETTINGS.surfDurationMs;
      var sx2 = -90 + prog * (LCW + 180);
      var sy2 = 648 - Math.sin(prog * Math.PI) * 66 + Math.sin(t * 7) * 6;
      for (var hd = 0; hd < 9; hd++) { // raised hands carrying them
        var hx = sx2 - 150 + hd * 38, hy = sy2 + 74 + Math.sin(t * 8 + hd * 1.4) * 8;
        lcLine(hx, hy + 66, hx, hy + 12, 13, 'rgba(30,20,60,.95)');
        lcCirc(hx, hy, 13, lcPick(LC_SKIN, hd * 7, 0));
      }
      var sf = state.fans[state.surfing];
      lctx.save(); lctx.translate(sx2, sy2); lctx.rotate(-1.25 + Math.sin(t * 5) * .07); lctx.scale(1.12, 1.12);
      lctx.translate(0, 84); // pivot near hips so body lies across hands
      var sh2 = lcHash(state.surfing);
      var sTop = lcPick(LC_TOP, sh2, 0), sSkin = lcPick(LC_SKIN, sh2, 3);
      lcLine(-11, -70, -20, -8, 16, lcPick(LC_PANTS, sh2, 5));
      lcLine(11, -70, 22, -14, 16, lcPick(LC_PANTS, sh2, 5));
      lcEll(-22, -4, 12, 6, '#f8fafc'); lcEll(24, -10, 12, 6, '#f8fafc');
      lctx.beginPath(); lctx.moveTo(-21, -66); lctx.lineTo(-17, -116);
      lctx.quadraticCurveTo(0, -125, 17, -116); lctx.lineTo(21, -66); lctx.closePath();
      lctx.fillStyle = sTop; lctx.fill();
      lctx.fillStyle = '#fff'; lctx.font = '900 26px system-ui, sans-serif'; lctx.textAlign = 'center';
      lctx.fillText('★', 0, -84);
      lctx.lineCap = 'round';
      lctx.beginPath(); lctx.moveTo(-16, -110); lctx.quadraticCurveTo(-46, -128, -52, -156 + Math.sin(t * 7) * 9);
      lctx.lineWidth = 13; lctx.strokeStyle = sTop; lctx.stroke();
      lcCirc(-52, -158 + Math.sin(t * 7) * 9, 8, sSkin);
      lctx.beginPath(); lctx.moveTo(16, -110); lctx.quadraticCurveTo(46, -128, 52, -156 + Math.cos(t * 7) * 9);
      lctx.stroke(); lcCirc(52, -158 + Math.cos(t * 7) * 9, 8, sSkin);
      lcHead(sh2, t, 0, 'cheer', sf ? sf.viewer.photoUrl : '', sf ? sf.ai : false);
      lctx.restore();
      lcPill(sx2, sy2 - 118, '🏄 ' + state.surfing.replace(' 🤖', '') + ' IS CROWD SURFING! 🙌', true, false, 540);
    }
    lcPills.forEach(function (pl) { lcPill(pl.x, pl.y, pl.text, pl.gold, pl.cyan); });
    // depth visuals: rain shower streaks, golden-pick shield halo
    if (Date.now() < D.hazardUntil) {
      lctx.strokeStyle = 'rgba(125,211,252,.75)'; lctx.lineWidth = 3.4; lctx.lineCap = 'round';
      for (var rn = 0; rn < 70; rn++) {
        var rx = (rn * 149 + t * 620) % LCW, ry = (rn * 211 + t * 980) % LCH;
        lctx.beginPath(); lctx.moveTo(rx, ry); lctx.lineTo(rx - 13, ry + 42); lctx.stroke();
      }
      lcPill(LCW / 2, 292, '🌧️ RAIN — UMBRELLA x3!', false, true, 460);
    }
    if (D.shield) {
      lctx.beginPath(); lctx.arc(LCW / 2, 330, 300 + Math.sin(t * 3) * 10, Math.PI * 1.08, Math.PI * 1.92);
      lctx.lineWidth = 6; lctx.strokeStyle = 'rgba(251,191,36,.8)'; lctx.stroke();
    }
    // ambient show FX by hype level
    if (state.hype >= 80 && t - lcLastFw > 1.5) { lcLastFw = t; lcFirework(); }
    if (state.hype >= 60 && t - lcLastConf > 1.5) { lcLastConf = t; lcConfetti(5, 60); }
    if (t - lcLastNote > .55) {
      lcLastNote = t;
      lcParticles.push({ kind: 'glyph', ch: Math.random() < .5 ? '♪' : '♫',
        x: 300 + Math.random() * 430, y: 430, vx: (Math.random() - .5) * 46, vy: -64 - Math.random() * 40,
        life: 2.2, t: 0, sz: 30 + Math.random() * 18, col: LC_COLS[Math.floor(Math.random() * LC_COLS.length)] });
    }
    // particles
    var dt = 1 / 60;
    lcParticles = lcParticles.filter(function (p) { p.t += dt; return p.t < p.life; });
    lcParticles.forEach(function (p) {
      var a = 1 - p.t / p.life;
      if (p.kind === 'conf') {
        p.x += p.vx * dt + Math.sin(t * 7 + p.rot) * 1.7; p.y += p.vy * dt; p.rot += p.vr * dt;
        lctx.save(); lctx.translate(p.x, p.y); lctx.rotate(p.rot); lctx.globalAlpha = a;
        lctx.fillStyle = p.col; lctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); lctx.restore();
      } else if (p.kind === 'spark') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 210 * dt; p.vx *= .985;
        lctx.globalAlpha = a; lcCirc(p.x, p.y, p.r, p.col); lctx.globalAlpha = 1;
      } else if (p.kind === 'ring') {
        lctx.globalAlpha = a * .8; lctx.beginPath(); lctx.arc(p.x, p.y, 14 + p.t * 240, 0, 6.29);
        lctx.lineWidth = 5; lctx.strokeStyle = p.col; lctx.stroke(); lctx.globalAlpha = 1;
      } else if (p.kind === 'glyph') {
        p.x += p.vx * dt + Math.sin(t * 4 + p.y * .02) * 1.2; p.y += p.vy * dt;
        lctx.globalAlpha = Math.min(1, a * 1.6);
        lctx.font = '900 ' + p.sz + 'px system-ui, sans-serif'; lctx.textAlign = 'center';
        lctx.fillStyle = p.col; lctx.fillText(p.ch, p.x, p.y); lctx.globalAlpha = 1;
      }
    });
    requestAnimationFrame(lcDraw);
  }
  requestAnimationFrame(lcDraw);

  // ------------------------------------------------------------ boot
  restore();
  SETTINGS.aiFans.forEach(function (name) {
    addFan({ viewer: { name: name, photoUrl: '' } }, { ai: true });
  });
  renderAll(); renderDepth();
  feed.push({ viewer: null, text: '🎸 Doors open! Comment to join the crowd, "surf" to crowd surf — high hype earns an encore!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'front row energy!' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'lets gooo' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'surf' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 50 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 199 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 999 }, delayMs: 700 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'best show ever' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Kai', photoUrl: '' }, text: 'surf please' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 75 }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'encore encore!' }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 10 }, delayMs: 700 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        hype: Math.round(state.hype * 10) / 10,
        showLevel: showLevelFor(state.hype).name,
        setNumber: state.setNumber, songInSet: state.songInSet,
        song: songTitle(), encore: state.encore, encores: state.encores,
        songsPlayed: state.songsPlayed,
        crowd: state.fanOrder.length, realFans: realFans().length,
        frontRow: state.fanOrder.filter(function (n) { return state.fans[n].frontRow; }).length,
        surfing: state.surfing, surfQueue: state.surfQueue.slice(),
        surfsDone: state.surfsDone,
        fanOfSong: state.fanOfSong, fanOfSet: state.fanOfSet,
        topContributors: Object.keys(state.setPoints)
          .sort(function (a, b) { return state.setPoints[b] - state.setPoints[a]; })
          .slice(0, 3)
          .map(function (n) { return { name: n, points: state.setPoints[n] }; }),
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalCoins: state.totalCoins, totalComments: state.totalComments,
        totalShares: state.totalShares, totalFollows: state.totalFollows,
        frontRowNames: state.fanOrder.filter(function (n) { return state.fans[n].frontRow; }),
        spotlitNames: state.fanOrder.filter(function (n) { return state.fans[n].spotlitUntil > Date.now(); }),
        phoneLightNames: state.fanOrder.filter(function (n) { return state.fans[n].phoneLight; }),
        amp: D.amp, solos: D.solos, feedbacks: D.feedbacks,
        balladVotes: D.balladVotes, anthemVotes: D.anthemVotes,
        mode: D.mode, modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        rains: D.rains, rainActive: Date.now() < D.hazardUntil,
        umbrella: D.umbrella ? D.umbrella.count : null,
        umbrellaWins: D.umbrellaWins, rainWins: D.rainWins,
        rainInMs: Math.max(0, D.nextRainAt - Date.now()),
        topRainCaller: topOf(D.rainCallers, false),
        lift: D.lift ? D.lift.count : null, liftWins: D.liftWins, liftUsed: D.liftUsed,
        goldenPending: D.goldenPending, pickClaims: D.pickClaims, giftsSeen: D.giftsSeen,
        shield: D.shield, shieldedPenalties: D.shieldedPenalties,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t2 = topOf(D.crew, true);
          return t2 ? { name: t2.name, xp: t2.v, rank: t2.rank } : null; })()
      };
    },
    reset: function () {
      state = freshState();
      resetDepthAll();
      cooldowns.reset();
      bannerEl.classList.add('hidden');
      surferEl.classList.add('hidden');
      store.clear();
      SETTINGS.aiFans.forEach(function (name) {
        addFan({ viewer: { name: name, photoUrl: '' } }, { ai: true });
      });
      renderAll(); renderDepth();
    }
  });
})();

/* ===== PASS-2 JUICE LAYER (presentation only — scoring/mechanics untouched) ===== */
(function(){
'use strict';
var CFG={"scene": "lc-venue", "canvas": "lc-canvas", "feed": "lc-feed", "lb": "lc-leaderboard", "cta": "lc-cta", "a": "#ff9af6", "b": "#86ecff", "glyphs": ["🎸", "✨", "📱", "🎵"], "faces": ["🤘", "🤯", "🔥"], "prompt": "💬 Comment to join the crowd · type SURF to crowd-surf! 🙌", "attract": ["1️⃣ Comment — you're in the crowd!", "2️⃣ Type SURF to ride over the hands 🙌", "3️⃣ 🎁 Big gift = pyro + surf · hype high = ENCORE!"], "fl": {"comment": "🙌 in the crowd!", "giftS": "📱 phone light!", "giftM": "🔦 spotlight + confetti!", "giftL": "🎆 PYRO + SURF!", "like": "❤️ hype!", "share": "🔁 +5% hype!", "follow": "🎟️ front row!"}, "base": 494, "wave": "sawtooth", "gentle": 0,hero:function(s){return [Math.round(s.hype)+'%','🔥 HYPE · '+s.showLevel];},tension:function(s){if(s.hype>=85) return '🎸 ENCORE ZONE — keep the hype up!'; if(s.surfQueue.length>=2) return '🙌 '+s.surfQueue.length+' surfers queued!'; if(s.hype<=20) return '🥶 Hype fading — likes, quick!'; return '';},recapKey:function(s){return 'e'+s.encores+'s'+s.songsPlayed;},recap:function(s){return '🎤 Song #'+s.songsPlayed+' done'+(s.encore?' — ENCORE!':'')+' · encores: '+s.encores;}};
var scene=document.getElementById(CFG.scene); if(!scene||!window.TikLive) return;
if(getComputedStyle(scene).position==='static') scene.style.position='relative';
var cv=document.createElement('canvas'); cv.className='p2-fx'; scene.appendChild(cv);
var ctx=cv.getContext('2d'); var W=0,H=0;
function size(){W=cv.width=scene.clientWidth||1032;H=cv.height=scene.clientHeight||900;}
size(); window.addEventListener('resize',size);
var hero=document.createElement('div');hero.className='p2-hero';
hero.innerHTML='<div class="p2-hero-num">—</div><div class="p2-hero-lab"></div>';scene.appendChild(hero);
var tension=document.createElement('div');tension.className='p2-tension hidden';scene.appendChild(tension);
var prompt=document.createElement('div');prompt.className='p2-prompt';prompt.textContent=CFG.prompt;scene.appendChild(prompt);
var comboEl=document.createElement('div');comboEl.className='p2-combo hidden';scene.appendChild(comboEl);
var recapEl=document.createElement('div');recapEl.className='p2-recap hidden';scene.appendChild(recapEl);
var attract=document.createElement('div');attract.className='p2-attract';
attract.innerHTML='<div class="p2-attract-title">👋 NEW HERE? HOW IT WORKS</div>'+CFG.attract.map(function(s,i){return '<div class="p2-step" data-i="'+i+'">'+s+'</div>';}).join('');
scene.appendChild(attract);
var mute=document.createElement('button');mute.className='p2-mute';mute.title='Sound on/off';
function muteLabel(){mute.textContent=TikLive.audio.isMuted()?'🔇':'🔊';} muteLabel();
mute.addEventListener('click',function(){TikLive.audio.setMuted(!TikLive.audio.isMuted());muteLabel();});
scene.appendChild(mute);
/* --- synth SFX tiers (own scale per game, respects engine mute) --- */
var AC=null;
function tone(f,d,type,g,delay,slide){ if(TikLive.audio.isMuted())return;
 try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)(); if(AC.state==='suspended')AC.resume();
 var t=AC.currentTime+(delay||0),o=AC.createOscillator(),gn=AC.createGain();
 o.type=type||CFG.wave;o.frequency.setValueAtTime(f,t);
 if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);
 gn.gain.setValueAtTime(g||0.05,t);gn.gain.exponentialRampToValueAtTime(0.001,t+d);
 o.connect(gn);gn.connect(AC.destination);o.start(t);o.stop(t+d+0.03);}catch(e){} }
function sfx(kind,tier,chain){ var b=CFG.base,up=Math.pow(2,Math.min(chain||0,8)/12);
 if(kind==='comment')tone(b*1.5*up,0.09,CFG.wave,0.025,0,b*2*up);
 else if(kind==='like')tone(b*2,0.07,'sine',0.02);
 else if(kind==='share'||kind==='follow'){tone(b,0.12,CFG.wave,0.04);tone(b*1.5,0.16,CFG.wave,0.04,0.08);}
 else if(kind==='gift'){ var n=tier==='large'?5:tier==='medium'?3:2;
   for(var i=0;i<n;i++)tone(b*Math.pow(2,[0,4,7,12,16][i]/12)*up,0.22,CFG.wave,0.05,i*0.09);
   if(tier==='large'&&!CFG.gentle)tone(b/2,0.4,'sine',0.09,0,b/4); }
 else if(kind==='recap'){[0,4,7,12].forEach(function(s,i){tone(b*Math.pow(2,s/12),0.35,'triangle',0.055,i*0.13);});}
 else if(kind==='leader')tone(b*2,0.18,'triangle',0.05,0,b*3); }
/* --- particles w/ gravity, floating text, ambient parallax --- */
var parts=[],floats=[],rings=[],shake=0,squash=0,flash=0;
var ambient=[]; for(var i=0;i<26;i++)ambient.push({x:Math.random(),y:Math.random(),d:i%2,ph:Math.random()*6.28,sp:0.4+Math.random()*0.8,g:CFG.glyphs[i%CFG.glyphs.length]});
function burst(x,y,n,power){ for(var i=0;i<n;i++){var a=Math.random()*6.28,v=(0.5+Math.random())*power;
 parts.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-power*0.55,g:CFG.gentle?0.05:0.16+Math.random()*0.08,
 rot:Math.random()*6.28,vr:(Math.random()-0.5)*0.25,life:1,decay:0.012+Math.random()*0.012,
 size:15+Math.random()*19,glyph:CFG.glyphs[(Math.random()*CFG.glyphs.length)|0]});}
 if(parts.length>150)parts.splice(0,parts.length-150); }
function floatText(txt,x,y,big,color){ /* PASS-9 registry claim */
 if(__tlF9.recap())return;
 for(var i=0;i<floats.length;i++)if(floats[i].txt===txt){floats[i].life=1;return;}
 if(floats.length>=4){var old=floats.shift();if(old)__tlF9.release(old.tlId);}
 var used={},lane=0; floats.forEach(function(f){used[f.lane]=1;}); while(used[lane])lane++;
 var fy0=H*0.42-lane*64,cl=__tlF9.claim(cv,W,H,W/2,fy0,Math.max(180,txt.length*(big?27:19)),big?44:34,'juice',txt);
 if(cl&&cl.merged){var mf=floats.filter(function(f){return f.tlId===cl.id;})[0];if(mf)mf.txt=txt+' \u00d7'+cl.count;return;}
 floats.push({txt:txt,x:W/2+(cl?cl.dx:0),y:fy0+(cl?cl.dy:0),lane:lane,life:1,big:!!big,color:color||'#fff',vy:CFG.gentle?-0.55:-1.15,tlId:cl&&cl.id}); }
var gameCanvas=document.getElementById(CFG.canvas);
function applyShake(){ if(!gameCanvas)return;
 var dx=(Math.random()-0.5)*shake,dy=(Math.random()-0.5)*shake;
 var sy=1-squash*0.045,sx=1+squash*0.03;
 gameCanvas.style.transform='translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')';
 gameCanvas.style.transformOrigin='50% 100%'; }
var lastT=performance.now();
function frame(now){ requestAnimationFrame(frame); var dt=Math.min(50,now-lastT)/16.7; lastT=now;
 if(!W||document.hidden)return; ctx.clearRect(0,0,W,H); var t=now/1000;
 /* parallax ambient: far layer small/slow, near layer bigger/faster */
 ambient.forEach(function(p){ var drift=(p.y+t*0.008*p.sp*(p.d?1.8:0.7))%1;
   var x=(p.x+Math.sin(t*p.sp+p.ph)*0.012*(p.d?2:1))*W, y=(CFG.gentle?1-drift:drift)*H;
   ctx.save();ctx.globalAlpha=p.d?0.16:0.08;ctx.font=(p.d?30:18)+'px serif';
   ctx.textAlign='center';ctx.fillText(p.g,x,y);ctx.restore(); });
 /* light sweep */
 var sw=((t*0.05)%1.6)-0.3, grd=ctx.createLinearGradient(sw*W,0,(sw+0.25)*W,H);
 grd.addColorStop(0,'rgba(255,255,255,0)');grd.addColorStop(0.5,'rgba(255,255,255,0.05)');grd.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=grd;ctx.fillRect(0,0,W,H);
 /* anticipation rings */
 rings=rings.filter(function(r){return r.life>0;});
 rings.forEach(function(r){r.life-=0.045*dt;ctx.save();ctx.globalAlpha=Math.max(0,r.life)*0.9;
  ctx.strokeStyle=CFG.a;ctx.lineWidth=5;ctx.beginPath();
  ctx.arc(r.x,r.y,30+(1-r.life)*r.max,0,6.29);ctx.stroke();ctx.restore();});
 /* particles */
 parts=parts.filter(function(p){return p.life>0&&p.y<H+60;});
 parts.forEach(function(p){p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;p.life-=p.decay*dt;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.globalAlpha=Math.min(1,p.life*1.6);
  ctx.font=p.size+'px serif';ctx.textAlign='center';ctx.fillText(p.glyph,0,0);ctx.restore();});
 /* floating score text w/ squash-pop */
 floats=floats.filter(function(f){var k=f.life>0;if(!k)__tlF9.release(f.tlId);return k;});
 floats.forEach(function(f){f.y+=f.vy*dt;f.life-=0.017*dt;__tlF9.update(f.tlId,cv,W,H,f.x,f.y,Math.max(180,f.txt.length*(f.big?27:19)),f.big?44:34);
  var age=1-f.life,pop=age<0.18?0.6+ (age/0.18)*0.55:1.15-Math.min(0.15,(age-0.18)*0.4);
  ctx.save();ctx.translate(f.x,f.y);ctx.scale(pop,2-pop>1.25?1.25:2-pop);
  ctx.globalAlpha=Math.min(1,f.life*2)*__tlF9.fade();ctx.font='900 '+(f.big?42:28)+'px system-ui,sans-serif';
  ctx.textAlign='center';ctx.lineWidth=7;ctx.strokeStyle='rgba(0,0,0,0.65)';
  ctx.strokeText(f.txt,0,0);ctx.fillStyle=f.color;ctx.fillText(f.txt,0,0);ctx.restore();});
 if(flash>0){ctx.fillStyle='rgba(255,240,200,'+(flash*0.35)+')';ctx.fillRect(0,0,W,H);flash-=0.06*dt;}
 if(shake>0.2||Math.abs(squash)>0.02){applyShake();shake*=Math.pow(0.82,dt);squash*=Math.pow(0.80,dt);
  if(shake<=0.2&&Math.abs(squash)<=0.02&&gameCanvas)gameCanvas.style.transform='';}
}
requestAnimationFrame(frame);
/* --- combo chain --- */
var chain=0,lastEv=0,lastBlip=0,interacted=false,idleSince=Date.now();
function bumpCombo(now){ chain=(now-lastEv<3500)?chain+1:1; lastEv=now;
 if(chain>=3){comboEl.textContent=CFG.gentle?('🤍 x'+chain+' TOGETHER'):('🔥 x'+chain+' COMBO');comboEl.classList.remove('hidden');
  comboEl.classList.remove('p2-pop');void comboEl.offsetWidth;comboEl.classList.add('p2-pop');}
 else comboEl.classList.add('hidden'); }
setInterval(function(){ if(Date.now()-lastEv>3500){chain=0;comboEl.classList.add('hidden');}
 /* attract teaching: show until first interaction, re-show after 45s idle */
 var show=!interacted||(Date.now()-idleSince>45000);
 attract.classList.toggle('hidden',!show);
 if(show){var step=((Date.now()/2600)|0)%3;
  attract.querySelectorAll('.p2-step').forEach(function(el,i){el.classList.toggle('on',i===step);});}
},400);
/* --- event reactions: anticipation -> burst -> follow-through --- */
TikLive.on('*',function(ev){ var now=Date.now(); interacted=true; idleSince=now;
 var name=(ev.viewer&&ev.viewer.name)||'Viewer';
 var x=W*(0.25+Math.random()*0.5), y=H*(0.35+Math.random()*0.3);
 if(ev.type==='gift'){ bumpCombo(now); var tier=ev.tier||'small';
   var label=tier==='large'?CFG.fl.giftL:tier==='medium'?CFG.fl.giftM:CFG.fl.giftS;
   var face=tier==='large'?CFG.faces[2]:tier==='medium'?CFG.faces[1]:CFG.faces[0];
   var wind=tier==='large'?450:tier==='medium'?300:0;
   if(wind){rings.push({x:x,y:y,life:1,max:tier==='large'?190:120});
     /* PASS-6: anticipation ring only — name float doubled the pile */}
   setTimeout(function(){ sfx('gift',tier,chain);
     burst(x,y,tier==='large'?22:tier==='medium'?13:7,tier==='large'?7.5:tier==='medium'?5:3.2);
     floatText(name+' '+label,x,y-40,tier!=='small',tier==='large'?CFG.a:'#fff');
     if(!CFG.gentle){shake=tier==='large'?16:tier==='medium'?8:3;squash=tier==='large'?1:0.55;}
     else squash=0.25;
     if(tier==='large')flash=1;
     hero.classList.remove('p2-pop');void hero.offsetWidth;hero.classList.add('p2-pop');
   },wind);
 } else if(ev.type==='comment'){ bumpCombo(now);
   if(now-lastBlip>350){sfx('comment',null,chain);lastBlip=now;}
   burst(x,y,4,2.0); if(chain%2===1)floatText(name+' '+CFG.fl.comment,x,y,false,CFG.b);
 } else if(ev.type==='like'){ if(now-lastBlip>600){sfx('like');lastBlip=now;}
   burst(W*(0.15+Math.random()*0.7),H*0.75,Math.min(10,3+((ev.count||1)/10|0)),2.6);
 } else if(ev.type==='share'||ev.type==='follow'){ bumpCombo(now); sfx(ev.type,null,chain);
   burst(x,y,16,4.2); floatText(name+' '+(ev.type==='share'?CFG.fl.share:CFG.fl.follow),x,y-30,true,CFG.b);
   squash=CFG.gentle?0.2:0.6;
 } else if(ev.type==='join'){ floatText('👋 '+name,x,H*0.8,false,'#fff'); }
});
/* --- hero counter (count-up tween), tension, recap, rank-change --- */
var lastLeaderFloat=0; var heroNum=hero.querySelector('.p2-hero-num'),heroLab=hero.querySelector('.p2-hero-lab');
var shownVal=null,targetVal=null,prevRecapKey=null,prevLeader='',recapTimer=0;
function state(){ try{return window.__tiklive.state();}catch(e){return null;} }
setInterval(function(){ var s=state(); if(!s)return;
 try{ var h=CFG.hero(s); heroLab.textContent=h[1];
   var m=String(h[0]).match(/-?\d[\d,]*/);
   if(m&&String(h[0]).replace(/[\d,]+/g,'#').split('#').length<=2){
     targetVal=parseFloat(m[0].replace(/,/g,''));
     if(shownVal===null)shownVal=targetVal;
     heroNum.dataset.tpl=String(h[0]).replace(/[\d,]+/,'{n}');
   } else { heroNum.textContent=h[0]; shownVal=targetVal=null; }
 }catch(e){}
 try{ var tn=CFG.tension(s)||'';
   tension.textContent=tn; tension.classList.toggle('hidden',!tn);
 }catch(e){}
 try{ var k=CFG.recapKey(s);
   if(prevRecapKey!==null&&k&&k!==prevRecapKey){ var txt=CFG.recap(s);
     recapEl.textContent=txt; recapEl.classList.remove('hidden');
     recapEl.classList.remove('p2-pop');void recapEl.offsetWidth;recapEl.classList.add('p2-pop');
     sfx('recap'); burst(W*0.18,H*0.55,CFG.gentle?10:24,6); burst(W*0.82,H*0.55,CFG.gentle?10:24,6);
     if(!CFG.gentle)shake=10; flash=0.8;
     clearTimeout(recapTimer); recapTimer=setTimeout(function(){recapEl.classList.add('hidden');},5200);
   }
   if(k)prevRecapKey=k; else if(prevRecapKey===null)prevRecapKey='';
 }catch(e){}
 var lb=document.getElementById(CFG.lb);
 if(lb&&lb.children.length){ var lead=(lb.children[0].textContent||'').replace(/\s+/g,' ').trim();
   if(prevLeader&&lead&&lead!==prevLeader){ lb.classList.remove('p2-rankflash');void lb.offsetWidth;
     lb.classList.add('p2-rankflash'); if(Date.now()-lastLeaderFloat>3000){lastLeaderFloat=Date.now();floatText(CFG.gentle?'🕊️ with gratitude':'👑 NEW LEADER!',W/2,H*0.30,true,CFG.a);sfx('leader');} }
   if(lead)prevLeader=lead; }
},300);
setInterval(function(){ if(targetVal===null||shownVal===null)return;
 var d=targetVal-shownVal; if(Math.abs(d)<0.6){shownVal=targetVal;}
 else shownVal+=d*(Math.abs(d)>25?0.65:0.38);
 heroNum.textContent=(heroNum.dataset.tpl||'{n}').replace('{n}',Math.round(shownVal).toLocaleString('en-US'));
},50);
})();

/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // stage glow + beams + speaker stacks
  E(700,1520,330,130,'rgba(168,85,247,.28)');
  poly([[430,1445],[520,1445],[700,1660],[560,1660]],'rgba(56,189,248,.16)');
  poly([[880,1445],[970,1445],[840,1660],[700,1660]],'rgba(244,114,182,.16)');
  speakerStack(375,1650,1); speakerStack(1010,1650,1);
  ground(1655,'#1e1b4b','#0b0620','rgba(192,132,252,.25)');
  barrier(545,1715); barrier(855,1715);
  // crowd foreground heads + raised hands/phones
  for(var i=0;i<11;i++){var cx=345+i*70,cy=1815+((i*37)%46)+Math.sin(t*3+i)*5;C(cx,cy,27,['#f2c49b','#c68642','#8d5524','#ffdbac'][i%4]);E(cx,cy+52,34,30,['#dc2626','#2563eb','#16a34a','#9333ea','#ea580c'][i%5]);if(i%3===0){L(cx+24,cy+18,cx+40,cy-52,11,['#f2c49b','#c68642'][i%2]);R(cx+28,cy-86,25,40,5,'#e0f2fe');}}
  guitarist(520,1732,.95,t);
  stall(985,1745,'#7c3aed','👕');
  for(var j=0;j<26;j++)C(330+((j*211)%720),1600+((j*71)%150),4,['#f472b6','#facc15','#38bdf8','#4ade80'][j%4]);
  sign(185,1621,310,66,'🎸 ELECTRIC HEARTS','#2e1065','#f0abfc'); // PASS-22 clear-zone sign, drawn last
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
