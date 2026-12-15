/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Slow Radio — late-night request show. Every gift queues a live portrait
   of the gifter, drawn stroke by stroke on the easel (canvas sketch of
   their avatar initial + colour, photo shown in the caption/gallery);
   finished portraits hang on the gallery wall. Song-title comments are
   requests, "for [name]" comments are dedications read on air. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '074-slow-radio',
    // Original placeholder song list (never copyrighted tracks). The
    // streamer replaces these with their licensed/original list.
    songs: [
      { title: 'Moonlight Static', artist: 'The Night Owls' },
      { title: 'Velvet Rain', artist: 'June Harbor' },
      { title: 'Slow Train Home', artist: 'Cedar & Smoke' },
      { title: 'Amber Window', artist: 'Lena Vale' },
      { title: 'Last Dance at Dawn', artist: 'The Night Owls' }
    ],
    songMs: 9000,                 // TEST-SHORTENED song (real stream:
                                  // 210000 = 3.5 min per song)
    // Portrait draw time per tier (suggested defaults, not stated on page).
    portraitMs: { small: 3200, medium: 4600, large: 6000 },
                                  // TEST-SHORTENED (real: roughly one
                                  // song, 180000-240000)
    frameByTier: { small: 'wood', medium: 'bronze', large: 'gold' },
    freePortraitQueue: false,     // suggested default OFF: no free queue
                                  // is stated; comment "portrait" only
                                  // queues if the streamer enables this
    dedicationMaxChars: 90,
    likesPerSignal: 10,           // like batch -> +signal (suggested)
    signalPerBatch: 6,
    signalBoostFollowShare: 8,
    signalDecayPerSec: 1.2,
    gallerySize: 7,               // visible gallery portraits
    queueCap: 12,
    decorativePortraits: ['🌙 the moon over the studio', '🌃 the city skyline', '🎙️ the host'],
    saveIntervalMs: 30000
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.songMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.songMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshState() {
    return {
      songIndex: 0, songStartedAt: Date.now(), songsPlayed: 0,
      requests: {},               // songIndex -> [names]
      requestedBy: {},            // viewer -> songIndex (one per song)
      current: null,              // portrait being drawn
      queue: [],                  // portraits waiting (gift-value order)
      gallery: [],                // finished portraits
      portraitsCompleted: 0,
      dedications: [],            // {from, text, read}
      currentDedication: null,
      signal: 40,                 // 0-100 signal strength
      portraitOfNight: null,
      decorativeIndex: 0, decorativeStartedAt: Date.now(),
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      likeRemainder: 0,
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var songBar = TikLive.progressBar('🎵 Now playing');
  var $ = function (id) { return document.getElementById(id); };
  $('sr-feed').appendChild(feed.root);
  $('sr-songbar').appendChild(songBar.root);
  var canvas = $('sr-canvas');
  var ctx = canvas.getContext('2d');

  // ------------------------------------------------------------ helpers
  function setMoment(t) { $('sr-moment').textContent = t; }
  function song() { return SETTINGS.songs[state.songIndex % SETTINGS.songs.length]; }
  function burst(emoji) {
    var fx = $('sr-fx');
    for (var i = 0; i < 6; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'sr-burst';
          s.textContent = [emoji, '✨', '🎵'][i % 3];
          s.style.left = (10 + Math.random() * 80) + '%';
          s.style.top = (8 + Math.random() * 36) + '%';
          s.style.fontSize = (40 + Math.random() * 36) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 120);
      })(i);
    }
  }
  function addSignal(n) {
    state.signal = Math.max(0, Math.min(100, state.signal + n));
  }

  // ------------------------------------------------------------ canvas portrait
  // Bold warm sketch: revealed stroke by stroke as progress goes 0 -> 1.
  // Viewer portraits use their avatar colour + initial (photo itself is
  // shown in caption/gallery); decorative portraits draw moon/skyline.
  function drawPortrait(progress) {
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fdf3d8'); g.addColorStop(1, '#f5d9a8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var glow = state.signal / 100;
    var rg = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    rg.addColorStop(0, 'rgba(251,191,36,' + (0.18 + glow * 0.35) + ')');
    rg.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    var p = state.current;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H * Math.min(1, progress * 1.15)); // reveal top-down
    ctx.clip();
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    if (!p) { drawDecorative(W, H); }
    else {
      var color = TikLive.colorFor(p.name);
      // halo + shoulders + head sketch
      ctx.strokeStyle = 'rgba(180,83,9,.55)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(W / 2, H * 0.42, W * 0.30, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(W / 2, H * 0.42, W * 0.21, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W / 2, H * 0.92, W * 0.34, H * 0.24, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7e6';
      ctx.font = '900 ' + Math.round(W * 0.24) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((p.name.trim().charAt(0) || '?').toUpperCase(), W / 2, H * 0.43);
      // sketch hatch strokes around the portrait
      ctx.strokeStyle = 'rgba(69,26,3,.5)'; ctx.lineWidth = 4;
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * W * 0.33, H * 0.42 + Math.sin(a) * W * 0.33);
        ctx.lineTo(W / 2 + Math.cos(a) * W * 0.38, H * 0.42 + Math.sin(a) * W * 0.38);
        ctx.stroke();
      }
      ctx.fillStyle = '#451a03';
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.fillText(p.name.slice(0, 18), W / 2, H * 0.80);
      ctx.font = '700 30px system-ui, sans-serif';
      ctx.fillStyle = '#92400e';
      ctx.fillText(p.tier === 'large' ? '★ gold frame ★' : '· slow radio ·', W / 2, H * 0.875);
    }
    ctx.restore();
    // pencil tip at the reveal edge while drawing
    if (progress < 1) {
      ctx.font = '52px system-ui, sans-serif';
      ctx.fillText('✏️', W * 0.78, Math.min(H - 30, H * progress * 1.15 + 26));
    }
  }
  function drawDecorative(W, H) {
    ctx.fillStyle = '#312e5e'; ctx.fillRect(0, 0, W, H * 0.72);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(W * 0.68, H * 0.26, W * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#312e5e';
    ctx.beginPath(); ctx.arc(W * 0.74, H * 0.22, W * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7e6';
    for (var i = 0; i < 26; i++) {
      ctx.fillRect((i * 97) % W, (i * 61) % Math.round(H * 0.5), 4, 4);
    }
    ctx.fillStyle = '#1e1b3a';
    for (var b = 0; b < 7; b++) {
      var bw = W / 7, bh = H * (0.22 + ((b * 37) % 20) / 100);
      ctx.fillRect(b * bw + 4, H * 0.72 - bh, bw - 8, bh);
      ctx.fillStyle = '#fbbf24';
      for (var wnd = 0; wnd < 6; wnd++) {
        ctx.fillRect(b * bw + 14 + (wnd % 3) * 22, H * 0.72 - bh + 16 + Math.floor(wnd / 3) * 30, 10, 13);
      }
      ctx.fillStyle = '#1e1b3a';
    }
    ctx.fillStyle = '#451a03';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('slow radio', W / 2, H * 0.86);
  }

  // ------------------------------------------------------------ portraits
  function queuePortrait(ev, tier, coins, free) {
    var name = ev.viewer.name;
    // One portrait per gifter at a time: a repeat gift upgrades the
    // queued/current portrait instead of duplicating it.
    var existing = (state.current && state.current.name === name) ? state.current
      : state.queue.filter(function (q) { return q.name === name; })[0];
    if (existing) {
      if (coins > existing.coins) {
        existing.coins = coins; existing.tier = tier;
        feed.push({ viewer: ev.viewer, text: '🎨 portrait upgraded to ' + tier + ' — gold frame energy!' });
        sortQueue(); renderAll();
      } else {
        feed.push({ viewer: ev.viewer, text: '🎨 your portrait is already in the queue!' });
      }
      return existing;
    }
    if (state.queue.length >= SETTINGS.queueCap) {
      feed.push({ viewer: ev.viewer, text: '🎨 easel queue is full — dedication noted on air!' });
      return null;
    }
    var item = {
      name: name, photoUrl: ev.viewer.photoUrl || '', tier: tier,
      coins: coins, free: !!free, queuedAt: Date.now(), dedication: null
    };
    // Attach a pending dedication from this viewer, if any.
    var ded = state.dedications.filter(function (d) { return d.from === name && !d.read; })[0];
    if (ded) { item.dedication = ded.text; ded.read = true; }
    state.queue.push(item);
    sortQueue();
    feed.push({ viewer: ev.viewer, text: '🎨 portrait queued (' + tier + ') — drawing soon!' });
    if (!state.current) startNextPortrait();
    renderAll();
    return item;
  }
  function sortQueue() {
    // Simultaneous gifts queue in gift-value order, then arrival order.
    state.queue.sort(function (a, b) {
      if (b.coins !== a.coins) return b.coins - a.coins;
      return a.queuedAt - b.queuedAt;
    });
  }
  function startNextPortrait() {
    if (state.current || !state.queue.length) return;
    state.current = state.queue.shift();
    state.current.startedAt = Date.now();
    state.current.durationMs = SETTINGS.portraitMs[state.current.tier] || SETTINGS.portraitMs.small;
    var ded = state.current.dedication;
    state.currentDedication = ded
      ? { from: state.current.name, text: ded }
      : null;
    $('sr-dedication').textContent = ded
      ? '💌 On air: “' + ded + '” — from ' + state.current.name
      : '🎙️ Now drawing ' + state.current.name + ' — send a dedication: comment “for [name]”!';
    setMoment('🎨 Drawing ' + state.current.name + ' live on the easel…');
    TikLive.audio.pop();
    renderAll();
  }
  function finishPortrait() {
    var p = state.current;
    if (!p) return;
    state.current = null;
    state.portraitsCompleted++;
    state.gallery.unshift({ name: p.name, photoUrl: p.photoUrl, tier: p.tier, coins: p.coins });
    if (state.gallery.length > 30) state.gallery.length = 30;
    setMoment('🖼️ ' + p.name + '\'s portrait is finished — up on the gallery wall!');
    feed.push({ viewer: { name: p.name, photoUrl: p.photoUrl },
      text: '🖼️ portrait finished (' + p.tier + ' frame) — gallery wall!' });
    TikLive.audio.chaChing();
    burst('🖼️');
    if (state.queue.length) startNextPortrait();
    else {
      state.decorativeIndex++;
      state.decorativeStartedAt = Date.now();
      $('sr-dedication').textContent = '💌 Dedications appear here — comment “for [name]” with your gift!';
    }
    renderAll(); save();
  }

  // ------------------------------------------------------------ songs
  function nextSong(why) {
    // Most-requested upcoming song plays next; otherwise rotate.
    var best = -1, bestCount = 0;
    Object.keys(state.requests).forEach(function (k) {
      var idx = Number(k);
      if (idx !== state.songIndex && state.requests[k].length > bestCount) {
        best = idx; bestCount = state.requests[k].length;
      }
    });
    state.songIndex = best >= 0 ? best : (state.songIndex + 1) % SETTINGS.songs.length;
    state.songStartedAt = Date.now(); armRoundMs();
    state.songsPlayed++;
    state.requestedBy = {}; // one request per viewer per song resets
    if (typeof D !== 'undefined' && D) { D.lift = null; D.liftUsed = false; } // depth: LIFT re-arms each song
    var s = song();
    setMoment('🎵 Now playing: “' + s.title + '” — ' + s.artist + (why ? ' (' + why + ')' : ''));
    feed.push({ viewer: null, text: '🎵 “' + s.title + '” — ' + s.artist });
    renderAll(); save();
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    $('sr-done').textContent = state.portraitsCompleted;
    $('sr-signal').textContent = Math.round(state.signal) + '%';
    $('sr-queue').textContent = state.queue.length + (state.current ? ' +1 drawing' : '');
    $('sr-night').textContent = state.portraitOfNight || '—';
    var s = song();
    var reqs = (state.requests[state.songIndex] || []).length;
    songBar.setLabel('🎵 “' + s.title + '” — ' + s.artist + (reqs ? ' · ' + reqs + ' requests' : ''));
    songBar.set(Math.min(effRoundMs, Date.now() - state.songStartedAt), effRoundMs);
    $('sr-next').textContent = state.current
      ? '🎨 Drawing now: ' + state.current.name + ' (' + state.current.tier + ' frame)' +
        (state.queue.length ? ' · drawing next: ' + state.queue[0].name : ' · queue open — gift to be next!')
      : '🎁 Send any gift — your portrait is drawn live, stroke by stroke!';
  }
  function renderEasel() {
    var easel = $('sr-easel');
    var p = state.current;
    easel.className = p ? 'frame-' + p.tier : 'frame-decorative';
    $('sr-caption').innerHTML = p
      ? TikLive.avatarHTML({ name: p.name, photoUrl: p.photoUrl }, 46) +
        '<span>' + TikLive.escapeHtml(p.name) + ' · ' + p.tier + ' frame</span>'
      : '🌙 Decorative portrait — ' +
        SETTINGS.decorativePortraits[state.decorativeIndex % SETTINGS.decorativePortraits.length];
  }
  function renderGallery() {
    var box = $('sr-gallery');
    if (!state.gallery.length) {
      box.innerHTML = '<div class="sr-gallery-empty">Finished portraits hang here…</div>';
      return;
    }
    box.innerHTML = state.gallery.slice(0, SETTINGS.gallerySize).map(function (g) {
      return '<div class="sr-mini' + (g.tier === 'large' ? ' gold' : '') + '">' +
        '<div class="sr-mini-face">' + TikLive.avatarHTML({ name: g.name, photoUrl: g.photoUrl }, 52) + '</div>' +
        '<div class="sr-mini-name">' + TikLive.escapeHtml(g.name) + '</div>' +
        '<div class="sr-mini-tier">' + (g.tier === 'large' ? '★ gold ★' : g.tier) + '</div></div>';
    }).join('');
  }
  function renderSongs() {
    $('sr-songs').innerHTML = SETTINGS.songs.map(function (s, i) {
      var reqs = state.requests[i] || [];
      return '<div class="sr-song' + (i === state.songIndex ? ' playing' : '') + '">' +
        (i === state.songIndex ? '▶️ ' : '🎵 ') + TikLive.escapeHtml(s.title) +
        ' <span class="req">— ' + TikLive.escapeHtml(s.artist) +
        (reqs.length ? ' · requested by ' + TikLive.escapeHtml(reqs[reqs.length - 1]) : '') +
        '</span></div>';
    }).join('');
  }
  function renderAll() { renderHud(); renderEasel(); renderGallery(); renderSongs(); }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({
      songIndex: state.songIndex, portraitsCompleted: state.portraitsCompleted,
      gallery: state.gallery.slice(0, 12),
      queue: state.queue.map(function (q) {
        return { name: q.name, photoUrl: q.photoUrl, tier: q.tier, coins: q.coins, dedication: q.dedication };
      })
    });
  }
  function restore() {
    var saved = store.load();
    if (!saved) return;
    state.songIndex = saved.songIndex || 0;
    state.portraitsCompleted = saved.portraitsCompleted || 0;
    state.gallery = saved.gallery || [];
    (saved.queue || []).forEach(function (q) {
      state.queue.push({ name: q.name, photoUrl: q.photoUrl || '', tier: q.tier || 'small',
        coins: q.coins || 0, queuedAt: Date.now(), dedication: q.dedication || null });
    });
    sortQueue();
    if (state.queue.length) startNextPortrait();
  }

  /* ---- DEPTH PASS (bespoke slow-radio): tube-amp WARMTH charge — GLOW
     taps the warm tubes (+6 warmth, 5s per-viewer) and chat/likes/gifts/
     shares/follows also charge it; at 60-99 GLOW is the GOLDEN GLOW for
     the claimer (signal +20, song extended +3s, claimer's queued/current
     portrait upgraded one frame tier), at 100 unspent the tubes OVERHEAT
     (signal -25, current portrait smudges +2s redraw). SLOW vs SWING
     vote, first to 3, switchable, 45s (slow: likes charge warmth double;
     swing: shares/follows charge warmth double). STATIC STORM hazard
     (periodic, also chat-spotted STATIC once 3+ night crew stand) vs
     TUNE x3 distinct in 8s (+10 warmth, +10 signal) or the portrait at
     the back of the easel queue fades out (signal -25 if queue empty).
     LIFT x3 comeback: once the easel queue piles up 4+ deep (or signal
     sinks to 15) chat lifts for signal +30 and the current portrait
     hurrying 2s sooner, once per song. A GOLDEN VINYL to claim (VINYL:
     claimer's portrait jumps to the front of the queue in a gold frame,
     or a free medium portrait if they have none, + shield vs the next
     overheat/static penalty) every 5 gifts. Night Crew XP ranks
     persisted in localStorage. All depth words exact-match (no clash
     with song titles / "for ..." dedications / "portrait"), a new song
     re-arms LIFT, crew persists across songs and reloads. ---- */
  var CREW_KEY = TikLive.roomKey('074-slow-radio-crew');
  var D = { warmth: 0, glowClaims: 0, overflows: 0, overflowUntil: 0,
    slowVotes: 0, swingVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, tune: null, tuneWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, staticCallers: {}, leftCount: 0, lastLeft: null,
    lift: null, liftWins: 0, liftUsed: false,
    goldenPending: 0, vinylClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, glowAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Dial Surfer', 'Night Owl', 'Request Regular', 'Studio Favourite', 'Golden Voice'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the Night Crew.' }); }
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
    feed.push({ viewer: null, text: '✨ The golden vinyl shields the studio from the ' + reason + ' — the show glows on.' });
    renderDepth();
    return true;
  }
  function addWarmth(n) {
    if (n <= 0) return;
    if (D.warmth + n >= 100) {
      D.warmth = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🔥 The tube warmth hit 100 unspent — the amp OVERHEATS with a feedback squeal!' });
      if (!consumeShield('overheat')) {
        addSignal(-25);
        if (state.current) state.current.durationMs += 2000;
        setMoment('🔥 Overheat! Signal -25' + (state.current ? ', portrait smudged +2s' : '') + ' — claim GLOW at 60-99 next time!');
        feed.push({ viewer: null, text: '🔥 Feedback squeal! Signal -25' +
          (state.current ? ' and ' + state.current.name + '\'s portrait smudges — 2s redraw.' : '.') });
        TikLive.audio.sad();
        renderAll(); save();
      }
    } else D.warmth += n;
    renderDepth();
  }
  function checkLift() {
    if (typeof D === 'undefined' || !D) return;
    if (D.lift || D.liftUsed) return;
    if (state.queue.length < 4 && state.signal > 15) return;
    D.lift = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '📶 The easel queue is piling up / signal fading — chat: LIFT x3 to lift the show!' });
    renderDepth();
  }
  function startStatic(caller) {
    var now = Date.now();
    D.lastHazardAt = now; D.hazardUntil = now + 8000; D.hazards++;
    D.nextHazardAt = now + 60000;
    D.tune = { by: {}, count: 0 };
    if (caller) D.staticCallers[caller] = (D.staticCallers[caller] || 0) + 1;
    setMoment('📻 STATIC STORM rolling in — chat TUNE x3 in 8s!');
    feed.push({ viewer: null, text: '📻 A STATIC STORM crackles over the studio' +
      (caller ? ' (spotted by ' + caller + ')' : '') + ' — chat: TUNE x3 in 8s or the back of the easel queue fades out!' });
    TikLive.audio.sad();
    renderDepth();
  }
  function resetDepthAll() {
    D.warmth = 0; D.glowClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.slowVotes = 0; D.swingVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.tune = null;
    D.tuneWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.staticCallers = {}; D.leftCount = 0; D.lastLeft = null;
    D.lift = null; D.liftWins = 0; D.liftUsed = false;
    D.goldenPending = 0; D.vinylClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0; D.chargeAt = {}; D.glowAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { warmth: document.getElementById('d-warmth'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.warmth, '🔥 OVERHEAT!', 'd-bad');
    else set(dEls.warmth, D.warmth >= 60 ? '🔥 GLOW ' + D.warmth + '!' : '🔥 warmth ' + D.warmth + '/60',
      D.warmth >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🌙SLOW ' + D.slowVotes + '·🎷SWING ' + D.swingVotes +
      (D.mode === 'slow' ? ' 🌙' : D.mode === 'swing' ? ' 🎷' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '📻 TUNE ' + (D.tune ? D.tune.count : 0) + '/3', 'd-bad');
    else if (D.lift) set(dEls.context, '📶 LIFT ' + D.lift.count + '/3!', 'd-ready');
    else if (D.goldenPending > 0) set(dEls.context, '✨ VINYL ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '✨ golden shield up', 'd-ready');
    else set(dEls.context, '✨ vinyl ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Night Crew XP', '');
  }
  function portraitOf(name) {
    if (state.current && state.current.name === name) return state.current;
    return state.queue.filter(function (q) { return q.name === name; })[0] || null;
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (word === 'GLOW') {
      if (D.warmth >= 60) {
        D.warmth = 0; D.glowClaims++; awardXP(ev.viewer, 10);
        addSignal(20); state.songStartedAt += 3000;
        var p = portraitOf(name), upgraded = '';
        if (p && p.tier !== 'large') {
          p.tier = p.tier === 'small' ? 'medium' : 'large';
          if (p === state.current) p.durationMs = SETTINGS.portraitMs[p.tier];
          upgraded = ', portrait upgraded to ' + p.tier + ' frame';
        }
        setMoment('🔥 GOLDEN GLOW! ' + name + ' claims the warmth: signal +20, song +3s' + upgraded + '!');
        feed.push({ viewer: null, text: '🔥 GLOW — ' + name +
          ' rides the golden glow: signal +20, this song plays 3s longer' + upgraded + '!' });
        burst('🔥');
        TikLive.audio.chaChing();
        renderAll(); save();
      } else if (Date.now() - (D.glowAt[name] || 0) >= 5000) {
        D.glowAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🔥 warms the tubes — warmth ' + (D.warmth + 6) + '/60 (GLOW lands at 60-99).' });
        addWarmth(6);
      }
    } else if (word === 'SLOW' || word === 'SWING') {
      var side = word === 'SLOW' ? 'slow' : 'swing';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'slow') D.slowVotes--; else if (prev === 'swing') D.swingVotes--;
        D.voters[name] = side;
        if (side === 'slow') D.slowVotes++; else D.swingVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'slow' ? '🌙 SLOW' : '🎷 SWING') +
          ' — SLOW ' + D.slowVotes + ' · SWING ' + D.swingVotes + ' (first to 3 sets the tempo).' });
        if (D.slowVotes >= 3 || D.swingVotes >= 3) {
          D.mode = D.slowVotes >= 3 ? 'slow' : 'swing';
          D.modeUntil = Date.now() + 45000;
          D.slowVotes = 0; D.swingVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'slow'
            ? '🌙 SLOW for 45s — ballad mode, every like charges warmth double.'
            : '🎷 SWING for 45s — dance-floor mode, every share/follow charges warmth double.' });
        }
      }
    } else if (word === 'STATIC') {
      if (Object.keys(D.crew).length < 3)
        feed.push({ viewer: ev.viewer, text: '📻 clear air — gather 3 night crew before a static storm can roll in.' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '📻 the dial is clear — no static right now.' });
      else startStatic(name);
    } else if (word === 'TUNE') {
      if (Date.now() < D.hazardUntil && D.tune && !D.tune.by[name]) {
        D.tune.by[name] = 1; D.tune.count++;
        awardXP(ev.viewer, 5);
        if (D.tune.count >= 3) {
          D.hazardUntil = 0; D.tune = null; D.tuneWins++;
          addSignal(10);
          setMoment('📻 Dial tuned — static cleared, signal +10!');
          feed.push({ viewer: null, text: '📻 TUNE — crew retunes the dial, static clears, +10 warmth, signal +10.' });
          addWarmth(10);
          renderAll();
        } else feed.push({ viewer: ev.viewer, text: '📻 TUNE ' + D.tune.count + '/3 — tune out the static!' });
      }
    } else if (word === 'LIFT') {
      if (D.lift && !D.lift.by[name]) {
        D.lift.by[name] = 1; D.lift.count++;
        awardXP(ev.viewer, 10);
        if (D.lift.count >= 3) {
          D.lift = null; D.liftUsed = true; D.liftWins++;
          addSignal(30);
          if (state.current)
            state.current.durationMs = Math.max(600, state.current.durationMs - 2000);
          setMoment('📶 LIFT! Signal +30 — the easel hurries, queue catching up!');
          feed.push({ viewer: null, text: '📶 LIFT — chat lifts the signal +30 and the current portrait hurries 2s sooner for the queued sitters!' });
          burst('📶');
          renderAll(); save();
        } else feed.push({ viewer: ev.viewer, text: '📶 LIFT ' + D.lift.count + '/3 — lift the show!' });
      }
    } else if (word === 'VINYL') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.vinylClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var mine = portraitOf(name);
        if (!mine) queuePortrait(ev, 'medium', 0, true);
        else if (mine !== state.current) {
          state.queue.splice(state.queue.indexOf(mine), 1);
          mine.tier = 'large';
          state.queue.unshift(mine);
        } else { mine.tier = 'large'; mine.durationMs = SETTINGS.portraitMs.large; }
        feed.push({ viewer: null, text: '✨ ' + name + ' claims the GOLDEN VINYL — front of the easel queue in a gold frame, ' +
          'and its shine shields the studio from the next overheat or static storm.' });
        burst('✨');
        renderAll(); save();
      }
    }
    renderDepth();
  }
  renderDepth();
  // depth: periodic static storm, hazard expiry, tempo expiry, lift watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var now = Date.now();
    if (Object.keys(D.crew).length >= 3 &&
        now >= D.nextHazardAt && now >= D.hazardUntil && now - D.lastHazardAt >= 20000) startStatic(null);
    if (D.tune && now >= D.hazardUntil) {
      D.tune = null; D.hazardWins++;
      if (!consumeShield('static storm')) {
        if (state.queue.length) {
          var left = state.queue.pop();
          D.leftCount++; D.lastLeft = left.name;
          setMoment('📻 Static drowns the dial — ' + left.name + '\'s portrait fades off the easel queue!');
          feed.push({ viewer: null, text: '📻 The static storm wins — ' + left.name +
            ' at the back of the easel queue fades out!' });
        } else {
          addSignal(-25);
          feed.push({ viewer: null, text: '📻 The static storm drowns the signal — signal -25!' });
        }
        renderAll();
      }
      save();
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkLift();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (['GLOW', 'SLOW', 'SWING', 'STATIC', 'TUNE', 'LIFT', 'VINYL'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); return;
    }
    if (Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addWarmth(3); // depth: chat charges the tubes
    }
    var text = String(ev.text || '').trim();
    var lower = text.toLowerCase();
    // Dedication: "for [name] ..." or "dedication: ..."
    var dedMatch = lower.match(/^(?:for|dedication:?)\s+(.+)$/);
    if (dedMatch) {
      var dedText = text.slice(0, SETTINGS.dedicationMaxChars);
      var target = (state.current && state.current.name === ev.viewer.name) ? state.current
        : state.queue.filter(function (q) { return q.name === ev.viewer.name; })[0];
      if (target) {
        target.dedication = dedText;
        if (target === state.current) {
          state.currentDedication = { from: ev.viewer.name, text: dedText };
          $('sr-dedication').textContent = '💌 On air: “' + dedText + '” — from ' + ev.viewer.name;
        }
        feed.push({ viewer: ev.viewer, text: '💌 dedication attached to your portrait!' });
      } else {
        state.dedications.push({ from: ev.viewer.name, text: dedText, read: false });
        $('sr-dedication').textContent = '💌 “' + dedText + '” — from ' + ev.viewer.name;
        feed.push({ viewer: ev.viewer, text: '💌 dedication queued — gift to get it read with your portrait!' });
      }
      setMoment('💌 Dedication from ' + ev.viewer.name + ' noted on air!');
      TikLive.audio.pop();
      renderAll();
      return;
    }
    // Song request: comment contains a song title.
    var idx = -1;
    SETTINGS.songs.forEach(function (s, i) {
      if (idx < 0 && lower.indexOf(s.title.toLowerCase()) !== -1) idx = i;
    });
    if (idx >= 0) {
      if (state.requestedBy[ev.viewer.name] !== undefined) {
        feed.push({ viewer: ev.viewer, text: '🎵 one request per song — yours is already in!' });
        return;
      }
      state.requestedBy[ev.viewer.name] = idx;
      if (!state.requests[idx]) state.requests[idx] = [];
      state.requests[idx].push(ev.viewer.name);
      feed.push({ viewer: ev.viewer, text: '🎵 requested “' + SETTINGS.songs[idx].title + '”!' });
      setMoment('🎵 ' + ev.viewer.name + ' requests “' + SETTINGS.songs[idx].title + '”!');
      TikLive.audio.pop();
      renderAll();
      return;
    }
    if (lower === 'portrait') {
      if (SETTINGS.freePortraitQueue) {
        queuePortrait(ev, 'small', 0, true);
      } else {
        feed.push({ viewer: ev.viewer, text: '🎨 portraits come with any gift — no free queue tonight!' });
      }
      return;
    }
    feed.push({ viewer: ev.viewer, text: '💬 ' + text.slice(0, 60) });
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    addWarmth(Math.min(D.mode === 'slow' ? 20 : 10,
      Math.floor(n / 20) * (D.mode === 'slow' ? 2 : 1))); // depth: likes charge warmth (SLOW doubles)
    state.likeRemainder += n;
    var batches = Math.floor(state.likeRemainder / SETTINGS.likesPerSignal);
    if (batches > 0) {
      state.likeRemainder -= batches * SETTINGS.likesPerSignal;
      addSignal(batches * SETTINGS.signalPerBatch);
      setMoment('📶 Signal rising — studio lights warm up! (' + Math.round(state.signal) + '%)');
      renderHud();
    }
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    var tier = TikLive.tier(ev.coins);
    addSignal(tier === 'large' ? 15 : tier === 'medium' ? 9 : 5);
    // depth: gifts charge warmth, earn XP, drop golden vinyls
    if (tier === 'large') { awardXP(ev.viewer, 20); addWarmth(14); }
    else if (tier === 'medium') { awardXP(ev.viewer, 8); addWarmth(10); }
    else { awardXP(ev.viewer, 5); addWarmth(6); }
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0 && D.goldenPending < 3) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '✨ Every 5th gift drops a GOLDEN VINYL — first VINYL takes it (front of easel queue, gold frame + shield).' });
    }
    renderDepth();
    queuePortrait(ev, tier, ev.coins, false);
    setMoment('🎁 ' + ev.viewer.name + ' gifts — portrait ' +
      (state.current && state.current.name === ev.viewer.name ? 'drawing now!' : 'in the queue!'));
    TikLive.audio.chaChing();
    if (tier === 'large') burst('★');
    renderAll(); save();
  });
  TikLive.on('share', function (ev) {
    if (!state.cooldowns.check('share:' + ev.viewer.name, 10000)) return;
    state.totalShares++;
    awardXP(ev.viewer, 3); addWarmth(D.mode === 'swing' ? 10 : 5); // depth: shares charge warmth (SWING doubles)
    addSignal(SETTINGS.signalBoostFollowShare);
    feed.push({ viewer: ev.viewer, text: '🔁 shared the show — signal boost! 📶' });
    setMoment('🔁 ' + ev.viewer.name + ' shares Slow Radio — signal up!');
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    awardXP(ev.viewer, 5); addWarmth(D.mode === 'swing' ? 10 : 5); // depth: follows charge warmth (SWING doubles)
    addSignal(SETTINGS.signalBoostFollowShare);
    feed.push({ viewer: ev.viewer, text: '➕ followed — welcome to the night show! 🌙' });
    setMoment('🌙 Welcome, ' + ev.viewer.name + ' — thanks for following!');
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    feed.push({ viewer: ev.viewer, text: '✨ tuned in — gift for a live portrait! 🎨' });
    TikLive.audio.beep(523, 140);
  });

  // ------------------------------------------------------------ streamer controls
  $('sr-mute').addEventListener('click', function () {
    TikLive.audio.setMuted(!TikLive.audio.isMuted());
    this.textContent = TikLive.audio.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  });
  $('sr-skip').addEventListener('click', function () { nextSong('streamer skip'); });
  $('sr-pick').addEventListener('click', function () {
    if (!state.gallery.length) { setMoment('👑 No finished portraits yet tonight!'); return; }
    var best = state.gallery.slice().sort(function (a, b) { return b.coins - a.coins; })[0];
    state.portraitOfNight = best.name;
    setMoment('👑 Portrait of the night: ' + best.name + ' (' + best.tier + ' frame)!');
    feed.push({ viewer: { name: best.name, photoUrl: best.photoUrl }, text: '👑 portrait of the night!' });
    TikLive.audio.fanfare();
    burst('👑');
    renderAll();
  });

  // ------------------------------------------------------------ loops
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(500, now - lastTick);
    lastTick = now;
    if (!TikLive.isConnected()) { // freeze song + portrait clocks
      state.songStartedAt += dt;
      if (state.current) state.current.startedAt += dt;
      return;
    }
    addSignal(-SETTINGS.signalDecayPerSec * dt / 1000);
    if (now - state.songStartedAt >= effRoundMs) { nextSong(); return; }
    if (state.current && now - state.current.startedAt >= state.current.durationMs) {
      finishPortrait();
      return;
    }
    var progress = state.current
      ? Math.min(1, (now - state.current.startedAt) / state.current.durationMs)
      : Math.min(1, (now - state.decorativeStartedAt) / SETTINGS.portraitMs.medium);
    drawPortrait(progress);
    renderHud();
  }, 200);
  // Soft slow synth notes under the show (original, no tracks shipped).
  var noteIdx = 0;
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var notes = [262, 330, 392, 330];
    TikLive.audio.beep(notes[noteIdx % notes.length], 420);
    noteIdx++;
  }, 2400);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);


  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  var srC = $('sr-scene-canvas'), srX = srC.getContext('2d');
  var SR_W = 1032, SR_H = 950;
  var srParts = [], srT0 = Date.now();
  var srPrev = { gifts: 0, done: 0, song: -1, signal: 40, queue: 0, likes: 0, comments: 0, night: null };
  var srCheerAt = 0, srSingAt = 0;
  var SR_SKINS = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#ffdbac', '#a0663a'];
  var SR_HAIR = ['#2b1a12', '#5b3a1e', '#b45309', '#111827', '#7c2d12', '#d6d3d1', '#db2777', '#2563eb'];
  function srHash(s) { var h = 0; s = String(s || '?'); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function srRnd(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function srRR(x, y, w, h, r) { srX.beginPath(); srX.moveTo(x + r, y); srX.arcTo(x + w, y, x + w, y + h, r); srX.arcTo(x + w, y + h, x, y + h, r); srX.arcTo(x, y + h, x, y, r); srX.arcTo(x, y, x + w, y, r); srX.closePath(); }
  function srCirc(x, y, r, c) { srX.fillStyle = c; srX.beginPath(); srX.arc(x, y, r, 0, 7); srX.fill(); }
  function srEll(x, y, rx, ry, c, rot) { srX.fillStyle = c; srX.beginPath(); srX.ellipse(x, y, rx, ry, rot || 0, 0, 7); srX.fill(); }
  function srLine(x1, y1, x2, y2, c, w) { srX.strokeStyle = c; srX.lineWidth = w; srX.lineCap = 'round'; srX.beginPath(); srX.moveTo(x1, y1); srX.lineTo(x2, y2); srX.stroke(); }
  function srPoly(pts, c) { srX.fillStyle = c; srX.beginPath(); srX.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) srX.lineTo(pts[i][0], pts[i][1]); srX.closePath(); srX.fill(); }
  function srSpawn(x, y, n, colors, spread, up, size, grav, shape) {
    for (var i = 0; i < n; i++) srParts.push({ x: x, y: y, vx: (Math.random() - 0.5) * spread,
      vy: -Math.random() * up - 14, life: 1, decay: 0.007 + Math.random() * 0.014,
      c: colors[i % colors.length], s: size * (0.5 + Math.random()), g: grav,
      rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.3, shape: shape || 'dot' });
    if (srParts.length > 420) srParts.splice(0, srParts.length - 420);
  }
  function srNote(x, y, s, c, rot) {
    srX.save(); srX.translate(x, y); srX.rotate(rot || 0); srX.fillStyle = c; srX.strokeStyle = c;
    srX.beginPath(); srX.ellipse(0, 0, s * 0.62, s * 0.46, -0.35, 0, 7); srX.fill();
    srX.lineWidth = s * 0.22; srX.lineCap = 'round';
    srX.beginPath(); srX.moveTo(s * 0.52, -s * 0.1); srX.lineTo(s * 0.52, -s * 1.7); srX.stroke();
    srX.beginPath(); srX.moveTo(s * 0.52, -s * 1.7);
    srX.quadraticCurveTo(s * 1.25, -s * 1.45, s * 1.05, -s * 0.8);
    srX.quadraticCurveTo(s * 0.85, -s * 1.15, s * 0.52, -s * 1.2); srX.closePath(); srX.fill();
    srX.restore();
  }
  function srDrawParts() {
    for (var i = srParts.length - 1; i >= 0; i--) { var p = srParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += p.g / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { srParts.splice(i, 1); continue; }
      srX.save(); srX.globalAlpha = Math.min(1, p.life * 1.7); srX.translate(p.x, p.y); srX.rotate(p.rot); srX.fillStyle = p.c;
      if (p.shape === 'rect') srX.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else if (p.shape === 'note') srNote(0, 0, p.s, p.c, 0);
      else if (p.shape === 'heart') { srX.beginPath(); srX.moveTo(0, p.s * 0.55);
        srX.bezierCurveTo(-p.s, -p.s * 0.1, -p.s * 0.45, -p.s * 0.85, 0, -p.s * 0.3);
        srX.bezierCurveTo(p.s * 0.45, -p.s * 0.85, p.s, -p.s * 0.1, 0, p.s * 0.55); srX.fill(); }
      else { srX.beginPath(); srX.arc(0, 0, p.s / 2, 0, 7); srX.fill(); }
      srX.restore(); }
    srX.globalAlpha = 1;
  }
  function srStar(x, y, r, c, rot) {
    srX.save(); srX.translate(x, y); srX.rotate(rot || 0); srX.fillStyle = c; srX.beginPath();
    for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? r * 0.45 : r;
      if (!i) srX.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else srX.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    srX.closePath(); srX.fill(); srX.restore();
  }

  // ---- detailed bust portrait, deterministic per viewer name ----
  function srBust(cx, cy, r, name, t, opts) {
    opts = opts || {};
    var h = srHash(name);
    var skin = SR_SKINS[h % SR_SKINS.length];
    var hairC = opts.host ? '#2b1a12' : SR_HAIR[(h >>> 3) % SR_HAIR.length];
    var outfit = opts.host ? '#7e22ce' : TikLive.colorFor(name);
    var style = opts.host ? 0 : (h >>> 5) % 6;
    var accessory = opts.host ? 3 : (h >>> 8) % 5;
    cx += Math.sin(t * 1.6 + h) * r * 0.02;
    if (style === 1) { srX.fillStyle = hairC; srRR(cx - r * 1.08, cy - r * 0.9, r * 2.16, r * 3.1, r * 0.85); srX.fill(); }
    if (style === 4) {
      srX.strokeStyle = hairC; srX.lineWidth = r * 0.52; srX.lineCap = 'round';
      srX.beginPath(); srX.moveTo(cx + r * 0.72, cy - r * 0.78);
      srX.quadraticCurveTo(cx + r * 1.5, cy + r * 0.2, cx + r * 1.18, cy + r * 1.5 + Math.sin(t * 2.4 + h) * r * 0.08); srX.stroke();
    }
    var shY = cy + r * 1.52;
    srX.fillStyle = outfit;
    srX.beginPath();
    srX.moveTo(cx - r * 1.55, shY + r * 1.5);
    srX.quadraticCurveTo(cx - r * 1.5, shY - r * 0.25, cx - r * 0.52, shY - r * 0.42);
    srX.lineTo(cx + r * 0.52, shY - r * 0.42);
    srX.quadraticCurveTo(cx + r * 1.5, shY - r * 0.25, cx + r * 1.55, shY + r * 1.5);
    srX.closePath(); srX.fill();
    srX.save(); srX.clip();
    var og = srX.createLinearGradient(cx - r * 1.5, 0, cx + r * 1.5, 0);
    og.addColorStop(0, 'rgba(255,255,255,.22)'); og.addColorStop(0.55, 'rgba(0,0,0,0)'); og.addColorStop(1, 'rgba(0,0,0,.3)');
    srX.fillStyle = og; srX.fillRect(cx - r * 1.6, shY - r * 0.6, r * 3.2, r * 2.2);
    if ((h >>> 11) % 2) {
      srX.fillStyle = 'rgba(255,255,255,.4)';
      for (var st = 0; st < 4; st++) srX.fillRect(cx - r * 1.6, shY + st * r * 0.42, r * 3.2, r * 0.15);
    } else {
      for (var dt = 0; dt < 16; dt++)
        srCirc(cx - r * 1.3 + (dt % 4) * r * 0.85, shY + Math.floor(dt / 4) * r * 0.42, r * 0.09, 'rgba(255,255,255,.45)');
    }
    srX.restore();
    srPoly([[cx - r * 0.42, shY - r * 0.44], [cx + r * 0.42, shY - r * 0.44], [cx, shY + r * 0.18]], '#fff7e6');
    srX.strokeStyle = '#fbbf24'; srX.lineWidth = Math.max(2, r * 0.05);
    srX.beginPath(); srX.arc(cx, shY - r * 0.34, r * 0.4, Math.PI * 0.18, Math.PI * 0.82); srX.stroke();
    srCirc(cx, shY + r * 0.1, r * 0.1, '#fbbf24');
    srX.fillStyle = skin; srRR(cx - r * 0.3, cy + r * 0.62, r * 0.6, r * 0.85, r * 0.22); srX.fill();
    srEll(cx, cy + r * 0.78, r * 0.3, r * 0.2, 'rgba(0,0,0,.14)');
    srEll(cx - r * 0.94, cy + r * 0.08, r * 0.2, r * 0.3, skin);
    srEll(cx + r * 0.94, cy + r * 0.08, r * 0.2, r * 0.3, skin);
    if (accessory === 4 || opts.host) {
      srCirc(cx - r * 0.96, cy + r * 0.42, r * 0.1, '#fbbf24');
      srCirc(cx + r * 0.96, cy + r * 0.42, r * 0.1, '#fbbf24');
    }
    srX.fillStyle = skin;
    srX.beginPath(); srX.ellipse(cx, cy, r * 0.94, r * 1.04, 0, 0, 7); srX.fill();
    if (style === 5) {
      srX.fillStyle = hairC;
      srX.beginPath(); srX.ellipse(cx, cy + r * 0.66, r * 0.78, r * 0.5, 0, Math.PI * 0.05, Math.PI * 0.95); srX.fill();
      srEll(cx, cy + r * 0.56, r * 0.42, r * 0.3, skin);
    }
    srX.fillStyle = hairC;
    if (style === 0) {
      srCirc(cx, cy - r * 1.22, r * 0.42, hairC);
      srEll(cx - r * 0.13, cy - r * 1.32, r * 0.2, r * 0.13, 'rgba(255,255,255,.28)');
      srX.beginPath(); srX.ellipse(cx, cy - r * 0.52, r * 0.98, r * 0.66, 0, Math.PI, 0); srX.fill();
      srEll(cx - r * 0.72, cy - r * 0.28, r * 0.3, r * 0.52, hairC);
      srEll(cx + r * 0.72, cy - r * 0.28, r * 0.3, r * 0.52, hairC);
    } else if (style === 1) {
      srX.beginPath(); srX.ellipse(cx, cy - r * 0.55, r * 1.0, r * 0.68, 0, Math.PI, 0); srX.fill();
      srEll(cx - r * 0.86, cy + r * 0.25, r * 0.26, r * 0.85, hairC);
      srEll(cx + r * 0.86, cy + r * 0.25, r * 0.26, r * 0.85, hairC);
    } else if (style === 2) {
      srX.beginPath(); srX.ellipse(cx, cy - r * 0.58, r * 0.97, r * 0.62, 0, Math.PI, 0); srX.fill();
      for (var fr = 0; fr < 5; fr++) srEll(cx - r * 0.68 + fr * r * 0.34, cy - r * 0.62, r * 0.2, r * 0.24, hairC);
    } else if (style === 3) {
      for (var cu = 0; cu < 13; cu++) {
        var ca = Math.PI + cu / 12 * Math.PI;
        srCirc(cx + Math.cos(ca) * r * 0.82, cy - r * 0.34 + Math.sin(ca) * r * 0.62, r * (0.3 + srRnd(h + cu) * 0.14), hairC);
      }
      srCirc(cx - r * 0.9, cy - r * 0.1, r * 0.32, hairC);
      srCirc(cx + r * 0.9, cy - r * 0.1, r * 0.32, hairC);
    } else if (style === 4) {
      srX.beginPath(); srX.ellipse(cx, cy - r * 0.56, r * 0.97, r * 0.64, 0, Math.PI, 0); srX.fill();
      srCirc(cx + r * 0.74, cy - r * 0.8, r * 0.17, '#ec4899');
    } else {
      srX.beginPath(); srX.ellipse(cx, cy - r * 0.66, r * 0.95, r * 0.5, 0, Math.PI, 0); srX.fill();
    }
    var blink = Math.sin(t * 1.25 + h * 0.01) > 0.983 && !opts.mini;
    srX.strokeStyle = 'rgba(43,26,18,.9)'; srX.lineWidth = Math.max(2.4, r * 0.075); srX.lineCap = 'round';
    srX.beginPath();
    srX.moveTo(cx - r * 0.56, cy - r * 0.2); srX.quadraticCurveTo(cx - r * 0.36, cy - r * 0.34, cx - r * 0.15, cy - r * 0.21);
    srX.moveTo(cx + r * 0.15, cy - r * 0.21); srX.quadraticCurveTo(cx + r * 0.36, cy - r * 0.34, cx + r * 0.56, cy - r * 0.2);
    srX.stroke();
    if (blink || opts.happy) {
      srX.lineWidth = Math.max(2.6, r * 0.08);
      srX.beginPath(); srX.arc(cx - r * 0.36, cy + r * 0.1, r * 0.19, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
      srX.beginPath(); srX.arc(cx + r * 0.36, cy + r * 0.1, r * 0.19, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
    } else {
      var look = Math.sin(t * 0.7 + h) * r * 0.045;
      [-0.36, 0.36].forEach(function (fx) {
        srEll(cx + fx * r, cy + r * 0.02, r * 0.19, r * 0.23, '#fff');
        srCirc(cx + fx * r + look, cy + r * 0.04, r * 0.115, '#3b2314');
        srCirc(cx + fx * r + look, cy + r * 0.04, r * 0.06, '#111827');
        srCirc(cx + fx * r + look + r * 0.04, cy - r * 0.03, r * 0.035, '#fff');
        srX.strokeStyle = '#1c1917'; srX.lineWidth = Math.max(2, r * 0.055);
        srX.beginPath(); srX.arc(cx + fx * r, cy, r * 0.2, Math.PI * 1.15, Math.PI * 1.85); srX.stroke();
        srLine(cx + fx * r - r * 0.17, cy - r * 0.1, cx + fx * r - r * 0.26, cy - r * 0.18, '#1c1917', Math.max(1.8, r * 0.04));
        srLine(cx + fx * r + r * 0.17, cy - r * 0.1, cx + fx * r + r * 0.26, cy - r * 0.18, '#1c1917', Math.max(1.8, r * 0.04));
      });
    }
    srLine(cx + r * 0.03, cy + r * 0.14, cx - r * 0.05, cy + r * 0.34, 'rgba(146,64,14,.65)', Math.max(2, r * 0.05));
    srEll(cx - r * 0.62, cy + r * 0.38, r * 0.2, r * 0.12, 'rgba(244,114,182,.55)');
    srEll(cx + r * 0.62, cy + r * 0.38, r * 0.2, r * 0.12, 'rgba(244,114,182,.55)');
    if ((h >>> 13) % 3 === 0) for (var fk = 0; fk < 6; fk++)
      srCirc(cx - r * 0.34 + fk * r * 0.14, cy + r * 0.3 + (fk % 2) * r * 0.05, Math.max(1.4, r * 0.028), 'rgba(146,64,14,.7)');
    if (opts.sing) {
      srEll(cx, cy + r * 0.58, r * 0.2, r * 0.26, '#7c2d12');
      srEll(cx, cy + r * 0.7, r * 0.13, r * 0.11, '#f472b6');
    } else {
      srX.strokeStyle = '#9a3412'; srX.lineWidth = Math.max(2.6, r * 0.08);
      srX.beginPath(); srX.arc(cx, cy + r * 0.42, r * 0.3, Math.PI * 0.16, Math.PI * 0.84); srX.stroke();
      srEll(cx, cy + r * 0.62, r * 0.17, r * 0.07, 'rgba(244,114,182,.75)');
    }
    if (accessory === 1) {
      srX.strokeStyle = '#451a03'; srX.lineWidth = Math.max(2.6, r * 0.07);
      srRR(cx - r * 0.62, cy - r * 0.22, r * 0.52, r * 0.46, r * 0.14); srX.stroke();
      srRR(cx + r * 0.1, cy - r * 0.22, r * 0.52, r * 0.46, r * 0.14); srX.stroke();
      srLine(cx - r * 0.1, cy - r * 0.08, cx + r * 0.1, cy - r * 0.08, '#451a03', Math.max(2.6, r * 0.07));
      srX.fillStyle = 'rgba(186,230,253,.28)';
      srRR(cx - r * 0.62, cy - r * 0.22, r * 0.52, r * 0.46, r * 0.14); srX.fill();
      srRR(cx + r * 0.1, cy - r * 0.22, r * 0.52, r * 0.46, r * 0.14); srX.fill();
    } else if (accessory === 2) {
      var bx = cx + r * 0.62, by = cy - r * 0.92;
      srPoly([[bx, by], [bx - r * 0.42, by - r * 0.26], [bx - r * 0.42, by + r * 0.26]], '#ec4899');
      srPoly([[bx, by], [bx + r * 0.42, by - r * 0.26], [bx + r * 0.42, by + r * 0.26]], '#f472b6');
      srCirc(bx, by, r * 0.14, '#be185d');
    } else if (accessory === 3) {
      srX.strokeStyle = '#451a03'; srX.lineWidth = r * 0.16;
      srX.beginPath(); srX.arc(cx, cy - r * 0.08, r * 1.02, Math.PI * 1.04, Math.PI * 1.96); srX.stroke();
      srX.fillStyle = '#b45309';
      srRR(cx - r * 1.22, cy - r * 0.34, r * 0.36, r * 0.72, r * 0.16); srX.fill();
      srRR(cx + r * 0.86, cy - r * 0.34, r * 0.36, r * 0.72, r * 0.16); srX.fill();
      srCirc(cx - r * 1.04, cy + r * 0.02, r * 0.11, '#fbbf24');
      srCirc(cx + r * 1.04, cy + r * 0.02, r * 0.11, '#fbbf24');
    }
  }

  function srRoom(t) {
    var g = srX.createLinearGradient(0, 0, 0, SR_H);
    g.addColorStop(0, '#2a1638'); g.addColorStop(0.55, '#47204a'); g.addColorStop(1, '#33182e');
    srX.fillStyle = g; srX.fillRect(0, 0, SR_W, SR_H);
    for (var i = 0; i < 130; i++) {
      var wx = (i % 13) * 84 + 30, wy = Math.floor(i / 13) * 74 + 26;
      srX.globalAlpha = 0.13;
      srPoly([[wx, wy - 11], [wx + 8, wy], [wx, wy + 11], [wx - 8, wy]], '#f9a8d4');
    }
    srX.globalAlpha = 1;
    srX.fillStyle = '#3b1d33'; srX.fillRect(0, 700, SR_W, 66);
    srX.fillStyle = '#f59e0b'; srX.globalAlpha = 0.55; srX.fillRect(0, 700, SR_W, 5); srX.globalAlpha = 1;
    for (var wp = 0; wp < 8; wp++) {
      srX.strokeStyle = 'rgba(249,168,212,.28)'; srX.lineWidth = 3;
      srRR(26 + wp * 128, 712, 104, 42, 8); srX.stroke();
    }
    var fg = srX.createLinearGradient(0, 766, 0, SR_H);
    fg.addColorStop(0, '#6b3a24'); fg.addColorStop(1, '#3d2013');
    srX.fillStyle = fg; srX.fillRect(0, 766, SR_W, SR_H - 766);
    srX.strokeStyle = 'rgba(0,0,0,.4)'; srX.lineWidth = 3;
    for (var fb = 0; fb < 9; fb++) {
      srX.beginPath(); srX.moveTo(fb * 140 - 60, SR_H); srX.lineTo(fb * 112 + 40, 766); srX.stroke();
    }
    [792, 832, 880, 934].forEach(function (fy) {
      srX.beginPath(); srX.moveTo(0, fy); srX.lineTo(SR_W, fy); srX.stroke();
    });
    srEll(508, 798, 340, 44, '#7f1d3d');
    srEll(508, 798, 306, 35, '#9d2449');
    srEll(508, 798, 236, 25, '#7f1d3d');
    for (var rd = 0; rd < 14; rd++)
      srPoly([[508 - 286 + rd * 44, 798], [508 - 275 + rd * 44, 788], [508 - 264 + rd * 44, 798], [508 - 275 + rd * 44, 808]], 'rgba(253,230,138,.6)');
    [[-20, 26, 516, 96, 1052, 20], [-20, 74, 516, 138, 1052, 68]].forEach(function (sw, si) {
      var cyq = sw[3] * 2 - (sw[1] + sw[5]) / 2;
      srX.strokeStyle = 'rgba(0,0,0,.65)'; srX.lineWidth = 3.4;
      srX.beginPath(); srX.moveTo(sw[0], sw[1]);
      srX.quadraticCurveTo(sw[2], cyq, sw[4], sw[5]); srX.stroke();
      for (var b = 0; b < 15; b++) {
        var bp = b / 14;
        var bx = (1 - bp) * (1 - bp) * sw[0] + 2 * (1 - bp) * bp * sw[2] + bp * bp * sw[4];
        var by = (1 - bp) * (1 - bp) * sw[1] + 2 * (1 - bp) * bp * cyq + bp * bp * sw[5];
        var cols = ['#fbbf24', '#f472b6', '#38bdf8', '#a3e635', '#fde68a'];
        var glow = 0.55 + 0.45 * Math.sin(t * 2.6 + b * 1.7 + si * 3);
        var bg2 = srX.createRadialGradient(bx, by + 13, 2, bx, by + 13, 34);
        bg2.addColorStop(0, cols[b % 5]); bg2.addColorStop(1, 'rgba(0,0,0,0)');
        srX.globalAlpha = glow * 0.75; srX.fillStyle = bg2;
        srX.fillRect(bx - 36, by - 22, 72, 72); srX.globalAlpha = 1;
        srLine(bx, by, bx, by + 8, '#1c1917', 3.4);
        srCirc(bx, by + 15, 7.5, cols[b % 5]);
        srCirc(bx - 2.4, by + 12, 2.4, '#fff');
      }
    });
  }
  function srWindow(t) {
    var x = 36, y = 132, w = 228, h = 342;
    var g = srX.createRadialGradient(x + w / 2, y + h / 2, 30, x + w / 2, y + h / 2, 300);
    g.addColorStop(0, 'rgba(147,197,253,.30)'); g.addColorStop(1, 'rgba(147,197,253,0)');
    srX.fillStyle = g; srX.fillRect(x - 90, y - 60, w + 220, h + 160);
    srX.fillStyle = '#5b3418'; srRR(x - 12, y - 14, w + 24, h + 28, 26); srX.fill();
    srX.save(); srRR(x, y, w, h, 18); srX.clip();
    var ng = srX.createLinearGradient(0, y, 0, y + h);
    ng.addColorStop(0, '#111133'); ng.addColorStop(0.65, '#2b2a5e'); ng.addColorStop(1, '#4a2a5e');
    srX.fillStyle = ng; srX.fillRect(x, y, w, h);
    for (var i = 0; i < 44; i++) {
      srX.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + i * 2.1));
      srCirc(x + 12 + srRnd(i + 300) * (w - 24), y + 12 + srRnd(i + 400) * 190, 1.8 + srRnd(i) * 1.8, '#fef9c3');
    }
    srX.globalAlpha = 1;
    srCirc(x + 168, y + 74, 36, '#fde68a');
    srCirc(x + 186, y + 62, 31, '#1b1b45');
    srStar(x + 62, y + 66, 11, '#fef08a', t * 0.4);
    srStar(x + 104, y + 128, 8, '#fbcfe8', -t * 0.3);
    for (var b = 0; b < 6; b++) {
      var bw = w / 6, bh = 74 + srRnd(b + 77) * 96;
      srX.fillStyle = '#171233'; srX.fillRect(x + b * bw + 3, y + h - bh, bw - 6, bh);
      for (var wn = 0; wn < 8; wn++) {
        if (srRnd(b * 20 + wn + Math.floor(t / 4)) < 0.42) continue;
        srX.fillStyle = wn % 3 ? '#fbbf24' : '#fbcfe8';
        srX.fillRect(x + b * bw + 9 + (wn % 2) * 15, y + h - bh + 12 + Math.floor(wn / 2) * 24, 8, 11);
      }
    }
    srX.strokeStyle = 'rgba(186,230,253,.5)'; srX.lineWidth = 2.4; srX.lineCap = 'round';
    for (var rn = 0; rn < 22; rn++) {
      var rx = x + srRnd(rn + 900) * w, ry = y + ((srRnd(rn + 950) * h + t * 130) % h);
      srX.beginPath(); srX.moveTo(rx, ry); srX.lineTo(rx - 5, ry + 17); srX.stroke();
    }
    srX.restore();
    srLine(x + w / 2, y, x + w / 2, y + h, '#5b3418', 11);
    srLine(x, y + h * 0.46, x + w, y + h * 0.46, '#5b3418', 11);
    [-1, 1].forEach(function (side) {
      var cx2 = side < 0 ? x + 6 : x + w - 6;
      srX.fillStyle = '#9d2449';
      srX.beginPath(); srX.moveTo(cx2, y - 8);
      srX.quadraticCurveTo(cx2 - side * 38, y + h * 0.4, cx2 - side * 14, y + h * 0.72);
      srX.lineTo(cx2 - side * 40, y + h * 0.72);
      srX.quadraticCurveTo(cx2 - side * 52, y + h * 0.35, cx2 - side * 34, y - 8);
      srX.closePath(); srX.fill();
      srX.strokeStyle = 'rgba(0,0,0,.3)'; srX.lineWidth = 3.4;
      for (var fo = 0; fo < 3; fo++) {
        srX.beginPath(); srX.moveTo(cx2 - side * (8 + fo * 11), y);
        srX.quadraticCurveTo(cx2 - side * (20 + fo * 9), y + h * 0.38, cx2 - side * (16 + fo * 8), y + h * 0.7); srX.stroke();
      }
      srCirc(cx2 - side * 24, y + h * 0.72, 8, '#fbbf24');
    });
    srX.fillStyle = '#6b3a1c'; srRR(x - 20, y + h + 12, w + 40, 20, 8); srX.fill();
    var catX = x + 150, catY = y + h + 8, breathe = Math.sin(t * 1.8) * 2.2;
    srEll(catX, catY - 12 + breathe * 0.3, 46, 21 + breathe, '#475569');
    srCirc(catX - 40, catY - 20 + breathe * 0.3, 19, '#475569');
    srPoly([[catX - 54, catY - 32], [catX - 50, catY - 50], [catX - 38, catY - 36]], '#475569');
    srPoly([[catX - 34, catY - 36], [catX - 26, catY - 52], [catX - 18, catY - 34]], '#475569');
    srPoly([[catX - 50, catY - 36], [catX - 47, catY - 45], [catX - 41, catY - 37]], '#f9a8d4');
    srX.strokeStyle = '#334155'; srX.lineWidth = 3.4; srX.lineCap = 'round';
    srX.beginPath(); srX.arc(catX - 46, catY - 20, 6, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
    srX.beginPath(); srX.arc(catX - 30, catY - 20, 6, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
    srCirc(catX - 38, catY - 12, 3, '#f472b6');
    srX.strokeStyle = '#475569'; srX.lineWidth = 11;
    srX.beginPath(); srX.moveTo(catX + 42, catY - 8);
    srX.quadraticCurveTo(catX + 74, catY - 2 + Math.sin(t * 2.2) * 6, catX + 66, catY - 30 + Math.sin(t * 2.2) * 8); srX.stroke();
    srX.strokeStyle = 'rgba(255,255,255,.5)'; srX.lineWidth = 4;
    for (var cs = 0; cs < 3; cs++) { srX.beginPath(); srX.arc(catX - 8 + cs * 20, catY - 16, 13, Math.PI * 1.15, Math.PI * 1.75); srX.stroke(); }
    if (Math.sin(t * 0.9) > 0.2) {
      srX.fillStyle = 'rgba(186,230,253,.95)'; srX.font = '900 24px system-ui, sans-serif'; srX.textAlign = 'center';
      srX.fillText('z', catX - 66, catY - 52 + Math.sin(t * 1.6) * 4);
      srX.font = '900 17px system-ui, sans-serif';
      srX.fillText('z', catX - 80, catY - 70 + Math.sin(t * 1.6 + 1) * 4);
    }
    srPoly([[x + 34, y + h + 12], [x + 66, y + h + 12], [x + 60, y + h - 24], [x + 40, y + h - 24]], '#b45309');
    for (var lf = 0; lf < 6; lf++) {
      var la = -Math.PI / 2 + (lf - 2.5) * 0.42 + Math.sin(t * 1.4 + lf) * 0.05;
      srEll(x + 50 + Math.cos(la) * 30, y + h - 34 + Math.sin(la) * 30, 9, 22, lf % 2 ? '#16a34a' : '#22c55e', la + Math.PI / 2);
    }
  }
  function srRadio(t) {
    var x = 52, y = 566, w = 214, h = 112;
    srX.fillStyle = '#5b3418'; srRR(x - 14, y + h + 6, w + 28, 18, 7); srX.fill();
    srLine(x + 6, y + h + 22, x - 2, 792, '#4a2a12', 13);
    srLine(x + w - 6, y + h + 22, x + w + 2, 792, '#4a2a12', 13);
    srLine(x + 2, 748, x + w - 2, 748, '#4a2a12', 9);
    var ax = x + w - 26, ay = y + 8;
    srLine(ax, ay, ax + 74, ay - 118 + Math.sin(t * 1.8) * 4, '#d6d3d1', 5);
    srCirc(ax + 74, ay - 118 + Math.sin(t * 1.8) * 4, 8, '#f472b6');
    for (var rg = 0; rg < 3; rg++) {
      var rp = ((t * 0.55 + rg / 3) % 1);
      srX.globalAlpha = (1 - rp) * (0.25 + state.signal / 130);
      srX.strokeStyle = '#f9a8d4'; srX.lineWidth = 4;
      srX.beginPath(); srX.arc(ax + 74, ay - 118, 16 + rp * 52, -0.9, 0.7); srX.stroke();
    }
    srX.globalAlpha = 1;
    var cg = srX.createLinearGradient(0, y, 0, y + h);
    cg.addColorStop(0, '#92400e'); cg.addColorStop(0.5, '#b45309'); cg.addColorStop(1, '#78350f');
    srX.fillStyle = cg; srRR(x, y, w, h, 22); srX.fill();
    srX.strokeStyle = '#451a03'; srX.lineWidth = 5; srRR(x, y, w, h, 22); srX.stroke();
    srX.strokeStyle = 'rgba(255,255,255,.25)'; srX.lineWidth = 3;
    srRR(x + 8, y + 8, w - 16, h - 16, 17); srX.stroke();
    var pulse = 1 + Math.sin(t * 6.4) * 0.05 * (0.4 + state.signal / 100);
    srCirc(x + 52, y + 58, 40 * pulse, '#451a03');
    srCirc(x + 52, y + 58, 32 * pulse, '#78350f');
    for (var gr = 0; gr < 5; gr++) {
      srX.strokeStyle = 'rgba(253,230,138,.75)'; srX.lineWidth = 3.4;
      srX.beginPath(); srX.arc(x + 52, y + 58, (9 + gr * 6.4) * pulse, 0, 7); srX.stroke();
    }
    srCirc(x + 52, y + 58, 7, '#fbbf24');
    srX.fillStyle = '#fef3c7'; srRR(x + 104, y + 20, 92, 44, 10); srX.fill();
    srX.strokeStyle = '#92400e'; srX.lineWidth = 3.4; srRR(x + 104, y + 20, 92, 44, 10); srX.stroke();
    for (var tk = 0; tk < 9; tk++)
      srLine(x + 112 + tk * 10, y + 52, x + 112 + tk * 10, y + (tk % 2 ? 44 : 38), '#92400e', 2.6);
    var needleX = x + 110 + (state.signal / 100) * 80;
    srLine(needleX, y + 24, needleX, y + 60, '#dc2626', 4.4);
    srX.fillStyle = '#92400e'; srX.font = '900 15px system-ui, sans-serif'; srX.textAlign = 'center';
    srX.fillText('FM ' + Math.round(state.signal), x + 150, y + 33);
    for (var eq = 0; eq < 7; eq++) {
      var eh = 5 + Math.abs(Math.sin(t * 5.2 + eq * 1.35)) * 15 * (0.35 + state.signal / 110);
      srX.fillStyle = eq < 4 ? '#4ade80' : eq < 6 ? '#facc15' : '#f472b6';
      srRR(x + 108 + eq * 13, y + 86 - eh, 9, eh, 3); srX.fill();
    }
    [122, 152, 182].forEach(function (kx, ki) {
      srCirc(x + kx, y + 99, 11, '#451a03'); srCirc(x + kx, y + 99, 7.5, '#d6d3d1');
      srLine(x + kx, y + 99, x + kx + Math.cos(t * (ki ? 0.4 : 1.2) + ki * 2) * 7,
        y + 99 + Math.sin(t * (ki ? 0.4 : 1.2) + ki * 2) * 7, '#451a03', 3.2);
    });
    srCirc(x + 24, y + h - 6, 30, '#1c1917'); srCirc(x + 24, y + h - 6, 11, '#ec4899'); srCirc(x + 24, y + h - 6, 3.4, '#fff');
    srX.strokeStyle = 'rgba(255,255,255,.35)'; srX.lineWidth = 2.4;
    srX.beginPath(); srX.arc(x + 24, y + h - 6, 21, t, t + 2.2); srX.stroke();
  }
  function srShelves(t) {
    var x = 768, w = 228;
    [140, 226].forEach(function (sy, si) {
      srX.fillStyle = '#5b3418'; srRR(x, sy, w, 16, 6); srX.fill();
      srPoly([[x + 16, sy + 16], [x + 40, sy + 16], [x + 16, sy + 42]], '#4a2a12');
      srPoly([[x + w - 16, sy + 16], [x + w - 40, sy + 16], [x + w - 16, sy + 42]], '#4a2a12');
      if (si === 0) {
        var cols = ['#ec4899', '#38bdf8', '#f59e0b', '#a3e635', '#a855f7'];
        for (var v = 0; v < 5; v++) {
          srX.save(); srX.translate(x + 30 + v * 27, sy - 34); srX.rotate(-0.06 + v * 0.03);
          srX.fillStyle = cols[v]; srRR(-13, -34, 26, 68, 4); srX.fill();
          srCirc(0, 0, 8, 'rgba(255,255,255,.85)'); srX.restore();
        }
        srPoly([[x + 182, sy], [x + 214, sy], [x + 207, sy - 30], [x + 189, sy - 30]], '#0d9488');
        for (var lf = 0; lf < 5; lf++) {
          var la = -Math.PI / 2 + (lf - 2) * 0.5 + Math.sin(t * 1.5 + lf) * 0.06;
          srEll(x + 198 + Math.cos(la) * 26, sy - 44 + Math.sin(la) * 24, 8, 19, lf % 2 ? '#16a34a' : '#4ade80', la + Math.PI / 2);
        }
      } else {
        var bcols = ['#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777'];
        for (var bk = 0; bk < 6; bk++) {
          var bh = 52 + srRnd(bk + 40) * 18;
          srX.fillStyle = bcols[bk]; srRR(x + 14 + bk * 24, sy - bh, 20, bh, 3); srX.fill();
          srX.fillStyle = 'rgba(255,255,255,.75)'; srX.fillRect(x + 17 + bk * 24, sy - bh + 9, 14, 4);
        }
        srX.fillStyle = '#fef3c7'; srRR(x + 172, sy - 40, 26, 40, 6); srX.fill();
        var fl = Math.sin(t * 11) * 3;
        var fglow = srX.createRadialGradient(x + 185, sy - 56, 3, x + 185, sy - 56, 52);
        fglow.addColorStop(0, 'rgba(251,191,36,.85)'); fglow.addColorStop(1, 'rgba(251,191,36,0)');
        srX.fillStyle = fglow; srX.fillRect(x + 130, sy - 112, 112, 112);
        srEll(x + 185 + fl * 0.4, sy - 56, 8, 15 + fl, '#fbbf24');
        srEll(x + 185 + fl * 0.4, sy - 50, 4, 8, '#fff7cc');
      }
    });
    srX.save();
    srX.shadowColor = '#f472b6'; srX.shadowBlur = 22 + Math.sin(t * 3) * 6;
    srX.strokeStyle = '#f9a8d4'; srX.lineWidth = 6;
    srX.beginPath(); srX.arc(x + 184, 92, 25, Math.PI * 0.42, Math.PI * 1.58); srX.stroke();
    srX.beginPath(); srX.arc(x + 197, 84, 19, Math.PI * 1.45, Math.PI * 0.55, true); srX.stroke();
    srX.restore();
    srStar(x + 150, 76, 10, '#fde68a', t * 0.5);
  }
  function srQueueBoard(t) {
    var x = 768, y = 284, w = 228, h = 136;
    srX.fillStyle = '#8a5a2b'; srRR(x, y, w, h, 14); srX.fill();
    srX.fillStyle = '#c68b4e'; srRR(x + 9, y + 9, w - 18, h - 18, 10); srX.fill();
    srX.fillStyle = '#451a03'; srX.font = '900 21px system-ui, sans-serif'; srX.textAlign = 'center'; srX.textBaseline = 'middle';
    srX.fillText('🎨 NEXT UP', x + w / 2, y + 26);
    var items = state.queue.slice(0, 4);
    if (!items.length) {
      srX.save(); srX.translate(x + w / 2, y + 84); srX.rotate(-0.04);
      srX.fillStyle = '#fff7e6'; srRR(-82, -34, 164, 68, 8); srX.fill();
      srCirc(0, -34, 7, '#dc2626');
      srX.fillStyle = '#7c2d12'; srX.font = '900 20px system-ui, sans-serif';
      srX.fillText('gift = portrait!', 0, -8);
      srX.font = '700 17px system-ui, sans-serif'; srX.fillStyle = '#92400e';
      srX.fillText('be the next face ✦', 0, 17);
      srX.restore();
      return;
    }
    items.forEach(function (q, i) {
      var cx2 = x + 36 + i * 53, cy2 = y + 82 + Math.sin(t * 2 + i * 1.6) * 2.4;
      srX.save(); srX.translate(cx2, cy2); srX.rotate((i % 2 ? 1 : -1) * 0.05);
      srX.fillStyle = '#fff7e6'; srRR(-24, -38, 48, 76, 7); srX.fill();
      srX.strokeStyle = q.tier === 'large' ? '#f59e0b' : q.tier === 'medium' ? '#b45309' : '#d6d3d1';
      srX.lineWidth = q.tier === 'small' ? 2.6 : 4.4; srRR(-24, -38, 48, 76, 7); srX.stroke();
      srX.save(); srRR(-20, -34, 40, 46, 5); srX.clip();
      srX.fillStyle = '#fde9d8'; srX.fillRect(-20, -34, 40, 46);
      srBust(0, -14, 15, q.name, t, { mini: true });
      srX.restore();
      srCirc(0, -38, 6, ['#dc2626', '#2563eb', '#059669', '#d97706'][i % 4]);
      srX.fillStyle = '#451a03'; srX.font = '900 15px system-ui, sans-serif'; srX.textAlign = 'center';
      var nm = q.name.length > 6 ? q.name.slice(0, 6) + '…' : q.name;
      srX.fillText(nm, 0, 26);
      if (q.tier === 'large') srStar(15, -27, 8, '#f59e0b', t);
      srX.restore();
    });
    if (state.queue.length > 4) {
      srX.fillStyle = '#451a03'; srX.font = '900 18px system-ui, sans-serif';
      srX.fillText('+' + (state.queue.length - 4) + ' more waiting…', x + w / 2, y + h - 14);
    }
  }

  function srPortraitArt(px, py, pw, ph, t, progress) {
    var p = state.current;
    var pg = srX.createLinearGradient(0, py, 0, py + ph);
    pg.addColorStop(0, '#fffaf0'); pg.addColorStop(1, '#fde9c8');
    srX.fillStyle = pg; srRR(px, py, pw, ph, 8); srX.fill();
    srX.save(); srRR(px, py, pw, ph, 8); srX.clip();
    var revealY = py + ph * Math.min(1, progress * 1.12);
    srX.strokeStyle = 'rgba(120,90,60,.35)'; srX.lineWidth = 2.4; srX.setLineDash([7, 8]);
    srX.beginPath(); srX.ellipse(px + pw / 2, py + ph * 0.4, pw * 0.27, ph * 0.27, 0, 0, 7); srX.stroke();
    srX.beginPath(); srX.ellipse(px + pw / 2, py + ph * 0.94, pw * 0.42, ph * 0.3, 0, Math.PI, 0); srX.stroke();
    srX.setLineDash([]);
    srX.strokeStyle = 'rgba(120,90,60,.16)'; srX.lineWidth = 2;
    for (var gl = 1; gl < 5; gl++) {
      srX.beginPath(); srX.moveTo(px + pw * gl / 5, py); srX.lineTo(px + pw * gl / 5, py + ph); srX.stroke();
      srX.beginPath(); srX.moveTo(px, py + ph * gl / 5); srX.lineTo(px + pw, py + ph * gl / 5); srX.stroke();
    }
    srX.save();
    srX.beginPath(); srX.moveTo(px, py); srX.lineTo(px + pw, py); srX.lineTo(px + pw, revealY);
    for (var wx = pw; wx >= 0; wx -= 26)
      srX.lineTo(px + wx, revealY + Math.sin(wx * 0.09 + t * 3) * 6);
    srX.closePath(); srX.clip();
    if (p) {
      var outfit = TikLive.colorFor(p.name);
      var bg = srX.createLinearGradient(0, py, 0, py + ph);
      bg.addColorStop(0, outfit); bg.addColorStop(1, '#2a1638');
      srX.globalAlpha = 0.88; srX.fillStyle = bg; srX.fillRect(px, py, pw, ph); srX.globalAlpha = 1;
      var halo = srX.createRadialGradient(px + pw / 2, py + ph * 0.4, 20, px + pw / 2, py + ph * 0.4, pw * 0.55);
      halo.addColorStop(0, 'rgba(253,230,138,.95)'); halo.addColorStop(0.55, 'rgba(253,230,138,.4)');
      halo.addColorStop(1, 'rgba(253,230,138,0)');
      srX.fillStyle = halo; srX.fillRect(px, py, pw, ph);
      srX.strokeStyle = 'rgba(255,247,230,.8)'; srX.lineWidth = 5;
      srX.beginPath(); srX.arc(px + pw / 2, py + ph * 0.4, pw * 0.335, 0, 7); srX.stroke();
      for (var i = 0; i < 18; i++) {
        var sx = px + 22 + srRnd(i + srHash(p.name) % 97) * (pw - 44);
        var sy = py + 20 + srRnd(i + 500) * (ph * 0.72);
        if (i % 4 === 0) srNote(sx, sy, 13, 'rgba(255,247,230,.9)', Math.sin(t * 2 + i) * 0.25);
        else srStar(sx, sy, 7 + srRnd(i + 9) * 6, 'rgba(254,240,138,.95)', t * 0.6 + i);
      }
      srBust(px + pw / 2, py + ph * 0.4, pw * 0.265, p.name, t, {});
      srX.fillStyle = 'rgba(42,22,56,.88)';
      srRR(px + pw * 0.14, py + ph - 76, pw * 0.72, 56, 16); srX.fill();
      srX.strokeStyle = p.tier === 'large' ? '#fbbf24' : 'rgba(253,230,138,.8)'; srX.lineWidth = 3.4;
      srRR(px + pw * 0.14, py + ph - 76, pw * 0.72, 56, 16); srX.stroke();
      srX.fillStyle = '#fff7e6'; srX.font = '900 37px system-ui, sans-serif';
      srX.textAlign = 'center'; srX.textBaseline = 'middle';
      srX.fillText(p.name.slice(0, 16), px + pw / 2, py + ph - 47);
      if (p.tier !== 'small') {
        var stars = p.tier === 'large' ? 3 : 2;
        for (var s2 = 0; s2 < stars; s2++)
          srStar(px + pw / 2 + (s2 - (stars - 1) / 2) * 44, py + 40, 17, '#fbbf24', Math.sin(t * 3 + s2) * 0.3);
      }
    } else {
      srDecorative(px, py, pw, ph, t);
    }
    srX.restore();
    if (progress < 0.98) {
      srX.strokeStyle = 'rgba(255,255,255,.85)'; srX.lineWidth = 4;
      srX.beginPath();
      for (var ex = 0; ex <= pw; ex += 26) {
        var ey = revealY + Math.sin(ex * 0.09 + t * 3) * 6;
        if (!ex) srX.moveTo(px + ex, ey); else srX.lineTo(px + ex, ey);
      }
      srX.stroke();
    }
    srX.restore();
    srX.strokeStyle = 'rgba(146,64,14,.5)'; srX.lineWidth = 3; srRR(px, py, pw, ph, 8); srX.stroke();
    return revealY;
  }
  function srDecorative(px, py, pw, ph, t) {
    var kind = ((state.decorativeIndex % 3) + 3) % 3;
    if (kind === 2) {
      var bg = srX.createLinearGradient(0, py, 0, py + ph);
      bg.addColorStop(0, '#7e22ce'); bg.addColorStop(1, '#2a1638');
      srX.fillStyle = bg; srX.fillRect(px, py, pw, ph);
      var halo = srX.createRadialGradient(px + pw / 2, py + ph * 0.4, 20, px + pw / 2, py + ph * 0.4, pw * 0.55);
      halo.addColorStop(0, 'rgba(253,230,138,.95)'); halo.addColorStop(1, 'rgba(253,230,138,0)');
      srX.fillStyle = halo; srX.fillRect(px, py, pw, ph);
      for (var i = 0; i < 14; i++)
        srNote(px + 30 + srRnd(i + 31) * (pw - 60), py + 34 + srRnd(i + 61) * ph * 0.6, 13,
          'rgba(255,247,230,.9)', Math.sin(t * 2 + i) * 0.3);
      srBust(px + pw / 2, py + ph * 0.4, pw * 0.265, 'Host', t, { host: true });
      srX.fillStyle = 'rgba(42,22,56,.88)'; srRR(px + pw * 0.2, py + ph - 76, pw * 0.6, 56, 16); srX.fill();
      srX.fillStyle = '#fff7e6'; srX.font = '900 34px system-ui, sans-serif'; srX.textAlign = 'center'; srX.textBaseline = 'middle';
      srX.fillText('your host ♪', px + pw / 2, py + ph - 47);
      return;
    }
    var ng = srX.createLinearGradient(0, py, 0, py + ph);
    ng.addColorStop(0, '#171233'); ng.addColorStop(0.6, '#3b2a6e'); ng.addColorStop(1, '#6d2a52');
    srX.fillStyle = ng; srX.fillRect(px, py, pw, ph);
    for (var s = 0; s < 52; s++) {
      srX.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s * 2.3));
      srCirc(px + 14 + srRnd(s + 700) * (pw - 28), py + 14 + srRnd(s + 800) * ph * 0.55, 2 + srRnd(s) * 2, '#fef9c3');
    }
    srX.globalAlpha = 1;
    var mx = px + pw * 0.7, my = py + ph * 0.24;
    var mg = srX.createRadialGradient(mx, my, 10, mx, my, 150);
    mg.addColorStop(0, 'rgba(253,230,138,.85)'); mg.addColorStop(1, 'rgba(253,230,138,0)');
    srX.fillStyle = mg; srX.fillRect(mx - 155, my - 155, 310, 310);
    srCirc(mx, my, 54, '#fde68a');
    srCirc(mx - 18, my - 14, 11, 'rgba(217,164,65,.55)');
    srCirc(mx + 16, my + 20, 14, 'rgba(217,164,65,.5)');
    srCirc(mx + 26, my - 26, 8, 'rgba(217,164,65,.5)');
    srX.strokeStyle = '#92400e'; srX.lineWidth = 4.4; srX.lineCap = 'round';
    srX.beginPath(); srX.arc(mx - 18, my + 2, 9, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
    srX.beginPath(); srX.arc(mx + 18, my + 2, 9, Math.PI * 1.1, Math.PI * 1.9); srX.stroke();
    srX.beginPath(); srX.arc(mx, my + 14, 11, Math.PI * 0.15, Math.PI * 0.85); srX.stroke();
    srEll(mx - 34, my + 14, 9, 6, 'rgba(244,114,182,.65)');
    srEll(mx + 34, my + 14, 9, 6, 'rgba(244,114,182,.65)');
    if (kind === 0) {
      srPoly([[px, py + ph], [px, py + ph * 0.78], [px + pw * 0.42, py + ph * 0.64],
        [px + pw * 0.84, py + ph * 0.78], [px + pw, py + ph * 0.78], [px + pw, py + ph]], '#241243');
      srLine(px + pw * 0.42, py + ph * 0.64, px + pw * 0.42, py + ph * 0.4, '#241243', 7);
      srLine(px + pw * 0.42, py + ph * 0.44, px + pw * 0.32, py + ph * 0.5, '#241243', 5);
      srLine(px + pw * 0.42, py + ph * 0.44, px + pw * 0.52, py + ph * 0.5, '#241243', 5);
      srCirc(px + pw * 0.42, py + ph * 0.39, 6, Math.sin(t * 3.4) > 0 ? '#f87171' : '#7f1d1d');
      for (var wn = 0; wn < 7; wn++) {
        srX.fillStyle = wn % 2 ? '#fbbf24' : '#fbcfe8';
        srRR(px + 34 + wn * (pw - 90) / 6, py + ph * 0.84, 26, 34, 5); srX.fill();
      }
      var ex2 = px + pw * 0.64, ey2 = py + ph * 0.72;
      srLine(ex2 - 22, ey2 + 44, ex2, ey2 - 30, '#12082a', 7);
      srLine(ex2 + 22, ey2 + 44, ex2, ey2 - 30, '#12082a', 7);
      srX.fillStyle = '#fef3c7'; srRR(ex2 - 26, ey2 - 34, 52, 58, 5); srX.fill();
      srCirc(ex2, ey2 - 12, 13, '#ec4899');
      srCirc(ex2 - 52, ey2 - 6, 15, '#12082a');
      srLine(ex2 - 52, ey2 + 8, ex2 - 52, ey2 + 44, '#12082a', 13);
      srLine(ex2 - 52, ey2 + 16, ex2 - 22, ey2 - 2, '#12082a', 8);
    } else {
      for (var b = 0; b < 7; b++) {
        var bw = pw / 7, bh = ph * (0.3 + srRnd(b + 55) * 0.34);
        srX.fillStyle = b % 2 ? '#1d1440' : '#241657';
        srX.fillRect(px + b * bw + 4, py + ph - bh, bw - 8, bh);
        if (b === 3) srLine(px + b * bw + bw / 2, py + ph - bh, px + b * bw + bw / 2, py + ph - bh - 44, '#1d1440', 6);
        for (var w2 = 0; w2 < 12; w2++) {
          if (srRnd(b * 31 + w2 + Math.floor(t / 5)) < 0.4) continue;
          srX.fillStyle = w2 % 3 ? '#fbbf24' : '#fbcfe8';
          srX.fillRect(px + b * bw + 12 + (w2 % 3) * 17, py + ph - bh + 16 + Math.floor(w2 / 3) * 30, 9, 13);
        }
      }
    }
    srX.fillStyle = 'rgba(42,22,56,.88)'; srRR(px + pw * 0.16 + 56, py + ph - 76, pw * 0.68, 56, 16) /* PASS-10: title clear of mascot */; srX.fill();
    srX.fillStyle = '#fff7e6'; srX.font = '900 32px system-ui, sans-serif'; srX.textAlign = 'center'; srX.textBaseline = 'middle';
    srX.fillText(kind === 0 ? 'moon over the studio' : 'the city skyline', px + pw / 2 + 56, py + ph - 47);
  }
  function srEasel(t, progress) {
    var p = state.current;
    var tier = p ? p.tier : 'decorative';
    var scale = tier === 'large' ? 1.07 : tier === 'medium' ? 1.03 : 1;
    var pw = 408 * scale, ph = 472 * scale;
    var px = 508 - pw / 2, py = 138 - (ph - 472) / 2;
    var glowA = 0.16 + state.signal / 100 * 0.3;
    var cone = srX.createLinearGradient(0, 92, 0, py + ph);
    cone.addColorStop(0, 'rgba(253,224,71,' + glowA + ')'); cone.addColorStop(1, 'rgba(253,224,71,0)');
    srPoly([[508 - 34, 96], [508 + 34, 96], [px + pw + 66, py + ph + 30], [px - 66, py + ph + 30]], cone);
    srLine(px + 42, py + ph - 30, px - 6, 798, '#6b3a1c', 19);
    srLine(px + pw - 42, py + ph - 30, px + pw + 6, 798, '#6b3a1c', 19);
    srLine(508, py - 44, 508, 798, '#5b3418', 15);
    srLine(px - 2, 742, px + pw + 2, 742, '#5b3418', 13);
    var frameC = tier === 'large' ? '#f59e0b' : tier === 'medium' ? '#b45309' : '#92400e';
    var frameD = tier === 'large' ? '#b45309' : '#5b3418';
    if (tier === 'large' || tier === 'medium') {
      var fg2 = srX.createRadialGradient(508, py + ph / 2, 60, 508, py + ph / 2, 430);
      fg2.addColorStop(0, tier === 'large' ? 'rgba(251,191,36,.5)' : 'rgba(245,158,11,.3)');
      fg2.addColorStop(1, 'rgba(251,191,36,0)');
      srX.fillStyle = fg2; srX.fillRect(px - 150, py - 90, pw + 300, ph + 220);
    }
    srEll(508, 806, pw * 0.58, 20, 'rgba(0,0,0,.4)');
    var fg3 = srX.createLinearGradient(px, py, px + pw, py + ph);
    fg3.addColorStop(0, frameC); fg3.addColorStop(0.5, '#fef3c7'); fg3.addColorStop(1, frameD);
    srX.fillStyle = tier === 'small' || tier === 'decorative' ? frameC : fg3;
    srRR(px - 17, py - 17, pw + 34, ph + 34, 16); srX.fill();
    srX.strokeStyle = frameD; srX.lineWidth = 5; srRR(px - 17, py - 17, pw + 34, ph + 34, 16); srX.stroke();
    if (tier !== 'small' && tier !== 'decorative') {
      [[px - 17, py - 17], [px + pw + 17, py - 17], [px - 17, py + ph + 17], [px + pw + 17, py + ph + 17]].forEach(function (cn) {
        srCirc(cn[0], cn[1], 15, frameC);
        srStar(cn[0], cn[1], 11, '#fef3c7', t * 0.8);
      });
    }
    var revealY = srPortraitArt(px, py, pw, ph, t, progress);
    srX.fillStyle = '#6b3a1c'; srRR(px - 8, py + ph + 22, pw + 16, 20, 8); srX.fill();
    var potCols = ['#ec4899', '#38bdf8', '#f59e0b', '#a3e635', '#a855f7', '#dc2626'];
    potCols.forEach(function (pc, i) {
      var potX = px + 44 + i * 52;
      srX.fillStyle = '#fff7e6'; srRR(potX - 17, py + ph + 2, 34, 26, 6); srX.fill();
      srEll(potX, py + ph + 4, 15, 6, pc);
    });
    srLine(px + pw - 62, py + ph + 24, px + pw - 30, py + ph - 22, '#b45309', 8);
    srPoly([[px + pw - 30, py + ph - 22], [px + pw - 20, py + ph - 40], [px + pw - 40, py + ph - 34]], '#38bdf8');
    var label = p ? p.name + ' · ' + (tier === 'large' ? '★ gold frame ★' : tier + ' frame')
      : 'decorative portrait';
    srX.font = '900 27px system-ui, sans-serif';
    var lw = Math.min(460, srX.measureText(label).width + 58);
    srX.fillStyle = 'rgba(42,22,56,.92)'; srRR(508 - lw / 2, py + ph + 52, lw, 46, 23); srX.fill();
    srX.strokeStyle = frameC; srX.lineWidth = 3.4; srRR(508 - lw / 2, py + ph + 52, lw, 46, 23); srX.stroke();
    if (p) TikLive.drawAvatar(srX, { name: p.name, photoUrl: p.photoUrl }, 508 - lw / 2 + 27, py + ph + 75, 15);
    srX.fillStyle = '#fff7e6'; srX.font = '900 27px system-ui, sans-serif';
    srX.textAlign = 'center'; srX.textBaseline = 'middle';
    srX.fillText(label, 508 + (p ? 14 : 0), py + ph + 76);
    return { px: px, py: py, pw: pw, ph: ph, revealY: revealY };
  }
  function srPendant(t) {
    srLine(508, 0, 508, 62, '#1c1917', 6);
    var glowA = 0.35 + state.signal / 100 * 0.6;
    var g = srX.createRadialGradient(508, 104, 8, 508, 104, 150);
    g.addColorStop(0, 'rgba(253,224,71,' + glowA + ')'); g.addColorStop(1, 'rgba(253,224,71,0)');
    srX.fillStyle = g; srX.fillRect(350, 0, 316, 270);
    srPoly([[458, 104], [558, 104], [532, 58], [484, 58]], '#9d2449');
    srPoly([[458, 104], [558, 104], [550, 90], [466, 90]], '#be2a57');
    srCirc(508, 110, 17, '#fef08a');
    srCirc(502, 104, 6, '#fff');
    for (var i = 0; i < 7; i++) srCirc(468 + i * 13.4, 102, 3.4, '#fbbf24');
  }
  function srHost(t, pose, brushTarget) {
    var x = 846, feetY = 800;
    var sway = Math.sin(t * 1.9) * 5;
    var bob = Math.abs(Math.sin(t * 1.9)) * 4 + (pose === 'cheer' ? Math.abs(Math.sin(t * 7)) * 13 : 0);
    var hipY = feetY - 148 - bob, shY = hipY - 104, headY = shY - 74;
    srEll(x, feetY + 8, 88, 16, 'rgba(0,0,0,.42)');
    srEll(x + 26, feetY - 96, 56, 15, '#6b3a1c');
    srLine(x - 8, feetY - 88, x - 22, feetY, '#5b3418', 12);
    srLine(x + 58, feetY - 88, x + 72, feetY, '#5b3418', 12);
    srLine(x + 26, feetY - 88, x + 26, feetY, '#5b3418', 11);
    var tap = Math.sin(t * 3.8) * 7;
    srLine(x - 20, hipY, x - 38, feetY - 66, '#3b1d5e', 27);
    srLine(x - 38, feetY - 66, x - 40, feetY - 8, '#3b1d5e', 23);
    srLine(x + 22, hipY, x + 48, feetY - 62, '#3b1d5e', 27);
    srLine(x + 48, feetY - 62, x + 62, feetY - 16 + tap * 0.4, '#3b1d5e', 23);
    srEll(x - 34, feetY - 4, 24, 10, '#dc2626'); srEll(x - 34, feetY - 8, 24, 6, '#fff');
    srEll(x + 70, feetY - 12 + tap * 0.4, 24, 10, '#dc2626'); srEll(x + 70, feetY - 16 + tap * 0.4, 24, 6, '#fff');
    var tg = srX.createLinearGradient(x - 52, 0, x + 54, 0);
    tg.addColorStop(0, '#6d28d9'); tg.addColorStop(0.55, '#8b5cf6'); tg.addColorStop(1, '#5b21b6');
    srX.fillStyle = tg; srRR(x - 52 + sway * 0.4, shY - 16, 106, 128, 30); srX.fill();
    srX.save(); srRR(x - 52 + sway * 0.4, shY - 16, 106, 128, 30); srX.clip();
    srX.fillStyle = 'rgba(253,230,138,.85)';
    [18, 44, 96].forEach(function (off) { srX.fillRect(x - 54, shY + off, 112, 10); });
    srX.restore();
    srPoly([[x - 36 + sway * 0.4, shY + 30], [x + 38 + sway * 0.4, shY + 30],
      [x + 46 + sway * 0.4, hipY + 34], [x - 44 + sway * 0.4, hipY + 34]], '#fdf3d8');
    srLine(x - 36 + sway * 0.4, shY + 30, x - 20 + sway * 0.4, shY - 8, '#fdf3d8', 9);
    srLine(x + 38 + sway * 0.4, shY + 30, x + 22 + sway * 0.4, shY - 8, '#fdf3d8', 9);
    ['#ec4899', '#38bdf8', '#f59e0b', '#a3e635'].forEach(function (sc, i) {
      srCirc(x - 24 + i * 17 + sway * 0.4, shY + 66 + (i % 2) * 30, 7 - i * 0.7, sc);
      srCirc(x - 16 + i * 17 + sway * 0.4, shY + 74 + (i % 2) * 30, 3.4, sc);
    });
    srX.strokeStyle = 'rgba(146,64,14,.55)'; srX.lineWidth = 3.4;
    srRR(x - 24 + sway * 0.4, hipY + 2, 50, 30, 7); srX.stroke();
    var skin = '#f0b98a', sleeve = '#7c3aed';
    var shL = { x: x - 46 + sway * 0.4, y: shY + 8 }, shR = { x: x + 48 + sway * 0.4, y: shY + 8 };
    if (pose === 'cheer') {
      var wv = Math.sin(t * 10) * 11;
      srLine(shL.x, shL.y, x - 96, shY - 52 + wv, sleeve, 25);
      srLine(x - 96, shY - 52 + wv, x - 112, shY - 104 + wv, sleeve, 21);
      srCirc(x - 114, shY - 112 + wv, 15, skin);
      srLine(shR.x, shR.y, x + 98, shY - 56 - wv, sleeve, 25);
      srLine(x + 98, shY - 56 - wv, x + 116, shY - 108 - wv, sleeve, 21);
      srCirc(x + 118, shY - 116 - wv, 15, skin);
    } else {
      srLine(shR.x, shR.y, x + 88, shY + 72, sleeve, 25);
      srLine(x + 88, shY + 72, x + 58, hipY + 16 + Math.sin(t * 3.8) * 5, sleeve, 21);
      srCirc(x + 56, hipY + 18 + Math.sin(t * 3.8) * 5, 14, skin);
      // palette in right hand at waist
      srX.save(); srX.translate(x + 74, shY + 92); srX.rotate(0.24 + Math.sin(t * 1.9) * 0.05);
      srEll(0, 0, 56, 40, '#b45309'); srEll(0, 0, 48, 33, '#d97706');
      srCirc(-28, 12, 10, '#8a5a2b');
      ['#ec4899', '#38bdf8', '#f59e0b', '#a3e635', '#a855f7', '#fff'].forEach(function (pc, i) {
        var a = i / 6 * Math.PI * 2;
        srEll(Math.cos(a) * 32, Math.sin(a) * 21, 10, 8, pc);
      });
      srX.restore();
      // left arm painting toward the easel
      var bx = brushTarget ? brushTarget.x : x - 150;
      var by = brushTarget ? brushTarget.y : shY + 30;
      bx += Math.sin(t * 6.2) * 9; by += Math.cos(t * 6.2) * 9;
      var elbowX = (shL.x + bx) / 2 - 8, elbowY = Math.max(shL.y, by) + 74;
      srLine(shL.x, shL.y, elbowX, elbowY, sleeve, 25);
      srLine(elbowX, elbowY, bx + 46, by + 28, sleeve, 21);
      srCirc(bx + 44, by + 27, 14, skin);
      srLine(bx + 46, by + 29, bx + 6, by + 4, '#92400e', 9);
      var paintC = state.current ? TikLive.colorFor(state.current.name) : '#ec4899';
      srPoly([[bx + 8, by + 6], [bx - 8, by - 6], [bx + 2, by + 14]], paintC);
      srCirc(bx - 4, by - 2, 6, paintC);
    }
    srX.save();
    srX.beginPath(); srX.rect(x - 120, headY - 130, 240, 168); srX.clip();
    srBust(x + sway * 0.55, headY, 56, 'Host', t, { host: true, happy: pose === 'cheer', sing: pose === 'sing' });
    srX.restore();
    srLine(1032, 452, x + 96, headY + 44, '#1c1917', 11);
    srCirc(x + 96, headY + 44, 11, '#44403c');
    srLine(x + 96, headY + 44, x + 66, headY + 30, '#1c1917', 9);
    srX.save(); srX.translate(x + 56, headY + 26); srX.rotate(0.7);
    srX.fillStyle = '#334155'; srRR(-15, -34, 30, 58, 15); srX.fill();
    srX.strokeStyle = 'rgba(255,255,255,.55)'; srX.lineWidth = 2.6;
    for (var ml = 0; ml < 4; ml++) { srX.beginPath(); srX.moveTo(-13, -24 + ml * 11); srX.lineTo(13, -24 + ml * 11); srX.stroke(); }
    srCirc(0, 30, 7, '#f472b6');
    srX.restore();
    if (pose === 'sing' && Math.random() < 0.1)
      srSpawn(x + 76, headY + 6, 1, ['#f9a8d4', '#fde68a'], 60, 66, 15, -46, 'note');
  }
  function srGallery(t) {
    srX.fillStyle = '#5b3418'; srRR(22, 812, SR_W - 44, 16, 7); srX.fill();
    srX.fillStyle = 'rgba(253,230,138,.5)'; srX.fillRect(22, 812, SR_W - 44, 4);
    srX.fillStyle = 'rgba(42,22,56,.94)'; srRR(604 - 118, 806, 236, 30, 15); srX.fill(); /* PASS-10 */
    srX.strokeStyle = '#f59e0b'; srX.lineWidth = 2.6; srRR(604 - 118, 806, 236, 30, 15); srX.stroke();
    srX.fillStyle = '#fcd34d'; srX.font = '900 20px system-ui, sans-serif'; srX.textAlign = 'center'; srX.textBaseline = 'middle';
    srX.fillText('🖼 GALLERY WALL', 604, 822);
    var items = state.gallery.slice(0, SETTINGS.gallerySize);
    var slots = Math.max(4, items.length);
    var mw = 126, gap = 12, total = slots * mw + (slots - 1) * gap;
    var startX = (SR_W - total) / 2 + 96; /* PASS-10: gallery clear of mascot (left) */
    for (var i = 0; i < slots; i++) {
      var gx = startX + i * (mw + gap), gy = 834;
      var gitem = items[i];
      srLine(gx + 22, 826, gx + mw / 2, gy + 2, 'rgba(253,230,138,.55)', 2.6);
      srLine(gx + mw - 22, 826, gx + mw / 2, gy + 2, 'rgba(253,230,138,.55)', 2.6);
      srX.save(); srX.translate(gx, gy);
      if (!gitem) {
        srX.fillStyle = 'rgba(255,247,230,.14)'; srRR(0, 0, mw, 108, 10); srX.fill();
        srX.strokeStyle = 'rgba(253,230,138,.65)'; srX.lineWidth = 3.4; srX.setLineDash([9, 8]);
        srRR(3, 3, mw - 6, 102, 9); srX.stroke(); srX.setLineDash([]);
        srX.fillStyle = 'rgba(255,247,230,.85)'; srX.font = '900 34px system-ui, sans-serif'; srX.textAlign = 'center';
        srX.fillText('?', mw / 2, 40);
        srX.font = '800 16px system-ui, sans-serif';
        srX.fillText('your portrait', mw / 2, 72);
        srX.fillText('here ✦', mw / 2, 92);
      } else {
        var isNight = state.portraitOfNight === gitem.name;
        var fc = gitem.tier === 'large' ? '#f59e0b' : gitem.tier === 'medium' ? '#b45309' : '#92400e';
        if (gitem.tier === 'large' || isNight) {
          var gg = srX.createRadialGradient(mw / 2, 54, 16, mw / 2, 54, 104);
          gg.addColorStop(0, 'rgba(251,191,36,.55)'); gg.addColorStop(1, 'rgba(251,191,36,0)');
          srX.fillStyle = gg; srX.fillRect(-52, -48, mw + 104, 204);
        }
        srX.fillStyle = fc; srRR(0, 0, mw, 108, 10); srX.fill();
        srX.strokeStyle = 'rgba(69,26,3,.8)'; srX.lineWidth = 3.4; srRR(0, 0, mw, 108, 10); srX.stroke();
        srX.save(); srRR(8, 8, mw - 16, 72, 7); srX.clip();
        var bg = srX.createLinearGradient(0, 8, 0, 80);
        bg.addColorStop(0, TikLive.colorFor(gitem.name)); bg.addColorStop(1, '#2a1638');
        srX.globalAlpha = 0.9; srX.fillStyle = bg; srX.fillRect(8, 8, mw - 16, 72); srX.globalAlpha = 1;
        srCirc(mw / 2, 42, 30, 'rgba(253,230,138,.75)');
        srBust(mw / 2, 40, 25, gitem.name, t, { mini: true });
        srX.restore();
        srX.fillStyle = '#fff7e6'; srX.font = '900 19px system-ui, sans-serif'; srX.textAlign = 'center'; srX.textBaseline = 'middle';
        var nm = gitem.name.length > 11 ? gitem.name.slice(0, 11) + '…' : gitem.name;
        srX.fillText(nm, mw / 2, 94);
        if (gitem.tier === 'large') srStar(mw - 13, 13, 11, '#fef08a', t);
        if (isNight) {
          srX.font = '30px system-ui, sans-serif';
          srX.fillText('👑', mw / 2, -16 + Math.sin(t * 3.4) * 3);
        }
      }
      srX.restore();
    }
  }
  function srPlant(x, y, s, t) {
    srEll(x, y + 4, 52 * s, 12 * s, 'rgba(0,0,0,.4)');
    srPoly([[x - 40 * s, y], [x + 40 * s, y], [x + 30 * s, y - 64 * s], [x - 30 * s, y - 64 * s]], '#9d2449');
    srX.fillStyle = '#be2a57'; srRR(x - 44 * s, y - 76 * s, 88 * s, 18 * s, 7 * s); srX.fill();
    for (var lf = 0; lf < 9; lf++) {
      var la = -Math.PI / 2 + (lf - 4) * 0.36 + Math.sin(t * 1.3 + lf * 1.4) * 0.06;
      var len = (86 + srRnd(lf + x) * 54) * s;
      srEll(x + Math.cos(la) * len * 0.72, y - 70 * s + Math.sin(la) * len * 0.72,
        13 * s, len * 0.42, lf % 2 ? '#15803d' : '#22c55e', la + Math.PI / 2);
      srLine(x, y - 70 * s, x + Math.cos(la) * len * 0.6, y - 70 * s + Math.sin(la) * len * 0.6, '#166534', 4 * s);
    }
  }

  function srDraw(t) {
    var now = Date.now();
    if (state.totalGifts !== srPrev.gifts) {
      srPrev.gifts = state.totalGifts; srCheerAt = now;
      srSpawn(508, 300, 13, ['#f472b6', '#fbbf24', '#f9a8d4', '#fff'], 340, 260, 15, 150, 'heart');
      srSpawn(508, 280, 8, ['#fde68a', '#38bdf8', '#a3e635'], 420, 300, 13, 330, 'rect');
    }
    if (state.portraitsCompleted !== srPrev.done) {
      srPrev.done = state.portraitsCompleted; srCheerAt = now;
      srSpawn(508, 240, 42, ['#fbbf24', '#ec4899', '#38bdf8', '#a3e635', '#fff'], 620, 420, 14, 380, 'rect');
      srSpawn(508, 760, 10, ['#f472b6', '#fde68a'], 520, 240, 14, 120, 'heart');
    }
    if (state.songIndex !== srPrev.song) {
      if (srPrev.song >= 0) { srSingAt = now;
        srSpawn(160, 560, 14, ['#f9a8d4', '#fde68a', '#bae6fd'], 240, 240, 16, -40, 'note'); }
      srPrev.song = state.songIndex;
    }
    if (state.signal > srPrev.signal + 5)
      srSpawn(160, 600, 12, ['#fde68a', '#f9a8d4', '#fff'], 200, 190, 10, 60);
    srPrev.signal = state.signal;
    if (state.queue.length > srPrev.queue)
      srSpawn(882, 380, 10, ['#fde68a', '#f9a8d4'], 150, 150, 10, 90);
    srPrev.queue = state.queue.length;
    if (state.totalComments !== srPrev.comments) {
      srPrev.comments = state.totalComments;
      if (state.currentDedication) srSpawn(846, 470, 8, ['#f472b6', '#fda4af'], 160, 170, 13, -30, 'heart');
    }
    if (state.portraitOfNight !== srPrev.night) {
      srPrev.night = state.portraitOfNight;
      if (state.portraitOfNight) srSpawn(516, 850, 40, ['#fbbf24', '#fef08a', '#fff'], 560, 330, 13, 300, 'rect');
    }
    if (Math.random() < 0.016 + state.signal / 2600)
      srSpawn(120 + Math.random() * 130, 560, 1, ['rgba(249,168,212,.95)', 'rgba(253,230,138,.95)'], 50, 74, 15, -42, 'note');
    if (Math.random() < 0.22)
      srSpawn(330 + Math.random() * 360, 150 + Math.random() * 430, 1,
        ['rgba(253,230,138,.8)'], 22, 16, 5, -12);
    var progress = state.current
      ? Math.min(1, (now - state.current.startedAt) / state.current.durationMs)
      : Math.min(1, (now - state.decorativeStartedAt) / SETTINGS.portraitMs.medium);
    var pose = now - srCheerAt < 1250 ? 'cheer' : now - srSingAt < 2600 ? 'sing' : 'paint';
    srRoom(t);
    srWindow(t);
    srShelves(t);
    srQueueBoard(t);
    srRadio(t);
    srPlant(986, 800, 0.72, t);
    srPlant(44, 800, 0.52, t + 3);
    var easel = srEasel(t, progress);
    srPendant(t);
    var brushTarget = progress < 0.98
      ? { x: easel.px + easel.pw - 34, y: Math.min(easel.py + easel.ph - 24, easel.revealY) }
      : { x: easel.px + easel.pw - 60, y: easel.py + easel.ph - 90 };
    srHost(t, pose, brushTarget);
    srGallery(t);
    srDrawParts();
    var vg = srX.createRadialGradient(SR_W / 2, SR_H / 2, SR_H * 0.36, SR_W / 2, SR_H / 2, SR_H * 0.82);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(24,6,24,.44)');
    srX.fillStyle = vg; srX.fillRect(0, 0, SR_W, SR_H);
  }
  function srLoop() { srDraw((Date.now() - srT0) / 1000); requestAnimationFrame(srLoop); }
  requestAnimationFrame(srLoop);


  // ------------------------------------------------------------ boot
  restore();
  renderAll();
  drawPortrait(0.35);
  feed.push({ viewer: null, text: '📻 Slow Radio is on air! Gift = live portrait, comment a song title to request it.' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'Velvet Rain' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'for Maya, happy birthday' }, delayMs: 500 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 10 }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'Slow Train Home' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'Velvet Rain' }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 40 }, delayMs: 500 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 199 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Ava', photoUrl: '' }, coins: 999 }, delayMs: 600 },
    { event: { type: 'share', viewer: { name: 'Noah', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'for Ava, this one is yours' }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 600 },
    { event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 30 }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'love this show' }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Ivy', photoUrl: '' }, coins: 199 }, delayMs: 600 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        song: song().title, songIndex: state.songIndex, songsPlayed: state.songsPlayed,
        requests: Object.keys(state.requests).map(function (k) {
          return { song: SETTINGS.songs[Number(k)].title, count: state.requests[k].length };
        }),
        drawingNow: state.current ? state.current.name : null,
        drawingTier: state.current ? state.current.tier : null,
        queue: state.queue.map(function (q) { return { name: q.name, tier: q.tier, coins: q.coins }; }),
        gallery: state.gallery.map(function (g) { return { name: g.name, tier: g.tier }; }),
        portraitsCompleted: state.portraitsCompleted,
        dedications: state.dedications.map(function (d) { return { from: d.from, text: d.text, read: d.read }; }),
        currentDedication: state.currentDedication,
        signal: Math.round(state.signal),
        portraitOfNight: state.portraitOfNight,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        songRemainingMs: Math.max(0, effRoundMs - (Date.now() - state.songStartedAt)),
        drawingDurationMs: state.current ? state.current.durationMs : null,
        warmth: D.warmth, glowClaims: D.glowClaims, overflows: D.overflows,
        slowVotes: D.slowVotes, swingVotes: D.swingVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        tune: D.tune ? D.tune.count : null,
        tuneWins: D.tuneWins, hazardWins: D.hazardWins,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        topStaticCaller: (function () { var t = topOf(D.staticCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        leftCount: D.leftCount, lastLeft: D.lastLeft,
        lift: D.lift ? D.lift.count : null,
        liftWins: D.liftWins, liftUsed: D.liftUsed,
        goldenPending: D.goldenPending, vinylClaims: D.vinylClaims,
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
      store.clear();
      $('sr-dedication').textContent = '💌 Dedications appear here — comment “for [name]” with your gift!';
      setMoment('🌙 The studio is warm and the vinyl is spinning…');
      renderAll();
      drawPortrait(0.35);
    }
  });
})();


