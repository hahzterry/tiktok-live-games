/* Singing Cat — a cute cat performs on a small stage and sings,
   changes costume, or reacts every time a viewer sends a gift.
   Reaction/entertainment game: no win/lose in the prompt, so a
   configurable set goal (songs per set) gives each set a finale
   ceremony, then an encore set starts. Songs are original meow
   melodies in 20 languages, sung with the engine synth — no
   copyrighted songs, no external audio. */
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
    gameId: '106-singing-cat',
    // Performance structure (suggested defaults — not stated on page).
    goalSongsPerSet: 3,           // TEST-SHORTENED (real: 20 = song of
                                  // the hour; optional session goal)
    finaleMs: 3600,               // TEST-SHORTENED (real: 15000 recap)
    tickMs: 120,
    // One performance per gift, FIFO queue. Queue shows queueMax;
    // overflow carries with a "queued" badge — never dropped.
    queueMax: 5,
    performanceMs: {              // TEST-SHORTENED (real: 15000-30000)
      small: 1500, medium: 2000, large: 2700
    },
    // Higher-value gifts = showstopper (costume + dance + spotlight).
    showstopperCoins: 500,        // large tier threshold, editable
    // Same-viewer gifts inside this window merge into one longer
    // performance instead of flooding the queue.
    coalesceMs: 2500,             // TEST-SHORTENED (real: 5000)
    coalesceExtraMs: 700,
    // Likes: one reaction per likesPerReaction, rate-limited.
    likesPerReaction: 100,
    reactionRateMs: 1500,         // TEST-SHORTENED (real: 3000)
    // Song requests: comment containing "sing" (+ optional language
    // name) joins the request queue; request mode plays the
    // most-requested language next.
    requestMode: true,
    requestKeyword: 'sing',
    // Idle behaviour + unattended fallback: after idleSongMs with no
    // gift she sings a short idle song so the screen is never dead.
    // Streamer "Sing now" pre-empts; gifts never trigger the fallback.
    idleEnabled: true,
    idleSongMs: 30000,            // TEST-SHORTENED (real: 90000)
    showNames: true,              // gifter name/photo banner toggle
    rngSeed: 106,
    randomizeSeedOnLoad: false,
    leaderboardRows: 4,
    saveIntervalMs: 30000
  };

  // 20 languages, one original meow melody each. `notes` are semitone
  // offsets from the base pitch; `lyric` is the on-screen meow line.
  var SONGS = [
    { lang: 'English',    flag: '🇬🇧', title: 'Meow Over the Rooftops', lyric: 'meow meow, moonlight meow ♪', base: 523, notes: [0, 4, 7, 12, 7, 4, 2, 0] },
    { lang: 'Spanish',    flag: '🇪🇸', title: 'Miau de Medianoche',     lyric: 'miau miau, luna miau ♪',     base: 494, notes: [0, 3, 7, 10, 7, 3, 5, 0] },
    { lang: 'French',     flag: '🇫🇷', title: 'Miaou à Paris',          lyric: 'miaou miaou, bonsoir ♪',     base: 466, notes: [0, 4, 9, 12, 9, 4, 7, 0] },
    { lang: 'German',     flag: '🇩🇪', title: 'Miau am Rhein',          lyric: 'miau miau, guten Abend ♪',   base: 440, notes: [0, 7, 12, 7, 4, 7, 2, 0] },
    { lang: 'Italian',    flag: '🇮🇹', title: 'Miao sotto la Luna',     lyric: 'miao miao, bella luna ♪',    base: 587, notes: [0, 4, 7, 11, 12, 11, 7, 4] },
    { lang: 'Portuguese', flag: '🇧🇷', title: 'Miau do Rio',            lyric: 'miau miau, samba miau ♪',    base: 554, notes: [0, 2, 4, 7, 9, 7, 4, 2] },
    { lang: 'Japanese',   flag: '🇯🇵', title: 'Nyaa Sakura',            lyric: 'nyaa nyaa, sakura ♪',        base: 659, notes: [0, 2, 5, 7, 12, 7, 5, 2] },
    { lang: 'Korean',     flag: '🇰🇷', title: 'Yaong Seoul',            lyric: 'yaong yaong, sarang ♪',      base: 622, notes: [0, 4, 7, 9, 12, 9, 7, 4] },
    { lang: 'Hindi',      flag: '🇮🇳', title: 'Myaun Monsoon',          lyric: 'myaun myaun, baarish ♪',     base: 415, notes: [0, 1, 4, 7, 8, 7, 4, 1] },
    { lang: 'Arabic',     flag: '🇪🇬', title: 'Maww over Cairo',        lyric: 'maww maww, layl maww ♪',     base: 392, notes: [0, 1, 4, 5, 8, 5, 4, 1] },
    { lang: 'Russian',    flag: '🇷🇺', title: 'Myau in the Snow',       lyric: 'myau myau, sneg myau ♪',     base: 349, notes: [0, 3, 5, 7, 10, 7, 5, 3] },
    { lang: 'Turkish',    flag: '🇹🇷', title: 'Miyav Istanbul',         lyric: 'miyav miyav, deniz ♪',       base: 370, notes: [0, 2, 3, 7, 8, 7, 3, 2] },
    { lang: 'Dutch',      flag: '🇳🇱', title: 'Miauw Amsterdam',        lyric: 'miauw miauw, gracht ♪',      base: 466, notes: [0, 4, 7, 4, 9, 7, 4, 0] },
    { lang: 'Polish',     flag: '🇵🇱', title: 'Miau Warsaw',            lyric: 'miau miau, Wisła ♪',         base: 440, notes: [0, 3, 7, 12, 10, 7, 3, 0] },
    { lang: 'Swedish',    flag: '🇸🇪', title: 'Mjau Midsummer',         lyric: 'mjau mjau, sommar ♪',        base: 587, notes: [0, 4, 7, 12, 14, 12, 7, 4] },
    { lang: 'Thai',       flag: '🇹🇭', title: 'Meow Bangkok Nights',    lyric: 'meow meow, raatri ♪',        base: 523, notes: [0, 2, 4, 9, 7, 4, 2, 0] },
    { lang: 'Vietnamese', flag: '🇻🇳', title: 'Meo Saigon',             lyric: 'meo meo, dem meo ♪',         base: 494, notes: [0, 3, 5, 10, 7, 5, 3, 0] },
    { lang: 'Indonesian', flag: '🇮🇩', title: 'Meong Jakarta',          lyric: 'meong meong, malam ♪',       base: 554, notes: [0, 2, 7, 9, 12, 9, 7, 2] },
    { lang: 'Greek',      flag: '🇬🇷', title: 'Niau Aegean',            lyric: 'niau niau, thalassa ♪',      base: 415, notes: [0, 1, 5, 7, 8, 7, 5, 1] },
    { lang: 'Ukrainian',  flag: '🇺🇦', title: 'Nyav Kyiv',              lyric: 'nyav nyav, richka ♪',        base: 466, notes: [0, 3, 7, 10, 12, 10, 7, 3] }
  ];
  var COSTUMES = ['🕶️', '👑', '🎀', '🦸', '🎩', '🌸', '⭐', '🧣', '🎧', '🪩'];

  // ------------------------------------------------------------ state
  var state = freshState();
  /* pass14: host goal target (config 0/unset = original default) */
  var goalDefault14 = SETTINGS.goalSongsPerSet;
  function refreshGoal14() { var v = (window.TikLive && typeof TikLive.goalTarget === 'function') ? TikLive.goalTarget(goalDefault14) : goalDefault14;
    SETTINGS.goalSongsPerSet = (isFinite(v) && v > 0) ? Math.max(1, Math.round(v)) : goalDefault14; }
  refreshGoal14();
  function freshState() {
    return {
      phase: 'idle',              // idle -> singing -> finale -> idle …
      setNumber: 1,
      songsThisSet: 0, songsTotal: 0,
      queue: [],                  // performances, FIFO, never dropped
      current: null,              // {viewer,song,tier,endsAt,costume}
      finaleEndsAt: 0,
      costumeIdx: 0, costume: '',
      requests: {},               // lang -> {count, viewers:{}}
      requesters: {},             // name -> lang
      gifters: {},                // name -> coins this set
      viewers: {}, friends: [],   // new-friends strip
      likeBank: 0, reactions: 0, lastReactionAt: 0,
      lastGiftAt: Date.now(), lastIdleSongAt: Date.now(),
      setsDone: 0, bestSetCoins: 0, // persisted
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      rngState: SETTINGS.randomizeSeedOnLoad
        ? (Date.now() % 2147483647) : SETTINGS.rngSeed
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var giftersBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var goalBar = TikLive.progressBar('🎯 SET GOAL — songs to the finale');
  var $ = function (id) { return document.getElementById(id); };
  $('sc-feed').appendChild(feed.root);
  $('sc-gifters').appendChild(giftersBoard.root);
  $('sc-goal-bar').appendChild(goalBar.root);

  // ------------------------------------------------------------ helpers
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
  function setMoment(t) { $('sc-moment').textContent = t; }
  function setStatus(t) { $('sc-status').textContent = t; }
  function setLast(t) { $('sc-last').textContent = t; }
  function burst(emoji) {
    var fx = $('sc-fx');
    for (var i = 0; i < 8; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'sc-burst';
          s.textContent = [emoji, '🎵', '✨'][i % 3];
          s.style.left = (8 + Math.random() * 84) + '%';
          s.style.top = (12 + Math.random() * 38) + '%';
          s.style.fontSize = (40 + Math.random() * 38) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 110);
      })(i);
    }
  }
  function topOf(map) {
    var best = null;
    Object.keys(map).forEach(function (n) {
      if (!best || map[n] > map[best]) best = n;
    });
    return best;
  }
  function songByLang(lang) {
    for (var i = 0; i < SONGS.length; i++) {
      if (SONGS[i].lang.toLowerCase() === String(lang).toLowerCase()) {
        return SONGS[i];
      }
    }
    return null;
  }
  function pickSong() {
    // Request mode: most-requested language plays next. A requested
    // language with no song falls back to a default song (flag shown).
    if (SETTINGS.requestMode) {
      var best = null;
      Object.keys(state.requests).forEach(function (lang) {
        if (!best || state.requests[lang].count >
            state.requests[best].count) best = lang;
      });
      if (best && state.requests[best].count > 0) {
        var song = songByLang(best) || SONGS[0];
        delete state.requests[best];
        return song;
      }
    }
    return SONGS[Math.floor(rng() * SONGS.length)];
  }
  function singMelody(song, durationMs) {
    // Pitched meow vocal synth via the engine audio bus: each note is
    // a short beep with a meow-like pitch scoop approximated by two
    // quick tones. Mute toggle silences this; animation continues.
    var step = durationMs / song.notes.length;
    song.notes.forEach(function (semi, i) {
      var freq = song.base * Math.pow(2, semi / 12);
      setTimeout(function () {
        TikLive.audio.beep(Math.round(freq * 0.92), Math.round(step * 0.45));
        setTimeout(function () {
          TikLive.audio.beep(Math.round(freq), Math.round(step * 0.6));
        }, Math.round(step * 0.3));
        $('sc-lyrics').textContent = '♪ ' + song.lyric + ' ♪';
        $('sc-cat').className = i % 2 ? 'sing-b' : 'sing-a';
      }, Math.round(i * step));
    });
  }

  // ------------------------------------------------------------ performance
  function queuePerformance(viewer, tier, coins, opts) {
    // Coalesce rapid same-viewer gifts into one longer performance.
    var t = now();
    var tail = state.queue[state.queue.length - 1];
    if (tail && tail.viewer.name === viewer.name &&
        t - tail.at < SETTINGS.coalesceMs) {
      tail.extraMs += SETTINGS.coalesceExtraMs;
      tail.coins += coins;
      if (opts && opts.spotlight) tail.spotlight = true; // depth encore
      if (coins >= SETTINGS.showstopperCoins) tail.tier = 'large';
      setMoment('🎁 ' + viewer.name +
        "'s gifts merged into one longer performance!");
      render();
      return;
    }
    state.queue.push({ viewer: viewer, tier: tier, coins: coins,
      at: t, extraMs: 0, spotlight: !!(opts && opts.spotlight) });
    if (state.queue.length > SETTINGS.queueMax) {
      setMoment('🧾 ' + viewer.name + ' is queued (#' +
        (state.queue.length) + ') — every gift gets its song.');
    }
    maybeStart();
    render();
  }
  function maybeStart() {
    if (state.current || !state.queue.length) return;
    if (state.phase === 'finale') return; // queue carries past finale
    startPerformance(state.queue.shift());
  }
  function startPerformance(perf) {
    var song = pickSong();
    var showstopper = perf.coins >= SETTINGS.showstopperCoins ||
      perf.tier === 'large' || perf.spotlight; // depth encore spotlight
    var duration = Math.round((SETTINGS.performanceMs[perf.tier] +
      perf.extraMs) * depthDelta().tempoMult); // depth JAZZ/POP tempo
    if (perf.tier !== 'small' || showstopper) {
      state.costumeIdx = (state.costumeIdx + 1) % COSTUMES.length;
      state.costume = COSTUMES[state.costumeIdx];
    }
    state.current = { viewer: perf.viewer, song: song, tier: perf.tier,
      showstopper: showstopper, endsAt: now() + duration,
      durationMs: duration };
    state.phase = 'singing';
    $('sc-scene').className = showstopper ? 'showstopper' : 'singing';
    $('sc-banner').textContent = showstopper
      ? '🌟 SHOWSTOPPER for ' + perf.viewer.name + '! 🌟'
      : '🎤 Now singing for ' + perf.viewer.name + '!';
    $('sc-banner').className = showstopper ? 'showstopper' : '';
    $('sc-song-title').textContent = song.flag + ' "' + song.title +
      '" — ' + song.lang;
    $('sc-gifter').innerHTML = SETTINGS.showNames
      ? TikLive.avatarHTML(perf.viewer, 64) + '<span>for <b>' +
        TikLive.escapeHtml(perf.viewer.name) + '</b></span>' : '';
    setStatus(showstopper
      ? '🌟 Costume, dance and spotlight — the full showstopper!'
      : '🎵 She sings ' + song.lang + ' for ' + perf.viewer.name + '.');
    setMoment('🎤 ' + song.flag + ' ' + song.title + ' · costume ' +
      (state.costume || 'none') + ' · queue ' + state.queue.length);
    feed.push({ viewer: perf.viewer, text: '🎤 Singing ' + song.flag +
      ' ' + song.lang + ' for ' + perf.viewer.name + '.' });
    singMelody(song, duration);
    burst(showstopper ? '🌟' : '🎵');
    render();
  }
  function finishPerformance() {
    var done = state.current;
    state.current = null;
    state.songsThisSet++;
    state.songsTotal++;
    $('sc-cat').className = '';
    if (state.songsThisSet >= SETTINGS.goalSongsPerSet) {
      finale(done);
      return;
    }
    state.phase = 'idle';
    $('sc-scene').className = '';
    $('sc-banner').textContent = '🎁 GIFT = A SONG WITH YOUR NAME ON IT!';
    $('sc-banner').className = '';
    $('sc-song-title').textContent = '🎵 ' + state.songsThisSet + ' / ' +
      SETTINGS.goalSongsPerSet + ' songs this set — gift for the next!';
    $('sc-lyrics').textContent = '♪ mrrp… ♪';
    $('sc-gifter').innerHTML = '';
    setStatus('🐾 Song done! She bows and watches the chat…');
    maybeStart();
    if (typeof checkComeback === 'function') checkComeback(); // depth
    render();
  }
  function finale(lastPerf) {
    state.phase = 'finale';
    state.finaleEndsAt = now() + SETTINGS.finaleMs;
    state.setsDone++;
    var setCoins = Object.keys(state.gifters).reduce(function (s, n) {
      return s + state.gifters[n];
    }, 0);
    if (setCoins > state.bestSetCoins) state.bestSetCoins = setCoins;
    $('sc-scene').className = 'showstopper';
    $('sc-banner').textContent = '🏆 SET #' + state.setNumber +
      ' COMPLETE — FINALE!';
    $('sc-banner').className = 'showstopper';
    $('sc-ceremony').classList.remove('hidden');
    var top = topOf(state.gifters);
    $('sc-ceremony-face').innerHTML = top
      ? TikLive.avatarHTML(state.viewers[top] || { name: top }, 130)
      : '<span style="font-size:110px">🐱</span>';
    // Hourly-recap style strip: top 3 gifters of the set.
    var top3 = Object.keys(state.gifters).sort(function (a, b) {
      return state.gifters[b] - state.gifters[a];
    }).slice(0, 3);
    $('sc-ceremony-sub').innerHTML =
      '🎵 ' + state.songsThisSet + ' songs this set · ' +
      state.songsTotal + ' all-time · set #' + state.setNumber + '<br>' +
      (top3.length ? '🎁 Top gifters: ' + top3.map(function (n) {
        return '<b>' + TikLive.escapeHtml(n) + '</b> (' +
          state.gifters[n] + ')';
      }).join(' · ') + '<br>' : '') +
      (lastPerf ? '🎤 Finale song for ' +
        TikLive.escapeHtml(lastPerf.viewer.name) + '<br>' : '') +
      'Encore set starting soon' +
      (state.queue.length ? ' — ' + state.queue.length +
        ' queued songs carry over…' : '…');
    renderStandings(top3);
    TikLive.audio.fanfare();
    burst('🏆');
    save();
    render();
  }
  function renderStandings(top3) {
    var medals = ['🥇', '🥈', '🥉'];
    $('sc-ceremony-stand').innerHTML = top3.map(function (n, i) {
      return '<div class="sc-stand' + (i === 0 ? ' first' : '') +
        '"><span class="sc-stand-medal">' + medals[i] + '</span>' +
        TikLive.avatarHTML(state.viewers[n] || { name: n }, 72) +
        '<span class="sc-stand-name">' + TikLive.escapeHtml(n) +
        '</span><span class="sc-stand-val">' + state.gifters[n] +
        ' coins</span></div>';
    }).join('');
  }
  function startEncore() {
    refreshGoal14(); /*pass14 goal*/
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.comebackUsed = false; } // depth ENCORE re-arms per set
    state.setNumber++;
    state.songsThisSet = 0;
    state.gifters = {};
    state.phase = 'idle';
    $('sc-ceremony').classList.add('hidden');
    $('sc-scene').className = '';
    $('sc-banner').textContent = '🎁 ENCORE SET #' + state.setNumber +
      ' — GIFT = A SONG!';
    $('sc-banner').className = '';
    $('sc-song-title').textContent = '🎵 Send a gift to make me sing!';
    $('sc-lyrics').textContent = '♪ mrrp… ♪';
    $('sc-gifter').innerHTML = '';
    feed.push({ viewer: null, text: '🎤 Encore set #' + state.setNumber +
      ' begins.' });
    maybeStart(); // queued performances carry over, never dropped
    render();
  }

  // ------------------------------------------------------------ tick
  function tick() {
    var t = now();
    if (state.phase === 'singing' && state.current &&
        t >= state.current.endsAt) finishPerformance();
    if (state.phase === 'finale' && t >= state.finaleEndsAt) startEncore();
    // Idle fallback song (never triggered by a gift; streamer
    // "Sing now" pre-empts by starting a performance immediately).
    if (state.phase === 'idle' && SETTINGS.idleEnabled &&
        !state.current && !state.queue.length &&
        t - state.lastGiftAt >= SETTINGS.idleSongMs &&
        t - state.lastIdleSongAt >= SETTINGS.idleSongMs) {
      state.lastIdleSongAt = t;
      var song = SONGS[Math.floor(rng() * SONGS.length)];
      $('sc-song-title').textContent = song.flag + ' idle hum: "' +
        song.title + '" — gift for a full song!';
      singMelody(song, 1600);
      setStatus('🐾 Idle hum in ' + song.lang +
        ' — send a gift to make her really sing!');
    }
    render();
  }

  /* ---- DEPTH PASS (bespoke singing-cat; stage loop unchanged):
     Harmony charge — likes (+1 per 10), chat/requests (+3, 5s
     per-viewer gate) and PURR pumps (+6, 5s) raise it, gifts
     (+6/+10/+14 by tier), shares and follows (+5) too; at 60-99
     PURR claims it: a free encore verse — a costume song with
     showstopper spotlight queued FIFO for the claimer (counts
     toward the set like any song, coalesces like any performance).
     At 100 unspent a HAIRBALL: set progress -1 song floored at 0
     and the costume comes off — queued songs are never dropped
     and songsTotal is never taken. JAZZ vs POP tempo vote, first
     to 3 distinct, switchable, 45s (jazz: performances x1.3
     longer and each song request counts double; pop: performances
     x0.7 and likes raise harmony double). DOG BARK hazard: 3
     distinct viewers chanting BARK (or the periodic armed bark,
     3+ viewers seen) vs HUSH x3 distinct in 8s (+10 harmony) or
     it bites (harmony -15, all pending requests scattered).
     ENCORE x3 comeback: opens once per set when the stage is
     quiet one song from the finale, or after 40s with no gift —
     ENCORE x3 distinct queues a free spotlight costume song for
     the first shouter, re-armed each encore set. A GOLDEN BELL
     to claim (BELL: shield vs the next hairball/bark bite, golden
     crown costume, heart-eyes) every 5 gifts. Fan XP ranks
     persisted in localStorage. All depth words exact-match
     (case-insensitive) and are intercepted BEFORE the base comment
     handler — and none of them contains "sing", so a depth word
     can never trigger a song request; inactive HUSH/ENCORE/BELL
     are no-ops with no XP. ---- */
  var FAN_KEY = TikLive.roomKey('106-singing-cat-fans');
  var D = { charge: 0, purrClaims: 0, overflows: 0, overflowUntil: 0,
    jazzVotes: 0, popVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, hush: null,
    hushWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    goldenPending: 0, bellClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    fans: {}, rankUps: 0, chatAt: {}, purrAt: {} };
  try { var savedFans = JSON.parse(localStorage.getItem(FAN_KEY) || '{}');
    if (savedFans && typeof savedFans === 'object') D.fans = savedFans; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Kitten', 'Purr Pal', 'Meow Regular', 'Harmony Star', 'Cat Diva Legend'];
  function saveFans() { try { localStorage.setItem(FAN_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the fan club.' }); }
    saveFans();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  function depthDelta() {
    var d = { tempoMult: 1, requestWeight: 1, likeMult: 1 };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'jazz') { d.tempoMult = 1.3; d.requestWeight = 2; }
    else if (D.mode === 'pop') { d.tempoMult = 0.7; d.likeMult = 2; }
    return d;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '🔔 The golden bell shields her from the ' + reason + '.' });
    renderDepth();
    return true;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '😻💨 Harmony hit 100 unspent — HAIRBALL!' });
      if (!consumeShield('hairball')) {
        if (state.phase !== 'finale') {
          state.songsThisSet = Math.max(0, state.songsThisSet - 1);
          state.costume = '';
        }
        setMoment('💨 HAIRBALL! Set progress -1 song (floored at 0), costume off — claim PURR at 60-99!');
        feed.push({ viewer: null, text: '💨 Hairball: set progress -1 song (floored at 0), costume off (queued songs and all-time total safe).' });
        TikLive.audio.sad();
        render();
      }
    } else D.charge += n;
    renderDepth();
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback || D.comebackUsed) return;
    if (state.phase !== 'idle' || state.current || state.queue.length) return;
    var nearGoal = state.songsThisSet > 0 &&
      state.songsThisSet >= SETTINGS.goalSongsPerSet - 1;
    var longIdle = Date.now() - state.lastGiftAt >= 40000;
    if (!nearGoal && !longIdle) return;
    D.comeback = { by: {}, count: 0, voters: [] };
    feed.push({ viewer: null, text: '🌟 ' + (nearGoal
      ? 'One song from the finale and the stage is quiet'
      : 'The stage has been quiet a while') +
      ' — chat comeback: ENCORE x3 for a free spotlight song!' });
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.hush = { by: {}, count: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    setMoment('🐶 A DOG BARKS offstage! Chat HUSH x3 in 8s!');
    feed.push({ viewer: null, text: '🐶 DOG BARK' +
      (caller ? ' (called in by ' + caller + ')' : '') +
      ' — chat: HUSH x3 in 8s or the bark scatters the requests!' });
    renderDepth();
  }
  function hazardBite() {
    D.hush = null; D.hazardWins++;
    if (consumeShield('bark')) return;
    D.charge = Math.max(0, D.charge - 15);
    state.requests = {}; state.requesters = {};
    setMoment('🐶 The bark bites — harmony -15, pending requests scattered!');
    feed.push({ viewer: null, text: '🐶 Bark bite: harmony -15, all pending song requests scattered (queued songs safe).' });
    TikLive.audio.sad();
    render();
  }
  function resetDepthAll() {
    D.charge = 0; D.purrClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.jazzVotes = 0; D.popVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.hush = null;
    D.hushWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.goldenPending = 0; D.bellClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0;
    D.fans = {}; D.rankUps = 0; D.chatAt = {}; D.purrAt = {};
    try { localStorage.removeItem(FAN_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { purr: document.getElementById('d-purr'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.purr, '💨 HAIRBALL!', 'd-bad');
    else set(dEls.purr, D.charge >= 60 ? '😻 PURR ' + D.charge + '!' : '😻 purr ' + D.charge + '/60',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🎷JAZZ ' + D.jazzVotes + '·🎤POP ' + D.popVotes +
      (D.mode === 'jazz' ? ' 🎷' : D.mode === 'pop' ? ' 🎤' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🤫 HUSH ' + (D.hush ? D.hush.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context, '🌟 ENCORE ' + D.comeback.count + '/3', 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🐶 BARK ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🔔 BELL ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🔔 golden shield up', 'd-ready');
    else set(dEls.context, '🔔 bell ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Fan Club XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    rememberViewer(ev.viewer);
    if (word === 'PURR') {
      if (D.charge >= 60) {
        D.charge = 0; D.purrClaims++; awardXP(ev.viewer, 10);
        burst('😻');
        feed.push({ viewer: null, text: '😻 PURR! ' + name +
          ' claims the harmony — a free encore verse in the spotlight!' });
        setMoment('😻 PURR! ' + name + ' wins an encore verse!');
        TikLive.audio.fanfare();
        queuePerformance(rememberViewer(ev.viewer), 'medium', 0, { spotlight: true });
        render();
      } else if (Date.now() - (D.purrAt[name] || 0) >= 5000) {
        D.purrAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '😻 purrs along — harmony ' +
          (D.charge + 6) + '/60 (PURR claims at 60-99).' });
        addCharge(6);
      }
    } else if (word === 'JAZZ' || word === 'POP') {
      var vside = word === 'JAZZ' ? 'jazz' : 'pop';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'jazz') D.jazzVotes--; else if (prev === 'pop') D.popVotes--;
        D.voters[name] = vside;
        if (vside === 'jazz') D.jazzVotes++; else D.popVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (vside === 'jazz' ? '🎷 JAZZ' : '🎤 POP') +
          ' — JAZZ ' + D.jazzVotes + ' · POP ' + D.popVotes +
          ' (first to 3 sets the tempo).' });
        if (D.jazzVotes >= 3 || D.popVotes >= 3) {
          D.mode = D.jazzVotes >= 3 ? 'jazz' : 'pop';
          D.modeUntil = Date.now() + 45000;
          D.jazzVotes = 0; D.popVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'jazz'
            ? '🎷 JAZZ tempo for 45s — songs run longer and each request counts double!'
            : '🎤 POP tempo for 45s — snappy songs and likes raise harmony double!' });
          render();
        }
      }
    } else if (word === 'BARK') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🐶 the dog stays quiet — no bark right now.' });
      else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else feed.push({ viewer: ev.viewer, text: '🐶 BARK ' + D.chantVotes +
          '/3 — a dog stirs offstage…' });
      }
    } else if (word === 'HUSH') {
      if (Date.now() < D.hazardUntil && D.hush && !D.hush.by[name]) {
        D.hush.by[name] = 1; D.hush.count++;
        awardXP(ev.viewer, 5);
        if (D.hush.count >= 3) {
          D.hazardUntil = 0; D.hush = null; D.hushWins++;
          setMoment('🤫 HUSH — the dog settles, she sings on!');
          feed.push({ viewer: null, text: '🤫 HUSH — chat settles the dog, +10 harmony.' });
          addCharge(10);
        } else feed.push({ viewer: ev.viewer, text: '🤫 HUSH ' + D.hush.count + '/3 — settle the dog!' });
      }
    } else if (word === 'ENCORE') {
      if (D.comeback && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var voters = D.comeback.voters;
          D.comeback = null; D.comebackUsed = true; D.comebackWins++;
          burst('🌟');
          feed.push({ viewer: null, text: '🌟 ENCORE — chat comeback! ' +
            voters.join(', ') + ' shout her back: a free spotlight song for ' + voters[0] + '!' });
          setMoment('🌟 ENCORE! Chat shouts her back on stage!');
          TikLive.audio.fanfare();
          queuePerformance(rememberViewer({ name: voters[0], photoUrl: '' }),
            'medium', 0, { spotlight: true });
          render();
        } else feed.push({ viewer: ev.viewer, text: '🌟 ENCORE ' + D.comeback.count + '/3 — keep shouting…' });
      }
    } else if (word === 'BELL') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.bellClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        state.costumeIdx = COSTUMES.indexOf('👑');
        state.costume = '👑';
        state.reactions++;
        $('sc-eyes').textContent = '😻';
        setTimeout(function () { $('sc-eyes').textContent = ''; }, 1400);
        burst('🔔');
        feed.push({ viewer: null, text: '🔔 ' + name +
          ' claims the GOLDEN BELL — golden crown, heart-eyes, and its shine shields her from the next hairball or bark.' });
        setMoment('🔔 GOLDEN BELL! ' + name + ' rings the golden bell!');
        TikLive.audio.fanfare();
        render();
      }
    }
    renderDepth();
  }
  function depthGift(ev) {
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '🔔 A GOLDEN BELL glints on stage — chat: BELL to claim it!' });
    }
    var tier = ev.tier || TikLive.tier(ev.coins);
    awardXP(ev.viewer, tier === 'small' ? 5 : tier === 'medium' ? 8 : 20);
    addCharge(tier === 'small' ? 6 : tier === 'medium' ? 10 : 14);
  }
  function depthChat(viewer, isRequest) {
    if (Date.now() - (D.chatAt[viewer.name] || 0) >= 5000) {
      D.chatAt[viewer.name] = Date.now();
      awardXP(viewer, isRequest ? 2 : 1);
      addCharge(3); // depth: chat/requests raise harmony
    }
  }
  renderDepth();
  // depth: periodic bark, hazard expiry, tempo expiry, comeback watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var t = Date.now();
    if (Object.keys(state.viewers).length >= 3 && state.phase !== 'finale' &&
        t >= D.nextHazardAt && t >= D.hazardUntil && t - D.lastHazardAt >= 20000) startHazard(null);
    if (D.hush && t >= D.hazardUntil) hazardBite();
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  var likeMeter = TikLive.createLikeMeter(700, function (batch) {
    state.likeBank += batch;
    var t = now();
    if (state.likeBank >= SETTINGS.likesPerReaction &&
        t - state.lastReactionAt >= SETTINGS.reactionRateMs) {
      state.likeBank -= SETTINGS.likesPerReaction;
      state.lastReactionAt = t;
      state.reactions++;
      $('sc-eyes').textContent = '😻';
      setTimeout(function () { $('sc-eyes').textContent = ''; }, 1400);
      burst('❤️');
      TikLive.audio.pop();
      setMoment('😻 Heart-eyes! ' + SETTINGS.likesPerReaction +
        ' likes — happy bounce + purr (reaction #' + state.reactions + ').');
    }
    addCharge(Math.floor(batch / 10) * depthDelta().likeMult); // depth: likes raise harmony (POP double)
    render();
  });

  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    state.lastGiftAt = now();
    var viewer = rememberViewer(ev.viewer);
    state.gifters[viewer.name] =
      (state.gifters[viewer.name] || 0) + ev.coins;
    queuePerformance(viewer, ev.tier, ev.coins);
    depthGift(ev); // depth: gifts raise harmony, earn XP, drop golden bells
  });

  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var viewer = rememberViewer(ev.viewer);
    var depthWord = String(ev.text || '').trim().toUpperCase();
    // depth words exact-match, intercepted BEFORE the sing-request handler
    // (none contains "sing", so they can never trigger a request)
    if (['PURR', 'JAZZ', 'POP', 'BARK', 'HUSH', 'ENCORE', 'BELL'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); render(); return;
    }
    var text = (ev.text || '').trim();
    var lower = text.toLowerCase();
    if (lower.indexOf(SETTINGS.requestKeyword) !== -1) {
      var lang = null;
      SONGS.forEach(function (s) {
        if (lower.indexOf(s.lang.toLowerCase()) !== -1) lang = s.lang;
      });
      if (!lang) {
        // Unknown language request: keep it; pickSong falls back to a
        // default song and still shows the request.
        var m = lower.match(/sing\s+(?:in\s+)?([a-z]+)/);
        lang = m ? m[1] : 'English';
        lang = lang.charAt(0).toUpperCase() + lang.slice(1);
      }
      if (!state.requests[lang]) {
        state.requests[lang] = { count: 0, viewers: {} };
      }
      if (!state.requests[lang].viewers[viewer.name]) {
        state.requests[lang].viewers[viewer.name] = true;
        state.requests[lang].count += depthDelta().requestWeight; // depth JAZZ double
      }
      state.requesters[viewer.name] = lang;
      setLast('🎵 ' + viewer.name + ' requested a ' + lang +
        ' song (' + state.requests[lang].count +
        ' requests) — most-requested plays next!');
      feed.push({ viewer: viewer, text: '🎵 ' + viewer.name +
        ' requested ' + lang + '.' });
      depthChat(viewer, true); // depth: requests raise harmony, earn XP
      TikLive.audio.pop();
    } else {
      burst('❤️');
      depthChat(viewer, false); // depth: plain chat raises harmony, earns XP
      setLast('💬 ' + viewer.name + ': "' + text +
        '" — comment "sing" + a language to request!');
    }
    render();
  });

  TikLive.on('like', function (ev) {
    state.totalLikes += ev.count;
    rememberViewer(ev.viewer);
    likeMeter.add(ev.count);
  });

  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    var viewer = rememberViewer(ev.viewer);
    if (state.friends.indexOf(viewer.name) === -1) {
      state.friends.unshift(viewer.name);
      state.friends = state.friends.slice(0, 8);
    }
    TikLive.audio.beep(988, 140); // welcome meow chirp
    setTimeout(function () { TikLive.audio.beep(1319, 180); }, 130);
    burst('💖');
    setMoment('💖 Welcome meow for ' + viewer.name +
      ' — new friend on the strip!');
    feed.push({ viewer: viewer, text: '💖 ' + viewer.name +
      ' followed — welcome meow!' });
    awardXP(viewer, 5); addCharge(5); // depth: follows raise harmony
    render();
  });

  TikLive.on('share', function (ev) {
    state.totalShares++;
    var viewer = rememberViewer(ev.viewer);
    burst('🎉');
    setMoment('🎉 Confetti! ' + viewer.name + ' shared the stage!');
    feed.push({ viewer: viewer, text: '🔁 ' + viewer.name +
      ' shared — confetti burst.' });
    awardXP(viewer, 3); addCharge(5); // depth: shares raise harmony
    TikLive.audio.chaChing();
    render();
  });

  TikLive.on('join', function (ev) {
    state.totalJoins++;
    var viewer = rememberViewer(ev.viewer);
    setLast('👋 ' + viewer.name +
      ' took a seat — send a gift and she sings for you!');
    render();
  });

  // ------------------------------------------------------------ streamer
  $('sc-btn-sing').addEventListener('click', function () {
    queuePerformance(rememberViewer({ name: 'Streamer', photoUrl: '' }),
      'medium', 0);
  });
  $('sc-btn-costume').addEventListener('click', function () {
    state.costumeIdx = (state.costumeIdx + 1) % COSTUMES.length;
    state.costume = COSTUMES[state.costumeIdx];
    setMoment('🎩 Costume change: ' + state.costume);
    render();
  });
  $('sc-btn-mute').addEventListener('click', function (e) {
    TikLive.audio.setMuted(!TikLive.audio.isMuted());
    e.target.textContent = TikLive.audio.isMuted() ? '🔊 Unmute' : '🔇 Mute';
    setMoment(TikLive.audio.isMuted()
      ? '🔇 Muted — animation continues.'
      : '🔊 Sound on.');
  });

  // ------------------------------------------------------------ render
  function boardRows(map) {
    return Object.keys(map).map(function (n) {
      var v = state.viewers[n] || { name: n };
      return { name: n, photoUrl: v.photoUrl, color: v.color, value: map[n] };
    }).sort(function (a, b) { return b.value - a.value; });
  }
  function render() {
    $('sc-songs').textContent = state.songsTotal;
    $('sc-goal').textContent = state.songsThisSet + ' / ' +
      SETTINGS.goalSongsPerSet;
    $('sc-queue').textContent = state.queue.length +
      (state.current ? 1 : 0);
    $('sc-langs').textContent = SONGS.length;
    goalBar.set(state.songsThisSet, SETTINGS.goalSongsPerSet);
    goalBar.setValueText('Set #' + state.setNumber + ' · ' +
      state.songsThisSet + ' / ' + SETTINGS.goalSongsPerSet +
      ' songs' + (state.queue.length > SETTINGS.queueMax
        ? ' · 🧾 ' + state.queue.length + ' queued (overflow carries)' : ''));
    $('sc-costume').textContent = state.costume;
    giftersBoard.render(boardRows(state.gifters));

    var reqs = Object.keys(state.requests)
      .filter(function (l) { return state.requests[l].count > 0; })
      .sort(function (a, b) {
        return state.requests[b].count - state.requests[a].count;
      });
    $('sc-requests').innerHTML = reqs.slice(0, 4).map(function (l) {
      var song = songByLang(l);
      return '<div class="sc-req-row"><span>' +
        (song ? song.flag : '🌍') + ' ' + TikLive.escapeHtml(l) +
        '</span><span class="sc-req-count">×' +
        state.requests[l].count + '</span></div>';
    }).join('') || '<div class="sc-req-empty">No requests — comment "sing Spanish"!</div>';

    $('sc-friends').innerHTML = state.friends.map(function (n) {
      return '<span class="sc-friend-chip">' +
        TikLive.avatarHTML(state.viewers[n] || { name: n }, 44) +
        TikLive.escapeHtml(n) + '</span>';
    }).join('') || '<span class="sc-friends-empty">Follow for a welcome meow!</span>';
  }

  // ------------------------------------------------------------ persist
  function save() {
    store.save({ songsTotal: state.songsTotal, setsDone: state.setsDone,
      bestSetCoins: state.bestSetCoins });
  }
  (function restore() {
    var saved = store.load(7 * 24 * 3600 * 1000);
    if (saved) {
      state.songsTotal = saved.songsTotal || 0;
      state.setsDone = saved.setsDone || 0;
      state.bestSetCoins = saved.bestSetCoins || 0;
    }
  })();
  setInterval(save, SETTINGS.saveIntervalMs);
  setInterval(tick, SETTINGS.tickMs);


  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  var scC = $('sc-canvas'), scX = scC.getContext('2d');
  var SCW = 1032, SCH = 985, scT0 = Date.now();
  var scParts = [], scFloats = [], scStars = [];
  var scPrev = { phase: '', reactions: 0, shares: 0, follows: 0, songs: 0, gifts: 0 };
  var scBowT = -9, scHeartT = -9;
  for (var ssi = 0; ssi < 90; ssi++) scStars.push({ x: 150 + (ssi * 173) % 732, y: 120 + (ssi * 97) % 560, r: 1.4 + (ssi % 3), ph: ssi * .8 });
  function scRR(x, y, w, h, r) { scX.beginPath(); scX.moveTo(x + r, y); scX.arcTo(x + w, y, x + w, y + h, r); scX.arcTo(x + w, y + h, x, y + h, r); scX.arcTo(x, y + h, x, y, r); scX.arcTo(x, y, x + w, y, r); scX.closePath(); }
  function scCirc(x, y, r, c) { scX.fillStyle = c; scX.beginPath(); scX.arc(x, y, r, 0, 7); scX.fill(); }
  function scEll(x, y, rx, ry, c, rot) { scX.fillStyle = c; scX.beginPath(); scX.ellipse(x, y, rx, ry, rot || 0, 0, 7); scX.fill(); }
  function scLine(x1, y1, x2, y2, c, w) { scX.strokeStyle = c; scX.lineWidth = w; scX.lineCap = 'round'; scX.beginPath(); scX.moveTo(x1, y1); scX.lineTo(x2, y2); scX.stroke(); }
  function scPoly(pts, c) { scX.fillStyle = c; scX.beginPath(); scX.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) scX.lineTo(pts[i][0], pts[i][1]); scX.closePath(); scX.fill(); }
  function scText(t, x, y, size, c) { scX.font = '900 ' + size + 'px system-ui, sans-serif'; scX.textAlign = 'center'; scX.textBaseline = 'middle'; scX.fillStyle = c; scX.fillText(t, x, y); }
  function scSpawn(x, y, n, colors, spread, up, size, grav, shape) {
    for (var i = 0; i < n; i++) scParts.push({ x: x + (Math.random() - .5) * 70, y: y, vx: (Math.random() - .5) * spread, vy: -Math.random() * up - 20, life: 1, decay: .009 + Math.random() * .013, c: colors[i % colors.length], s: size * (.5 + Math.random()), g: grav, rot: Math.random() * 7, vr: (Math.random() - .5) * .3, shape: shape || 'rect' });
    if (scParts.length > 560) scParts.splice(0, scParts.length - 560);
  }
  function scHeart(x, y, s, c) { scX.save(); scX.translate(x, y); scX.scale(s / 30, s / 30); scX.fillStyle = c; scX.beginPath(); scX.moveTo(0, 12); scX.bezierCurveTo(-26, -6, -14, -26, 0, -12); scX.bezierCurveTo(14, -26, 26, -6, 0, 12); scX.fill(); scX.restore(); }
  function scStar(x, y, s, c, rot) { scX.save(); scX.translate(x, y); scX.rotate(rot || 0); scX.fillStyle = c; scX.beginPath(); for (var i = 0; i < 10; i++) { var r = i % 2 ? s * .45 : s, a = i * Math.PI / 5 - Math.PI / 2; scX[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } scX.closePath(); scX.fill(); scX.restore(); }
  function scNote(x, y, s, c, rot) {
    scX.save(); scX.translate(x, y); scX.rotate(rot || 0); scX.fillStyle = c; scX.strokeStyle = c;
    scEll(-s * .35, s * .5, s * .42, s * .3, c, -.4);
    scX.lineWidth = s * .16; scX.beginPath(); scX.moveTo(s * .02, s * .45); scX.lineTo(s * .02, -s * .8); scX.stroke();
    scPoly([[s * .02, -s * .8], [s * .62, -s * .55], [s * .62, -s * .18], [s * .02, -s * .42]], c);
    scX.restore();
  }
  function scDrawParts() {
    for (var i = scParts.length - 1; i >= 0; i--) { var p = scParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += p.g / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { scParts.splice(i, 1); continue; }
      scX.save(); scX.globalAlpha = Math.min(1, p.life * 1.7);
      if (p.shape === 'heart') scHeart(p.x, p.y, p.s, p.c);
      else if (p.shape === 'star') scStar(p.x, p.y, p.s * .7, p.c, p.rot);
      else if (p.shape === 'note') scNote(p.x, p.y, p.s, p.c, Math.sin(p.rot) * .4);
      else { scX.translate(p.x, p.y); scX.rotate(p.rot); scX.fillStyle = p.c; scX.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      scX.restore(); }
    scX.globalAlpha = 1;
  }
  function scFloat(x, y, text, color, size) { if (tl9Recap()) return; /*PASS9 recap-yield*/ scFloats.forEach(tl9Release); scFloats.length = 0; scFloats.push({ x: x, y: y, text: text, color: color, size: size || 48, life: 1 }); tl9Claim(scFloats[scFloats.length - 1]); /*PASS9 claim*/ }
  function scDrawFloats() {
    for (var i = scFloats.length - 1; i >= 0; i--) { var f = scFloats[i];
      f.y -= 1.0; f.life -= .016;
      if (f.life <= 0) { tl9Release(f); scFloats.splice(i, 1); continue; } /*PASS9*/
      tl9Update(f); /*PASS10 fade*/
      scX.save(); scX.globalAlpha = (Math.min(1, f.life * 1.8)) * tl9Fade(); /*PASS10*/
      scX.font = '900 ' + f.size + 'px system-ui, sans-serif'; scX.textAlign = 'center'; scX.textBaseline = 'middle';
      scX.lineWidth = 10; scX.strokeStyle = 'rgba(46,16,101,.94)'; scX.strokeText(f.text, f.x, f.y);
      scX.fillStyle = f.color; scX.fillText(f.text, f.x, f.y); scX.restore(); }
    scX.globalAlpha = 1;
  }
  function scCostume(t, singing, show) {
    var c = state.costume;
    if (!c) { // default bow
      scEll(-116, -124, 30, 20, '#db2777', -.5); scEll(-52, -124, 30, 20, '#db2777', .5);
      scCirc(-84, -124, 15, '#f472b6'); scCirc(-116, -124, 6, '#fbcfe8'); scCirc(-52, -124, 6, '#fbcfe8');
      return;
    }
    if (c === '🕶️') {
      scRR(-104, -58, 88, 56, 22); scX.fillStyle = '#111827'; scX.fill();
      scRR(16, -58, 88, 56, 22); scX.fillStyle = '#111827'; scX.fill();
      scLine(-16, -40, 16, -40, '#111827', 12);
      scLine(-88, -46, -48, -10, 'rgba(255,255,255,.5)', 9); scLine(32, -46, 72, -10, 'rgba(255,255,255,.5)', 9);
      scStar(-88, -52, 13, '#fde68a', t * 2);
    } else if (c === '👑') {
      scPoly([[-72, -104], [-72, -168], [-36, -128], [0, -182], [36, -128], [72, -168], [72, -104]], '#fbbf24');
      scRR(-72, -112, 144, 24, 10); scX.fillStyle = '#f59e0b'; scX.fill();
      [[-44, '#dc2626'], [0, '#0284c7'], [44, '#db2777']].forEach(function (p) { scCirc(p[0], -100, 11, p[1]); });
      [[-72, -172], [0, -188], [72, -172]].forEach(function (p) { scCirc(p[0], p[1], 12, '#fde68a'); });
      scStar(58, -160, 15, '#fff', t * 3);
    } else if (c === '🎀') {
      scEll(-64, -122, 52, 32, '#ec4899', -.5); scEll(64, -122, 52, 32, '#ec4899', .5);
      scEll(-64, -122, 30, 17, '#f9a8d4', -.5); scEll(64, -122, 30, 17, '#f9a8d4', .5);
      scCirc(0, -122, 22, '#db2777'); scStar(0, -122, 13, '#fde68a', 0);
      scPoly([[-14, -104], [0, -62], [14, -104]], '#ec4899');
    } else if (c === '🦸') {
      scRR(-102, -62, 204, 48, 24); scX.fillStyle = '#dc2626'; scX.fill();
      scEll(-52, -38, 30, 17, '#fff'); scEll(52, -38, 30, 17, '#fff');
      scCirc(-52, -38, 10, '#111827'); scCirc(52, -38, 10, '#111827');
      scStar(0, -128, 24, '#fbbf24', 0);
    } else if (c === '🎩') {
      scX.save(); scX.rotate(-.1);
      scEll(0, -104, 104, 22, '#111827');
      scRR(-66, -224, 132, 124, 14); scX.fillStyle = '#1f2937'; scX.fill();
      scEll(0, -224, 66, 16, '#374151');
      scRR(-66, -140, 132, 34, 6); scX.fillStyle = '#db2777'; scX.fill();
      scStar(38, -123, 14, '#fde68a', 0);
      scX.restore();
    } else if (c === '🌸') {
      for (var pi = 0; pi < 6; pi++) { var a = pi * Math.PI / 3 + t * .3; scEll(-78 + Math.cos(a) * 30, -108 + Math.sin(a) * 30, 24, 16, '#f9a8d4', a); }
      scCirc(-78, -108, 17, '#fbbf24');
      scEll(52, -128, 20, 12, '#22c55e', .6); scEll(84, -112, 17, 10, '#4ade80', -.4);
    } else if (c === '⭐') {
      scStar(-56, -38, 42, '#fbbf24', -.15); scStar(56, -38, 42, '#fbbf24', .15);
      scCirc(-56, -38, 11, '#111827'); scCirc(56, -38, 11, '#111827');
      scLine(-16, -42, 16, -42, '#b45309', 9);
      scStar(0, -132, 20, '#fde68a', t * 2);
    } else if (c === '🧣') {
      scEll(0, 104, 92, 30, '#0284c7'); scEll(0, 92, 92, 26, '#38bdf8');
      scPoly([[52, 108], [96, 108], [104, 196], [62, 196]], '#0284c7');
      [128, 152, 176].forEach(function (yy) { scLine(58, yy, 100, yy, '#fde68a', 8); });
      scEll(-70, -118, 30, 20, '#db2777', -.5); scEll(70, -118, 30, 20, '#db2777', .5); scCirc(0, -118, 15, '#f472b6');
    } else if (c === '🎧') {
      scX.strokeStyle = '#7c3aed'; scX.lineWidth = 20; scX.beginPath(); scX.arc(0, -34, 128, Math.PI * 1.08, Math.PI * 1.92); scX.stroke();
      scRR(-152, -62, 52, 92, 22); scX.fillStyle = '#7c3aed'; scX.fill();
      scRR(100, -62, 52, 92, 22); scX.fillStyle = '#7c3aed'; scX.fill();
      scCirc(-126, -16, 16, '#e879f9'); scCirc(126, -16, 16, '#e879f9');
      scNote(-126, -16, 20, '#fff', 0); scNote(126, -16, 20, '#fff', 0);
      scLine(126, 28, 74, 66, '#7c3aed', 10); scCirc(70, 68, 11, '#111827');
    } else if (c === '🪩') {
      scCirc(0, -158, 56, '#c4b5fd');
      scX.save(); scX.beginPath(); scX.arc(0, -158, 56, 0, 7); scX.clip();
      for (var gx = -56; gx <= 56; gx += 18) scLine(gx, -214, gx, -102, 'rgba(76,29,149,.55)', 3);
      for (var gy = -214; gy <= -102; gy += 18) scLine(-56, gy, 56, gy, 'rgba(76,29,149,.55)', 3);
      [[-30, -186], [18, -168], [-8, -132], [34, -196]].forEach(function (p, i) { scCirc(p[0], p[1], 9, ['#f472b6', '#38bdf8', '#fde68a', '#fff'][(i + Math.floor(t * 3)) % 4]); });
      scX.restore();
      scStar(-66, -196, 15, '#fff', t * 3); scStar(70, -140, 13, '#fde68a', -t * 3);
    }
  }
  function scCat(t) {
    var singing = state.phase === 'singing' && state.current;
    var show = singing && state.current.showstopper || state.phase === 'finale';
    var bow = Math.max(0, 1 - (t - scBowT) / 1.1);
    var bowA = Math.sin(Math.min(1, bow) * Math.PI) * .38;
    var bounce = singing ? Math.abs(Math.sin(t * (show ? 7 : 4.6))) * (show ? 30 : 16) : Math.sin(t * 2) * 4;
    var cx = 516, feet = 838 - bounce;
    var tilt = singing ? Math.sin(t * (show ? 7 : 4.6)) * (show ? .09 : .05) : Math.sin(t * 1.4) * .02;
    // tail (striped, swishing)
    var swish = Math.sin(t * (singing ? 5 : 2.4)) * 46;
    scX.strokeStyle = '#f59e0b'; scX.lineWidth = 34; scX.lineCap = 'round';
    scX.beginPath(); scX.moveTo(cx + 96, feet - 120);
    scX.quadraticCurveTo(cx + 230, feet - 110 + swish * .4, cx + 222 + swish, feet - 268 + swish * .3); scX.stroke();
    scX.strokeStyle = 'rgba(180,83,9,.8)'; scX.lineWidth = 15;
    [[cx + 196, feet - 128], [cx + 226, feet - 190]].forEach(function (p) {
      scX.beginPath(); scX.moveTo(p[0] - 8, p[1] - 16); scX.lineTo(p[0] + 10, p[1] + 16); scX.stroke();
    });
    scEll(cx + 222 + swish, feet - 272 + swish * .3, 24, 24, '#fff7ed');
    scEll(cx, 852, 170, 26, 'rgba(0,0,0,.4)');
    scEll(cx, 850, 128, 19, 'rgba(253,230,138,.30)');
    scX.save(); scX.translate(cx, feet); scX.rotate(tilt + bowA * .4);
    // superhero cape behind dress
    if (state.costume === '🦸') {
      var capeWave = Math.sin(t * 6) * 22;
      scPoly([[-70, -330], [70, -330], [150 + capeWave, -30], [60, -64], [0, -26], [-60, -64], [-150 - capeWave, -30]], '#b91c1c');
      scPoly([[-70, -330], [70, -330], [118 + capeWave, -60], [0, -96], [-118 - capeWave, -60]], '#dc2626');
    }
    // legs + shoes
    var step = singing ? Math.sin(t * (show ? 7 : 4.6)) * 16 : 0;
    scLine(-44, -96, -52, -18 + Math.max(0, step), '#f59e0b', 38);
    scLine(44, -96, 52, -18 + Math.max(0, -step), '#f59e0b', 38);
    scEll(-60, -10 + Math.max(0, step), 42, 16, '#db2777'); scEll(60, -10 + Math.max(0, -step), 42, 16, '#db2777');
    scStar(-60, -16 + Math.max(0, step), 11, '#fde68a', 0); scStar(60, -16 + Math.max(0, -step), 11, '#fde68a', 0);
    // gown
    var dg = scX.createLinearGradient(0, -360, 0, -40);
    dg.addColorStop(0, '#f472b6'); dg.addColorStop(.55, '#db2777'); dg.addColorStop(1, '#9d174d');
    scPoly([[-62, -356], [62, -356], [142, -58], [92, -34], [34, -58], [-24, -34], [-86, -58], [-142, -58]], dg);
    scX.strokeStyle = 'rgba(131,24,67,.5)'; scX.lineWidth = 4; scX.stroke();
    scEll(0, -352, 64, 20, '#fbcfe8');
    // sequins
    for (var qi = 0; qi < 26; qi++) {
      var qx = -110 + (qi * 47) % 220, qy = -320 + (qi * 61) % 250;
      if (Math.abs(qx) < 60 + (qy + 356) * .28) scStar(qx, qy, 7 + (qi % 3) * 2, qi % 2 ? 'rgba(253,230,138,.9)' : 'rgba(255,255,255,.85)', t * 2 + qi);
    }
    // sash + brooch
    scPoly([[-48, -338], [-36, -346], [44, -214], [34, -202]], 'rgba(253,230,138,.92)');
    scCirc(0, -318, 19, '#fbbf24'); scNote(0, -318, 17, '#9d174d', 0);
    // left arm raised / waving
    var wave = singing ? Math.sin(t * (show ? 10 : 6)) * .5 : Math.sin(t * 2) * .18;
    var lax = -118, lay = -300, lhx = lax - 62 + Math.sin(wave) * 30, lhy = lay - 96 + Math.cos(wave) * 16;
    if (!singing && !show) { lhx = -150; lhy = -196; }
    scLine(lax, lay, lhx, lhy, '#f59e0b', 40);
    scCirc(lhx, lhy, 27, '#fbbf24');
    if (singing || show) {
      scLine(lhx - 12, lhy - 20, lhx - 18, lhy - 38, '#fbbf24', 13);
      scLine(lhx + 4, lhy - 24, lhx + 6, lhy - 44, '#fbbf24', 13);
      scLine(lhx + 18, lhy - 16, lhx + 28, lhy - 32, '#fbbf24', 13);
    }
    // right arm holding mic to mouth
    var rhx = 104, rhy = -404 + (singing ? Math.sin(t * 4.6) * 7 : 0);
    scLine(70, -318, rhx, rhy + 58, '#f59e0b', 40);
    scCirc(rhx, rhy + 52, 26, '#fbbf24');
    scLine(rhx, rhy + 58, rhx - 2, rhy - 2, '#1f2937', 19);
    scCirc(rhx - 4, rhy - 22, 37, '#374151');
    scX.strokeStyle = 'rgba(229,231,235,.75)'; scX.lineWidth = 4;
    [-16, 0, 16].forEach(function (off) { scX.beginPath(); scX.arc(rhx - 4, rhy - 22, 33, off / 40 + 2.6, off / 40 + 3.9); scX.stroke(); });
    scEll(rhx - 18, rhy - 38, 12, 7, 'rgba(255,255,255,.65)', -.6);
    scCirc(rhx - 16, rhy + 34, 8, '#db2777');
    // mic cable
    scX.strokeStyle = 'rgba(17,24,39,.8)'; scX.lineWidth = 7;
    scX.beginPath(); scX.moveTo(rhx + 4, rhy + 66);
    scX.quadraticCurveTo(rhx + 86, rhy + 190, rhx + 40 + Math.sin(t * 3) * 14, -70); scX.stroke();
    // head
    scX.save(); scX.translate(0, -472); scX.rotate(bowA + tilt * .6);
    // ears
    [[-88, -.32], [88, .32]].forEach(function (e) {
      scX.save(); scX.translate(e[0], -86); scX.rotate(e[1]);
      scPoly([[-44, 34], [0, -74], [46, 34]], '#f59e0b');
      scPoly([[-26, 22], [0, -44], [27, 22]], '#f9a8d4');
      scX.restore();
    });
    var fg = scX.createRadialGradient(-36, -56, 30, 0, 0, 160);
    fg.addColorStop(0, '#fde3b8'); fg.addColorStop(.6, '#fbbf24'); fg.addColorStop(1, '#f59e0b');
    scEll(0, 0, 132, 118, fg);
    // tabby stripes
    scX.strokeStyle = 'rgba(180,83,9,.65)'; scX.lineWidth = 11; scX.lineCap = 'round';
    [[-44, -104, -38, -72], [0, -112, 0, -76], [44, -104, 38, -72]].forEach(function (s) { scX.beginPath(); scX.moveTo(s[0], s[1]); scX.lineTo(s[2], s[3]); scX.stroke(); });
    [[-124, -18, -94, -8], [124, -18, 94, -8], [-118, 22, -92, 26], [118, 22, 92, 26]].forEach(function (s) { scX.beginPath(); scX.moveTo(s[0], s[1]); scX.lineTo(s[2], s[3]); scX.stroke(); });
    scEll(0, 58, 68, 46, '#fff7ed');
    scEll(-84, 40, 26, 16, 'rgba(244,114,182,.55)'); scEll(84, 40, 26, 16, 'rgba(244,114,182,.55)');
    // eyes
    var heartEyes = (t - scHeartT) < 1.5;
    var blink = (t % 3.1) < .12 && !singing;
    var eyeCostume = ['🕶️', '🦸', '⭐'].indexOf(state.costume) !== -1;
    if (!eyeCostume) [-52, 52].forEach(function (ex) {
      if (heartEyes) scHeart(ex, -34, 44, '#e11d48');
      else if (blink) { scX.strokeStyle = '#431407'; scX.lineWidth = 8; scX.beginPath(); scX.arc(ex, -40, 19, .15 * Math.PI, .85 * Math.PI); scX.stroke(); }
      else {
        scEll(ex, -36, 25, 31, '#fff');
        scEll(ex, -33, 16, 23, '#16a34a');
        scEll(ex, -33, 7, 17, '#111827');
        scCirc(ex - 6, -46, 6, '#fff'); scCirc(ex + 7, -24, 3.5, '#fff');
      }
      // lashes
      var ldir = ex < 0 ? -1 : 1;
      scLine(ex + ldir * 20, -58, ex + ldir * 34, -68, '#431407', 6);
      scLine(ex + ldir * 24, -44, ex + ldir * 38, -48, '#431407', 6);
    });
    // nose, whiskers, mouth
    scPoly([[-13, 30], [13, 30], [0, 46]], '#e11d48');
    scX.strokeStyle = 'rgba(255,255,255,.9)'; scX.lineWidth = 5; scX.lineCap = 'round';
    [[-62, 38, -138, 24], [-62, 52, -136, 56], [-58, 64, -124, 86], [62, 38, 138, 24], [62, 52, 136, 56], [58, 64, 124, 86]].forEach(function (w) {
      scX.beginPath(); scX.moveTo(w[0], w[1]); scX.lineTo(w[2], w[3]); scX.stroke();
    });
    if (singing) {
      var open = 20 + Math.abs(Math.sin(t * 9)) * 22;
      scEll(0, 72, 24, open, '#7f1d1d');
      scEll(0, 72 + open * .45, 15, open * .4, '#f472b6');
      scEll(0, 72 - open * .62, 17, 6, '#fff');
    } else {
      scX.strokeStyle = '#9a3412'; scX.lineWidth = 7;
      scX.beginPath(); scX.arc(-17, 52, 17, .1 * Math.PI, .8 * Math.PI); scX.stroke();
      scX.beginPath(); scX.arc(17, 52, 17, .2 * Math.PI, .9 * Math.PI); scX.stroke();
      if (heartEyes) { scEll(0, 84, 15, 20, '#f472b6'); scLine(0, 68, 0, 96, '#db2777', 5); }
    }
    scCostume(t, singing, show);
    scX.restore();
    scX.restore();
    return { singing: singing, show: show, cx: cx, feet: feet };
  }
  function scDraw(t) {
    scX.clearRect(0, 0, SCW, SCH);
    var singing = state.phase === 'singing' && state.current;
    var show = (singing && state.current.showstopper) || state.phase === 'finale';
    // reactions from state deltas (presentation only)
    if (scPrev.phase === 'singing' && state.phase !== 'singing') scBowT = t;
    if (state.reactions > scPrev.reactions) { scHeartT = t; scSpawn(516, 300, 9, ['#f472b6', '#fb7185', '#e11d48'], 420, 200, 30, -40, 'heart'); scFloat(516, 240, '😻 HEART-EYES!', '#fbcfe8', 52); }
    if (state.totalShares > scPrev.shares) scSpawn(516, 260, 34, ['#f472b6', '#fbbf24', '#38bdf8', '#a3e635', '#fff'], 640, 340, 24, 300, 'rect');
    if (state.totalFollows > scPrev.follows) { scSpawn(516, 320, 8, ['#f472b6', '#fbcfe8'], 440, 190, 30, -40, 'heart'); scFloat(516, 250, '💖 WELCOME MEOW!', '#fbcfe8', 48); }
    if (state.totalGifts > scPrev.gifts) scSpawn(516, 300, 12, ['#fde68a', '#e879f9', '#fff'], 560, 240, 22, 160, 'star');
    if (state.phase === 'finale' && scPrev.phase !== 'finale') {
      scSpawn(516, 320, 80, ['#fbbf24', '#f472b6', '#38bdf8', '#a3e635', '#fff'], 680, 420, 26, 320, 'rect');
      scSpawn(516, 380, 22, ['#fde68a', '#fff'], 520, 320, 32, 200, 'star');
    }
    scPrev = { phase: state.phase, reactions: state.reactions, shares: state.totalShares, follows: state.totalFollows, songs: state.songsTotal, gifts: state.totalGifts };
    if (state.phase === 'finale' && Math.random() < .3) scSpawn(140 + Math.random() * 750, 200, 2, ['#fbbf24', '#f472b6', '#38bdf8'], 140, 70, 20, 220, 'rect');
    if (singing && Math.random() < .42) scSpawn(430 + Math.random() * 180, 400, 1, ['#fde68a', '#f9a8d4', '#a5f3fc', '#fff'], 170, 150, 34, -70, 'note');
    if (show && Math.random() < .3) scSpawn(300 + Math.random() * 430, 640, 1, ['#fde68a', '#fff'], 80, 190, 20, -50, 'star');

    // ---- backdrop
    var bg = scX.createRadialGradient(516, 430, 120, 516, 470, 820);
    bg.addColorStop(0, show ? '#7e22ce' : '#5b21b6'); bg.addColorStop(.55, '#3b0764'); bg.addColorStop(1, '#1e0638');
    scX.fillStyle = bg; scX.fillRect(0, 0, SCW, SCH);
    // arch window with moon + rooftops
    scX.save();
    scX.beginPath(); scX.moveTo(236, 760); scX.lineTo(236, 360); scX.arc(516, 360, 280, Math.PI, 0); scX.lineTo(796, 760); scX.closePath(); scX.clip();
    var sky = scX.createLinearGradient(0, 80, 0, 760);
    sky.addColorStop(0, '#1e1b4b'); sky.addColorStop(.55, '#6d28d9'); sky.addColorStop(1, '#db2777');
    scX.fillStyle = sky; scX.fillRect(236, 80, 560, 680);
    scStars.forEach(function (s) { scX.globalAlpha = .45 + Math.abs(Math.sin(t * 1.6 + s.ph)) * .55; scCirc(s.x, s.y, s.r, '#fff'); });
    scX.globalAlpha = 1;
    scCirc(688, 216, 46, '#fef9c3'); scCirc(668, 202, 40, '#4c1d95');
    scStar(330, 200, 16, '#fde68a', t); scStar(430, 150, 12, '#fff', -t);
    // rooftops silhouette
    scX.fillStyle = 'rgba(30,6,56,.88)';
    scX.beginPath(); scX.moveTo(236, 760); scX.lineTo(236, 640); scX.lineTo(330, 580); scX.lineTo(424, 640); scX.lineTo(424, 760);
    scX.lineTo(500, 760); scX.lineTo(500, 612); scX.lineTo(596, 552); scX.lineTo(692, 612); scX.lineTo(692, 760);
    scX.lineTo(796, 760); scX.lineTo(796, 656); scX.lineTo(736, 612); scX.lineTo(676, 656); scX.closePath(); scX.fill();
    [[300, 676], [356, 700], [548, 648], [612, 676], [726, 700]].forEach(function (w, i) {
      scX.fillStyle = (Math.floor(t * 1.4) + i) % 3 ? '#fde68a' : '#f59e0b';
      scX.fillRect(w[0], w[1], 24, 32);
    });
    // hanging star props
    [[330, 300], [516, 238], [700, 316]].forEach(function (p, i) {
      var sway = Math.sin(t * 1.3 + i * 2) * 14;
      scLine(p[0], 96, p[0] + sway, p[1] - 24, 'rgba(253,230,138,.55)', 3);
      scStar(p[0] + sway, p[1], 24, '#fde68a', Math.sin(t + i) * .3);
    });
    scX.restore();
    scX.strokeStyle = '#b45309'; scX.lineWidth = 14;
    scX.beginPath(); scX.moveTo(236, 760); scX.lineTo(236, 360); scX.arc(516, 360, 280, Math.PI, 0); scX.lineTo(796, 760); scX.stroke();
    // marquee bulbs around arch
    for (var mi = 0; mi <= 18; mi++) {
      var ma = Math.PI - mi / 18 * Math.PI;
      var mx = 516 + Math.cos(ma) * 298, my = 360 - Math.sin(ma) * 298;
      var on = (mi + Math.floor(t * (show ? 9 : 4))) % 2 === 0;
      scCirc(mx, my, on ? 13 : 10, on ? '#fde68a' : '#92400e');
      if (on) scCirc(mx, my, 24, 'rgba(253,230,138,.20)');
    }
    [430, 540, 650].forEach(function (by, i) {
      [218, 814].forEach(function (bx) {
        var on2 = (i + Math.floor(t * 4)) % 2 === 0;
        scCirc(bx, by, on2 ? 12 : 9, on2 ? '#f9a8d4' : '#831843');
      });
    });
    // light beams
    var beamCols = show ? ['rgba(232,121,249,.30)', 'rgba(56,189,248,.30)', 'rgba(253,230,138,.34)'] : ['rgba(253,230,138,.17)', 'rgba(232,121,249,.13)', 'rgba(253,230,138,.20)'];
    [[150, -1], [882, 1], [516, 0]].forEach(function (b, i) {
      var sweep = Math.sin(t * (show ? 1.7 : .7) + i * 2.1) * (show ? 190 : 70);
      scPoly([[b[0] - 26, 96], [b[0] + 26, 96], [516 + sweep + 210, 838], [516 + sweep - 210, 838]], beamCols[i]);
      scCirc(b[0], 96, 20, '#1f2937'); scCirc(b[0], 102, 12, i === 1 ? '#e879f9' : '#fde68a');
    });
    // disco ball
    scLine(800, 62, 800, 122, 'rgba(255,255,255,.5)', 4);
    scCirc(800, 170, 48, '#c4b5fd');
    scX.save(); scX.beginPath(); scX.arc(800, 170, 48, 0, 7); scX.clip();
    for (var dx = -48; dx <= 48; dx += 16) scLine(800 + dx + Math.sin(t * 2) * 6, 122, 800 + dx + Math.sin(t * 2) * 6, 218, 'rgba(76,29,149,.55)', 3);
    for (var dy = 122; dy <= 218; dy += 16) scLine(752, dy, 848, dy, 'rgba(76,29,149,.55)', 3);
    [[778, 148], [820, 162], [796, 192]].forEach(function (p, i) { scCirc(p[0], p[1], 8, ['#f472b6', '#38bdf8', '#fde68a'][(i + Math.floor(t * 4)) % 3]); });
    scX.restore();
    scStar(742, 124, 14, '#fff', t * 3); scStar(858, 208, 12, '#fde68a', -t * 3);
    // floor
    var fl = scX.createLinearGradient(0, 760, 0, SCH);
    fl.addColorStop(0, '#92400e'); fl.addColorStop(1, '#451a03');
    scX.fillStyle = fl; scX.fillRect(0, 760, SCW, SCH - 760);
    scX.strokeStyle = 'rgba(0,0,0,.4)'; scX.lineWidth = 4;
    for (var fx = -160; fx < SCW + 160; fx += 118) { scX.beginPath(); scX.moveTo(516 + (fx - 516) * .6, 760); scX.lineTo(fx, SCH); scX.stroke(); }
    [812, 872, 940].forEach(function (fy) { scX.beginPath(); scX.moveTo(0, fy); scX.lineTo(SCW, fy); scX.stroke(); });
    scX.fillStyle = '#f59e0b'; scX.fillRect(0, 752, SCW, 10);
    scEll(516, 850, 300, 52, show ? 'rgba(253,230,138,.34)' : 'rgba(253,230,138,.18)');
    // speakers
    [182, 850].forEach(function (sx) {
      scRR(sx - 62, 560, 124, 210, 16); scX.fillStyle = '#111827'; scX.fill();
      scRR(sx - 62, 560, 124, 210, 16); scX.strokeStyle = '#4b5563'; scX.lineWidth = 5; scX.stroke();
      var pulse = singing ? Math.sin(t * 9) * 5 : 0;
      scCirc(sx, 630, 42 + pulse, '#1f2937'); scCirc(sx, 630, 28 + pulse, '#374151'); scCirc(sx, 630, 12, '#6b7280');
      scCirc(sx, 716, 30 + pulse * .7, '#1f2937'); scCirc(sx, 716, 18, '#374151'); scCirc(sx, 716, 8, '#6b7280');
      scCirc(sx - 42, 584, 7, singing ? '#22c55e' : '#374151');
    });
    // curtains
    [0, 1].forEach(function (side) {
      var x0 = side ? SCW - 138 : 0;
      for (var ci = 0; ci < 5; ci++) {
        var cxp = x0 + ci * 28;
        var cg = scX.createLinearGradient(cxp, 0, cxp + 30, 0);
        cg.addColorStop(0, '#7f1d1d'); cg.addColorStop(.5, '#b91c1c'); cg.addColorStop(1, '#7f1d1d');
        scX.fillStyle = cg;
        scX.beginPath();
        scX.moveTo(cxp, 58); scX.lineTo(cxp + 30, 58);
        scX.quadraticCurveTo(cxp + (side ? -6 : 36), 470, cxp + (side ? -34 : 64), 806);
        scX.lineTo(cxp + (side ? -64 : 34), 806);
        scX.quadraticCurveTo(cxp + (side ? -36 : 6), 470, cxp, 58);
        scX.fill();
      }
      // gold tieback + tassel
      var txp = side ? SCW - 96 : 96;
      scEll(txp, 560, 34, 13, '#f59e0b', side ? -.4 : .4);
      scCirc(txp, 560, 12, '#b45309');
      for (var tsi = -1; tsi <= 1; tsi++) scLine(txp + tsi * 9, 570, txp + tsi * 12, 600, '#fbbf24', 5);
    });
    // valance scallops
    for (var vi = 0; vi < 9; vi++) {
      var vx = 58 + vi * 114;
      scEll(vx, 66, 62, 44, vi % 2 ? '#991b1b' : '#b91c1c');
      scEll(vx, 96, 62, 16, 'rgba(245,158,11,.85)');
    }
    scX.fillStyle = '#7f1d1d'; scX.fillRect(0, 52, SCW, 26);
    // footlights
    for (var li = 0; li < 9; li++) {
      var lx = 116 + li * 100, lon = (li + Math.floor(t * (show ? 8 : 3))) % 2 === 0;
      scCirc(lx, 788, 13, lon ? '#fde68a' : '#92400e');
      if (lon) scCirc(lx, 788, 30, 'rgba(253,230,138,.20)');
      scRR(lx - 16, 796, 32, 14, 5); scX.fillStyle = '#1f2937'; scX.fill();
    }
    // queue paw-prints (waiting performances)
    for (var qi2 = 0; qi2 < Math.min(5, state.queue.length); qi2++) {
      var qx2 = 196 + qi2 * 52, qy2 = 716 + Math.sin(t * 4 + qi2) * 5;
      // pass13: queued viewer avatar disc r23 (was paw-note)
      scCirc(qx2, qy2, 26, 'rgba(249,168,212,.95)');
      TikLive.drawAvatar(scX, state.queue[qi2].viewer, qx2, qy2, 23);
    }
    if (state.current) { // pass13: current performer disc r28 stage-left
      scCirc(150, 470, 32, '#facc15');
      TikLive.drawAvatar(scX, state.current.viewer, 150, 470, 28);
    }
    if (state.queue.length) scText('🎵 NEXT UP ×' + state.queue.length, 196 + Math.min(5, state.queue.length) * 26, 762, 24, '#fbcfe8');

    scCat(t);

    // audience silhouettes (foreground)
    var aud = ['#1e0638', '#2e1065', '#17042c'];
    for (var ai = 0; ai < 11; ai++) {
      var ax = 30 + ai * 98, abob = Math.sin(t * (singing ? 5 : 2) + ai * 1.3) * (singing ? 9 : 4);
      var ay = 962 + abob + (ai % 2) * 16;
      scCirc(ax, ay, 44, aud[ai % 3]);
      scPoly([[ax - 34, ay - 26], [ax - 20, ay - 62], [ax - 4, ay - 32]], aud[ai % 3]);
      scPoly([[ax + 34, ay - 26], [ax + 20, ay - 62], [ax + 4, ay - 32]], aud[ai % 3]);
      if (ai % 3 === 1) { // raised paw / glow stick
        scLine(ax + 40, ay + 6, ax + 66, ay - 66 + Math.sin(t * 6 + ai) * 12, aud[ai % 3], 20);
        scLine(ax + 66, ay - 66 + Math.sin(t * 6 + ai) * 12, ax + 76, ay - 108 + Math.sin(t * 6 + ai) * 12, ['#f472b6', '#38bdf8', '#a3e635'][ai % 3], 11);
      }
      if (ai === 4 || ai === 7) { // phone screen
        scRR(ax - 58, ay - 96 + abob * .4, 40, 66, 8); scX.fillStyle = '#111827'; scX.fill();
        scRR(ax - 53, ay - 90 + abob * .4, 30, 50, 5); scX.fillStyle = 'rgba(165,243,252,.9)'; scX.fill();
        scCirc(ax - 38, ay - 66 + abob * .4, 9, '#f472b6');
      }
    }
    scDrawParts(); scDrawFloats();
    var vg = scX.createRadialGradient(516, 470, 400, 516, 500, 800);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,2,24,.34)');
    scX.fillStyle = vg; scX.fillRect(0, 0, SCW, SCH);
  }
  function scLoop() { scDraw((Date.now() - scT0) / 1000); requestAnimationFrame(scLoop); }
  requestAnimationFrame(scLoop);

  window.__tikliveDemoSequence = [
    { event: { type: 'comment', viewer: { name: 'Ava' }, text: 'sing Spanish' }, delayMs: 300 },
    { event: { type: 'gift', viewer: { name: 'Maya' }, coins: 10 }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Ava' }, count: 100 }, delayMs: 400 },
    { event: { type: 'gift', viewer: { name: 'Noah' }, coins: 199 }, delayMs: 500 },
    { event: { type: 'gift', viewer: { name: 'Ethan' }, coins: 999 }, delayMs: 500 },
    { event: { type: 'follow', viewer: { name: 'Luna' } }, delayMs: 400 },
    { event: { type: 'share', viewer: { name: 'Zoe' } }, delayMs: 400 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId, phase: state.phase,
        setNumber: state.setNumber,
        songsThisSet: state.songsThisSet, songsTotal: state.songsTotal,
        goalSongsPerSet: SETTINGS.goalSongsPerSet,
        queued: state.queue.length,
        currentSong: state.current ? state.current.song.title : null,
        currentLang: state.current ? state.current.song.lang : null,
        costume: state.costume, reactions: state.reactions,
        requests: Object.keys(state.requests).length,
        gifters: state.gifters, friends: state.friends.length,
        setsDone: state.setsDone,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        currentViewer: state.current ? state.current.viewer.name : null,
        currentTier: state.current ? state.current.tier : null,
        currentDurationMs: state.current ? state.current.durationMs : null,
        currentShowstopper: state.current ? !!state.current.showstopper : false,
        queueNames: state.queue.map(function (q) { return q.viewer.name; }),
        requestCounts: (function () { var o = {}; for (var l in state.requests)
          o[l] = state.requests[l].count; return o; })(),
        likeBank: state.likeBank, friendNames: state.friends.slice(),
        charge: D.charge, purrClaims: D.purrClaims, overflows: D.overflows,
        jazzVotes: D.jazzVotes, popVotes: D.popVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        depthDelta: depthDelta(),
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        chantVotes: D.chantVotes, hush: D.hush ? D.hush.count : null,
        hushWins: D.hushWins, hazardWins: D.hazardWins,
        comeback: D.comeback ? D.comeback.count : null,
        comebackWins: D.comebackWins, comebackUsed: D.comebackUsed,
        goldenPending: D.goldenPending, bellClaims: D.bellClaims,
        giftsSeen: D.giftsSeen, shield: D.shield,
        shieldedPenalties: D.shieldedPenalties,
        fanXP: (function () { var o = {}; for (var n in D.fans)
          o[n] = { xp: D.fans[n].xp, rank: D.fans[n].rank }; return o; })(),
        topFan: topFan()
      };
    },
    reset: function () {
      var keep = { songsTotal: state.songsTotal,
        setsDone: state.setsDone, bestSetCoins: state.bestSetCoins };
      state = freshState();
      state.songsTotal = keep.songsTotal;
      state.setsDone = keep.setsDone;
      state.bestSetCoins = keep.bestSetCoins;
      $('sc-ceremony').classList.add('hidden');
      $('sc-scene').className = '';
      $('sc-banner').textContent = '🎁 GIFT = A SONG WITH YOUR NAME ON IT!';
      $('sc-banner').className = '';
      $('sc-song-title').textContent = '🎵 Send a gift to make me sing!';
      $('sc-lyrics').textContent = '♪ mrrp… ♪';
      $('sc-gifter').innerHTML = '';
      $('sc-eyes').textContent = '';
      resetDepthAll();
      render();
    }
  });
  render();
})();


/* ===== PASS-2 juice layer (presentation only: no scoring/event/persistence changes) ===== */
(function () {
  'use strict';
  if (window.__p2_106_singing_cat) return; window.__p2_106_singing_cat = true;
  var CFG = {"p": "sc", "react": "#sc-cat-wrap", "a": "#e879f9", "a2": "#facc15", "side": "left", "promptStyle": "bar", "glyphs": ["🎵", "🎶", "✨"], "particle": "star", "pg": "🎵", "wave": "sine", "scale": [523, 587, 659, 784, 1047], "prompt": "🎁 Gift = song / costume / reaction · 💬 request a song", "nextPrompt": "🎤 Encore set — gift to start the next song!", "teach": ["🎁 Gifts make her sing, change costume, or react", "💬 Comment a song request for the queue", "🎤 Fill the set goal for the finale ceremony"], "gifts": ["🎵 A SONG FOR YOU!", "👗 COSTUME CHANGE!", "🌟 SHOWSTOPPER!"], "like": "❤️ purr…", "comment": "🎤 request noted!", "mood": {"idle": "😺", "small": "😻", "medium": "🤩", "large": "😹", "end": "🌟"}, "moodPos": "top:356px;right:26px", "end": ["finale"], "combo": "ENCORE ENERGY",hero:function(s){return{k:'🎤 SET',v:s.songsThisSet||0,suf:' / '+(s.goalSongsPerSet||3)+' songs',sub:s.currentSong?('♪ '+s.currentSong):((s.queued||0)+' in queue · 👗 '+(s.costume||'classic')),key:s.currentSong||''};},tension:function(s){var left=(s.goalSongsPerSet||3)-(s.songsThisSet||0);
 if(left===1&&s.phase!=='finale')return'🌟 ONE SONG FROM THE FINALE!';
 if((s.queued||0)>=3)return'🎶 Queue stacked — '+(s.queued)+' songs waiting!';
 if(s.phase==='singing'&&s.currentSong)return'🎤 NOW SINGING: '+s.currentSong;
 return'';},recap:function(s){return '🌟 Set #'+(s.setNumber||1)+' complete · '+(s.songsTotal||0)+' songs all-time · '+(s.reactions||0)+' reactions';}};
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