/* ===== PASS-2 JUICE LAYER (visual/audio only — scoring, event mapping,
   persistence and test sequences untouched) ===== */
(function () {
  'use strict';
  var CFG = {"scene": "sr-scene", "lb": null, "anchor": [0.5, 0.42], "promptTop": 14, "accent": "#be185d", "accent2": "#fde68a", "glow": "rgba(253,230,138,.32)", "card": "rgba(42,20,40,.95)", "vig": "rgba(190,24,93,.5)", "palette": ["#fde68a", "#f9a8d4", "#c4b5fd", "#93c5fd", "#ffffff"], "glyphs": ["\u266a", "\u266b", "\ud83c\udfa8", "\u2b50"], "shape": "circle", "gravity": -0.03, "burstUp": 3, "amb": [0.15, -0.8], "ambGlyph": true, "wave": "sine", "scale": [440, 523, 587, 659, 784], "special": "ripple", "stampWord": "ON AIR!", "prompt": "\ud83c\udf81 ANY GIFT = YOUR PORTRAIT, DRAWN LIVE!", "tips": ["\ud83c\udfa8 Bigger gift = bigger, gold frame!", "\ud83d\udcac Comment a song title to request it!", "\ud83d\udc8c Comment \u201cfor [name]\u201d = dedication!", "\u2764\ufe0f Likes boost the signal!"], "attractTitle": "\ud83d\udcfb SLOW RADIO \ud83c\udf19", "mood0": "\ud83c\udf99\ufe0f Host: mellow", "comboWords": ["WARMING UP!", "GOLDEN HOUR!", "REQUEST RUSH!", "RADIO FEVER!"], "labels": {"small": "{n} \u2014 portrait queued \ud83c\udfa8", "medium": "{n} \u2014 BIG FRAME! \ud83d\uddbc\ufe0f", "large": "{n} \u2014 GOLD FRAME!! \ud83d\udc51", "like": "signal + \u2764\ufe0f", "comment": "{n} requests \u266a", "follow": "{n} tunes in \ud83d\udcfb", "share": "{n} tunes in \ud83d\udcfb", "join": "{n} found the station \ud83c\udf19"}, "mood": "return s.queue.length>=3?'\ud83c\udf99\ufe0f Host: \ud83e\udd29 full easel queue!':s.drawingNow?'\ud83c\udf99\ufe0f Host: \ud83c\udfa8 drawing '+s.drawingNow:'\ud83c\udf99\ufe0f Host: \ud83d\ude0c mellow';", "tension": "if(s.queue.length>=4&&p.queue.length<4)return['queue','\ud83d\uddbc\ufe0f '+s.queue.length+' portraits in the queue \u2014 the easel is HOT tonight!','warm']; if(s.portraitsCompleted===4&&p.portraitsCompleted<4)return['gallery','\ud83c\udfc6 Gallery wall nearly full \u2014 one frame left!','good']; return null;", "celebrate": "if(s.portraitsCompleted>p.portraitsCompleted)return['\ud83d\uddbc\ufe0f PORTRAIT FINISHED!','Hung on the gallery wall \u2014 '+s.portraitsCompleted+' done tonight, '+s.queue.length+' still queued. Next sitter, please!']; return null;"};
  try { init(); } catch (e) { /* juice must never break the game */ }
  function init() {
    if (!window.TikLive) return;
    var scene = document.getElementById(CFG.scene);
    if (!scene) return;
    scene.style.setProperty('--p2-accent', CFG.accent);
    scene.style.setProperty('--p2-accent2', CFG.accent2);
    scene.style.setProperty('--p2-glow', CFG.glow);
    scene.style.setProperty('--p2-card', CFG.card);
    var top = CFG.promptTop || 14;

    var spot = document.createElement('div'); spot.className = 'p2-spot';
    spot.style.left = (CFG.anchor[0] * 100) + '%'; spot.style.top = (CFG.anchor[1] * 100) + '%';
    scene.appendChild(spot);
    var vig = document.createElement('div'); vig.className = 'p2-vig';
    vig.style.boxShadow = 'inset 0 0 140px 50px ' + CFG.vig;
    scene.appendChild(vig);
    var fx = document.createElement('canvas'); fx.className = 'p2-fx';
    scene.appendChild(fx);
    var ctx = fx.getContext('2d');
    var W = 1032, H = 900;
    function sizeFx() { W = scene.clientWidth || 1032; H = scene.clientHeight || 900; fx.width = Math.round(W/2); fx.height = Math.round(H/2); }
    sizeFx(); window.addEventListener('resize', sizeFx); setTimeout(sizeFx, 600);

    var prompt = document.createElement('div'); prompt.className = 'p2-prompt';
    prompt.style.bottom = '92px'; prompt.textContent = CFG.prompt;
    scene.appendChild(prompt);
    var comboEl = document.createElement('div'); comboEl.className = 'p2-combo';
    comboEl.style.top = (top + 4) + 'px';
    comboEl.innerHTML = '<div class="p2-combo-n">x0</div><div class="p2-combo-w"></div><div class="p2-combo-bar"><div class="p2-combo-fill"></div></div>';
    scene.appendChild(comboEl);
    var comboN = comboEl.querySelector('.p2-combo-n'), comboW = comboEl.querySelector('.p2-combo-w'),
        comboFill = comboEl.querySelector('.p2-combo-fill');
    var moodEl = document.createElement('div'); moodEl.className = 'p2-mood';
    moodEl.style.top = (top + 84) + 'px'; moodEl.style.left = 'auto'; moodEl.style.right = '14px'; moodEl.style.transformOrigin = 'right center'; moodEl.textContent = CFG.mood0;
    scene.appendChild(moodEl);
    var muteBtn = document.createElement('button'); muteBtn.className = 'p2-mute';
    muteBtn.style.top = (top + 2) + 'px'; muteBtn.title = 'Sound on/off';
    function paintMute() { muteBtn.textContent = TikLive.audio.isMuted() ? '🔇' : '🔊'; }
    paintMute();
    muteBtn.addEventListener('click', function () { TikLive.audio.setMuted(!TikLive.audio.isMuted()); paintMute(); });
    scene.appendChild(muteBtn);
    var tensionEl = document.createElement('div'); tensionEl.className = 'p2-tension';
    tensionEl.style.top = (top + 84) + 'px'; scene.appendChild(tensionEl);
    var cardEl = document.createElement('div'); cardEl.className = 'p2-card';
    cardEl.innerHTML = '<div class="p2-card-t"></div><div class="p2-card-s"></div>';
    scene.appendChild(cardEl);
    var stampEl = document.createElement('div'); stampEl.className = 'p2-stamp';
    scene.appendChild(stampEl);

    // ---------- synth SFX tiers (own context, mute shared with engine) ----------
    var AC = null;
    function tone(f, dur, type, gain, delay, slide) {
      if (TikLive.audio.isMuted()) return;
      try {
        if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return; AC = new C(); }
        if (AC.state === 'suspended') AC.resume().catch(function () {});
        var t0 = AC.currentTime + (delay || 0);
        var o = AC.createOscillator(), g = AC.createGain();
        o.type = type || CFG.wave; o.frequency.setValueAtTime(f, t0);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t0 + dur);
        g.gain.setValueAtTime(gain || 0.07, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.03);
      } catch (e) {}
    }
    function arp(n, step, dur, gain) {
      for (var i = 0; i < n; i++) tone(CFG.scale[i % CFG.scale.length] * (i >= CFG.scale.length ? 2 : 1), dur || 0.22, CFG.wave, gain || 0.07, i * (step || 0.09));
    }
    function sfx(kind) {
      if (kind === 'small') { tone(CFG.scale[0], 0.14, CFG.wave, 0.06); tone(CFG.scale[2], 0.18, CFG.wave, 0.05, 0.06); }
      else if (kind === 'medium') arp(3, 0.08, 0.24, 0.07);
      else if (kind === 'large') { tone(CFG.scale[0] / 2, 0.5, 'sine', 0.13, 0, -60); arp(5, 0.09, 0.3, 0.08); }
      else if (kind === 'combo') tone(CFG.scale[Math.min(CFG.scale.length - 1, combo)] * 2, 0.12, 'triangle', 0.05);
      else if (kind === 'alarm') { tone(196, 0.28, 'square', 0.05); tone(196, 0.28, 'square', 0.05, 0.34); }
      else if (kind === 'fanfare') { arp(6, 0.12, 0.42, 0.08); tone(CFG.scale[0] / 2, 0.8, 'sine', 0.1, 0); }
      else if (kind === 'sad') { tone(CFG.scale[2], 0.35, 'sine', 0.07); tone(CFG.scale[0], 0.55, 'sine', 0.07, 0.3, -40); }
      else tone(CFG.scale[1], 0.12, CFG.wave, 0.045);
    }

    // ---------- particles / floating text ----------
    var parts = [], floats = [], rings = [];
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function burst(x, y, n, power, glyphMix) {
      for (var i = 0; i < n; i++) {
        var a = rnd(0, Math.PI * 2), v = rnd(0.25, 1) * (power || 7);
        parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (CFG.burstUp || 3),
          g: CFG.gravity, life: 1, decay: rnd(0.008, 0.02), size: rnd(7, 20),
          rot: rnd(0, 6.3), vr: rnd(-0.25, 0.25),
          col: CFG.palette[(Math.random() * CFG.palette.length) | 0],
          glyph: (glyphMix && Math.random() < glyphMix) ? CFG.glyphs[(Math.random() * CFG.glyphs.length) | 0] : null,
          shape: CFG.shape });
      }
      if (parts.length > 380) parts.splice(0, parts.length - 380);
    }
    function rain(n) {
      for (var i = 0; i < n; i++) parts.push({ x: rnd(0, W), y: rnd(-H * 0.35, -10), vx: rnd(-1.6, 1.6),
        vy: rnd(2.5, 6), g: 0.05, life: 1, decay: rnd(0.003, 0.007), size: rnd(9, 24),
        rot: rnd(0, 6.3), vr: rnd(-0.3, 0.3), col: CFG.palette[(Math.random() * CFG.palette.length) | 0],
        glyph: Math.random() < 0.22 ? CFG.glyphs[(Math.random() * CFG.glyphs.length) | 0] : null, shape: CFG.shape });
    }
    function floatText(x, y, text, size, col) { /* PASS-9 registry claim, lane stack */
      if (__tlF9.recap()) return;
      for (var i = 0; i < floats.length; i++) if (floats[i].text === text) { floats[i].t = 0; return; }
      if (floats.length >= 4) { var old = floats.shift(); if (old) __tlF9.release(old.tlId); }
      var used = {}, lane = 0; floats.forEach(function (f) { used[f.lane] = 1; }); while (used[lane]) lane++;
      var fy0 = H * 0.44 - lane * 78, fsz = size || 44;
      var cl = __tlF9.claim(fx, W, H, W / 2, fy0, Math.max(180, text.length * fsz * 0.62), fsz * 0.85, 'juice',text);
      if(cl&&cl.merged){var mf=floats.filter(function(f){return f.tlId===cl.id;})[0];if(mf)mf.text=text+' \u00d7'+cl.count;return;}
      floats.push({ x: W / 2 + (cl ? cl.dx : 0), y: fy0 + (cl ? cl.dy : 0), lane: lane, text: text, size: fsz, col: col || '#fff', t: 0, tlId: cl && cl.id });
    }
    function ring(x, y, col, max) { rings.push({ x: x, y: y, r: 12, max: max || 260, col: col || CFG.accent2, a: 0.9 }); }
    // ambient parallax: far layer small/slow, near layer big/fast
    var amb = [];
    for (var ai = 0; ai < 24; ai++) amb.push({ x: Math.random(), y: Math.random(), far: ai < 15, ph: rnd(0, 6.3) });
    var lastT = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min(7, (now - lastT) / 16.7); lastT = now;
      ctx.setTransform(0.5,0,0,0.5,0,0); ctx.clearRect(0, 0, W, H);
      // ambient
      for (var i = 0; i < amb.length; i++) {
        var p = amb[i], sp = (p.far ? 0.00016 : 0.00042) * dt;
        p.x += CFG.amb[0] * sp; p.y += CFG.amb[1] * sp; p.ph += 0.02 * dt;
        if (p.x > 1.05) p.x = -0.05; if (p.x < -0.05) p.x = 1.05;
        if (p.y > 1.05) p.y = -0.05; if (p.y < -0.05) p.y = 1.05;
        var ax = p.x * W + Math.sin(p.ph) * (p.far ? 8 : 20), ay = p.y * H;
        ctx.globalAlpha = p.far ? 0.16 : 0.3;
        ctx.fillStyle = CFG.palette[i % CFG.palette.length];
        if (CFG.ambGlyph && !p.far) { ctx.font = '30px serif'; ctx.fillText(CFG.glyphs[i % CFG.glyphs.length], ax, ay); }
        else { ctx.beginPath(); ctx.arc(ax, ay, p.far ? 4 : 9, 0, 6.3); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      // rings
      rings = rings.filter(function (r) { return r.a > 0.02; });
      rings.forEach(function (r) {
        r.r += (r.max - r.r) * 0.09 * dt; r.a *= Math.pow(0.94, dt);
        ctx.globalAlpha = r.a; ctx.strokeStyle = r.col; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.3); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // particles with gravity
      parts = parts.filter(function (p) { return p.life > 0 && p.y < H + 60; });
      parts.forEach(function (p) {
        p.vy += p.g * dt; p.vx *= Math.pow(0.985, dt); p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt; p.life -= p.decay * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        if (p.glyph) { ctx.font = (p.size * 1.7) + 'px serif'; ctx.textAlign = 'center'; ctx.fillText(p.glyph, 0, 0); }
        else if (p.shape === 'rect') { ctx.fillStyle = p.col; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
        else if (p.shape === 'bubble') { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 6.3); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(-p.size / 6, -p.size / 6, p.size / 7, 0, 6.3); ctx.fill(); }
        else { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 6.3); ctx.fill(); }
        ctx.restore();
      });
      ctx.globalAlpha = 1;
      // floating score text: pop-in overshoot, rise, fade (tween, no teleport)
      floats = floats.filter(function (f) { var k = f.t < 1; if (!k) __tlF9.release(f.tlId); return k; });
      floats.forEach(function (f) {
        f.t += 0.02 * dt;
        __tlF9.update(f.tlId, fx, W, H, f.x, f.y - f.t * 90, Math.max(180, f.text.length * f.size * 0.62), f.size * 0.85);
        var pop = f.t < 0.16 ? (0.4 + (f.t / 0.16) * 0.85) : 1.25 - Math.min(0.25, (f.t - 0.16) * 0.5);
        var y = f.y - f.t * 90;
        ctx.save(); ctx.translate(f.x, y); ctx.scale(pop, pop);
        ctx.globalAlpha = (f.t > 0.72 ? Math.max(0, 1 - (f.t - 0.72) / 0.28) : 1) * __tlF9.fade();
        ctx.font = '900 ' + f.size + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.col; ctx.fillText(f.text, 0, 0); ctx.restore();
      });
      ctx.globalAlpha = 1;
      // combo decay bar
      if (combo > 0) {
        var left = Math.max(0, 1 - (Date.now() - comboAt) / 4500);
        comboFill.style.width = (left * 100) + '%';
        if (left <= 0) { combo = 0; comboEl.classList.remove('p2-on'); }
      }
    }
    requestAnimationFrame(frame);

    // ---------- shake / hit-stop / squash ----------
    function shake(mag) {
      if (!scene.animate) return;
      var k = [], n = 7;
      for (var i = 0; i <= n; i++) {
        var d = mag * (1 - i / n);
        k.push({ transform: 'translate(' + rnd(-d, d).toFixed(1) + 'px,' + rnd(-d, d).toFixed(1) + 'px) rotate(' + rnd(-d, d) * 0.06 + 'deg)' });
      }
      k.push({ transform: 'none' });
      scene.animate(k, { duration: 420, easing: 'ease-out' });
    }
    function squash(el, sx, sy, base) {
      base = base || '';
      if (el && el.animate) el.animate([
        { transform: base + ' scale(' + sx + ',' + sy + ')' },
        { transform: base + ' scale(1.06,0.94)' },
        { transform: base + ' scale(1,1)' }
      ], { duration: 380, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    }

    // ---------- combo / prompt rotation / attract ----------
    var combo = 0, comboAt = 0, comboShown = 0, lastEventAt = Date.now(), tipIdx = 0, attractOn = false;
    function comboWord() {
      var w = CFG.comboWords;
      return combo >= 12 ? w[3] : combo >= 8 ? w[2] : combo >= 5 ? w[1] : combo >= 3 ? w[0] : '';
    }
    function bumpCombo(weight) {
      var now = Date.now();
      combo = (now - comboAt < 4500) ? combo + weight : weight;
      comboAt = now;
      if (combo >= 2) {
        comboEl.classList.add('p2-on');
        var from = comboShown, to = combo, t0 = performance.now();
        (function countUp(t) {
          var k = Math.min(1, (t - t0) / 320);
          comboShown = Math.round(from + (to - from) * k);
          comboN.textContent = 'x' + comboShown;
          if (k < 1) requestAnimationFrame(countUp);
        })(t0);
        comboW.textContent = comboWord();
        squash(comboEl, 1.25, 0.78);
        if (combo === 5 || combo === 8 || combo === 12) {
          floatText(W / 2, H * 0.34, comboWord() + ' x' + combo + '!', 40, CFG.accent2);
          burst(W / 2, H * 0.36, 26, 8, 0.3); sfx('combo');
        }
      }
    }
    setInterval(function () {
      tipIdx++;
      var idle = Date.now() - lastEventAt;
      if (idle > 15000) { // attract mode teaches the format
        attractOn = true;
        showCard(CFG.attractTitle, CFG.tips[tipIdx % CFG.tips.length] + '<br><br>👇 ' + CFG.prompt, 5600);
      } else if (!attractOn) {
        prompt.classList.add('p2-fade');
        setTimeout(function () {
          prompt.textContent = (tipIdx % 5 === 4) ? CFG.tips[tipIdx % CFG.tips.length] : CFG.prompt;
          prompt.classList.remove('p2-fade');
        }, 360);
      }
    }, 8000);

    var cardTimer = null;
    function showCard(title, sub, ms) {
      cardEl.querySelector('.p2-card-t').innerHTML = title;
      cardEl.querySelector('.p2-card-s').innerHTML = sub;
      cardEl.classList.add('p2-on');
      squash(cardEl, 1.08, 0.92, 'translate(-50%,-50%)');
      clearTimeout(cardTimer);
      cardTimer = setTimeout(function () { cardEl.classList.remove('p2-on'); attractOn = false; }, ms || 4500);
    }
    var tensionTimer = null, tensionKey = '', tensionAt = 0;
    function showTension(key, text, level) {
      var now = Date.now();
      if (key === tensionKey && now - tensionAt < 12000) return;
      tensionKey = key; tensionAt = now;
      tensionEl.textContent = text;
      tensionEl.className = 'p2-tension p2-on' + (level ? ' p2-' + level : '');
      squash(tensionEl, 1.12, 0.88, 'translateX(-50%)');
      clearTimeout(tensionTimer);
      tensionTimer = setTimeout(function () { tensionEl.classList.remove('p2-on'); }, 3400);
    }
    function stamp(word) {
      stampEl.textContent = word;
      stampEl.classList.remove('p2-on'); void stampEl.offsetWidth;
      stampEl.classList.add('p2-on');
    }
    function celebrate(title, sub, sad) {
      showCard(title, sub, 3800);
      if (sad) { sfx('sad'); vig.classList.add('p2-on'); setTimeout(function () { vig.classList.remove('p2-on'); }, 1600); return; }
      sfx('fanfare'); rain(90); shake(9);
      setTimeout(function () { rain(70); burst(W / 2, H * 0.4, 60, 11, 0.35); }, 650);
      if (CFG.special === 'stamp') stamp(CFG.stampWord);
    }

    // ---------- event reactions ----------
    function anchorPt(jit) {
      return [W * CFG.anchor[0] + rnd(-(jit || 230), jit || 230), H * CFG.anchor[1] + rnd(-120, 90)];
    }
    function react(ev) {
      lastEventAt = Date.now();
      if (attractOn) { cardEl.classList.remove('p2-on'); attractOn = false; }
      var name = (ev.viewer && ev.viewer.name) || 'Viewer';
      var pt = anchorPt();
      spot.style.left = (pt[0] / W * 100) + '%'; spot.style.top = (pt[1] / H * 100) + '%';
      if (ev.type === 'gift') {
        var t = ev.tier || TikLive.tier(ev.coins);
        bumpCombo(t === 'large' ? 3 : t === 'medium' ? 2 : 1);
        if (t === 'small') {
          burst(pt[0], pt[1], 16, 6, 0.4); ring(pt[0], pt[1], CFG.accent2, 150);
          floatText(pt[0], pt[1] - 40, CFG.labels.small.replace('{n}', name), 34, '#fff'); sfx('small');
        } else if (t === 'medium') {
          burst(pt[0], pt[1], 38, 9, 0.45); ring(pt[0], pt[1], CFG.accent2, 280); shake(4);
          floatText(pt[0], pt[1] - 50, CFG.labels.medium.replace('{n}', name), 40, '#fff'); sfx('medium');
        } else { // large: anticipation charge, then follow-through explosion
          /* PASS-6: anticipation ring only, no name float */
          ring(pt[0], pt[1], '#fff', 120); squash(prompt, 0.9, 1.14, 'translateX(-50%)');
          setTimeout(function () {
            burst(pt[0], pt[1], 85, 13, 0.5); ring(pt[0], pt[1], CFG.accent2, 430);
            ring(pt[0], pt[1], '#fff', 300); shake(11);
            floatText(pt[0], pt[1] - 60, CFG.labels.large.replace('{n}', name), 50, CFG.accent2);
            if (CFG.special === 'stamp') stamp(CFG.stampWord);
            if (CFG.special === 'beam') { for (var i = 0; i < 46; i++) parts.push({ x: pt[0] + rnd(-26, 26), y: rnd(-40, pt[1]), vx: rnd(-1, 1), vy: rnd(9, 16), g: 0, life: 1, decay: 0.03, size: rnd(8, 18), rot: 0, vr: 0, col: CFG.palette[i % CFG.palette.length], glyph: null, shape: 'rect' }); }
            if (CFG.special === 'ripple') { ring(pt[0], pt[1], CFG.accent2, 560); setTimeout(function () { ring(pt[0], pt[1], '#fff', 640); }, 220); }
            sfx('large');
          }, 280);
        }
      } else if (ev.type === 'like') {
        bumpCombo(1);
        burst(pt[0], H * 0.92, Math.min(26, 6 + (ev.count || 1) / 3), 5, 0.6);
        floatText(pt[0], H * 0.86, CFG.labels.like.replace('{n}', name), 32, '#fda4af');
        if (Math.random() < 0.5) sfx('pop');
      } else if (ev.type === 'comment') {
        bumpCombo(1);
        burst(pt[0], pt[1], 9, 4.5, 0.5);
        floatText(pt[0], pt[1] - 30, CFG.labels.comment.replace('{n}', name), 30, '#fff');
        sfx('pop');
      } else if (ev.type === 'follow' || ev.type === 'share' || ev.type === 'join') {
        bumpCombo(1);
        burst(pt[0], pt[1], 22, 7, 0.5); ring(pt[0], pt[1], CFG.accent2, 210);
        floatText(pt[0], pt[1] - 44, CFG.labels[ev.type].replace('{n}', name), 36, '#fff');
        sfx('medium');
      }
    }
    ['gift', 'like', 'comment', 'follow', 'share', 'join'].forEach(function (t) { TikLive.on(t, react); });

    // ---------- state polling: mood, tension, celebration, rank flash ----------
    var prev = null, prevMood = CFG.mood0;
    var tensionFn = new Function('s', 'p', CFG.tension);
    var celebrateFn = new Function('s', 'p', CFG.celebrate);
    var moodFn = new Function('s', CFG.mood);
    setInterval(function () {
      var s = null;
      try { s = window.__tiklive && window.__tiklive.state(); } catch (e) {}
      if (!s || s.error) return;
      try {
        var m = moodFn(s);
        if (m && m !== prevMood) { prevMood = m; moodEl.textContent = m; squash(moodEl, 1.18, 0.82); }
        if (prev) {
          var c = celebrateFn(s, prev);
          if (c) celebrate(c[0], c[1], c[2]);
          var t = tensionFn(s, prev);
          if (t) { showTension(t[0], t[1], t[2]); if (t[2] === 'alarm') { sfx('alarm'); vig.classList.add('p2-on'); setTimeout(function () { vig.classList.remove('p2-on'); }, 1400); shake(8); } }
        }
      } catch (e) {}
      prev = s;
    }, 450);

    if (CFG.lb) {
      var lb = document.getElementById(CFG.lb);
      if (lb && window.MutationObserver) {
        var seen = {};
        new MutationObserver(function () {
          Array.prototype.forEach.call(lb.children, function (row, i) {
            var key = row.textContent.replace(/\s+/g, ' ').slice(0, 60);
            if (seen[i] && seen[i] !== key) {
              row.classList.remove('p2-rank-flash'); void row.offsetWidth;
              row.classList.add('p2-rank-flash');
            }
            seen[i] = key;
          });
        }).observe(lb, { childList: true, characterData: true, subtree: true });
      }
    }
  }
})();

