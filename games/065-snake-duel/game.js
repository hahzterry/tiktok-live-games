/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Snake Duel — two-country neon snake battle. Viewers comment A/B or a
   country name to join a side; snakes auto-steer and eat orbs; gifts feed
   points, growth, orb bursts and golden crowns. Best-of rounds, sudden
   death on a tie, bot feeders keep an empty room alive. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '065-snake-duel',
    // The duel pair (streamer-editable; suggested default — the source page
    // does not name countries). Keywords: the letter, the country name, or
    // the flag emoji all join that side.
    countries: [
      { id: 'A', name: 'Brazil', flag: '🇧🇷', color: '#22c55e', glow: '#4ade80' },
      { id: 'B', name: 'Argentina', flag: '🇦🇷', color: '#38bdf8', glow: '#7dd3fc' }
    ],
    lockSides: true,              // first comment assigns you for the duel
    // Timers. TEST-FRIENDLY so the harness sees a full best-of-3 duel:
    // real stream lobbyMs 30000, roundMs 90000, breakMs 8000,
    // suddenDeathMs 15000, duelEndMs 12000.
    lobbyMs: 3500,
    roundMs: 5500,
    breakMs: 2000,
    suddenDeathMs: 5000,
    duelEndMs: 8000,
    winsNeeded: 2,                // best of 3 (set 1 = single round, 3 = best of 5)
    orbPoints: 5,                 // score = orbs eaten x this + gift points
    goldenOrbPoints: 25,
    // Gift -> feed mapping (suggested; not stated on the page):
    giftPoints: { small: 10, medium: 30, large: 100 },
    giftGrow: { small: 1, medium: 2, large: 4 },   // segments grown
    mediumOrbBurst: 6,
    speedBoostMs: 5000,
    likesPerOrb: 10,              // each batch of 10 likes = 1 orb near your snake
    orbSpawnCapMs: 1000,          // max 1 like-orb per second per side
    baseSpeed: 210,               // px/s
    boostSpeed: 330,              // capped so snakes stay readable
    startLength: 7,               // segments
    ambientOrbs: 10,              // orbs kept on the arena
    botFeedMs: 2600,              // bot feeders act when the room is near-empty
    botMinSupporters: 2,
    leaderboardRows: 4,
    saveIntervalMs: 30000
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.roundMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.roundMs / 1000) * 1000;
    return effRoundMs;
  }
  var W = 1032, H = 1010;

  // ------------------------------------------------------------ state
  var state = freshState();
  function freshSnake(sideIdx) {
    var left = sideIdx === 0;
    return {
      side: SETTINGS.countries[sideIdx].id,
      x: left ? 200 : W - 200, y: H / 2,
      angle: left ? 0 : Math.PI,
      trail: [], length: SETTINGS.startLength,
      boostUntil: 0, crownUntil: 0, wanderSeed: Math.random() * 10
    };
  }
  function freshState() {
    return {
      phase: 'lobby',             // lobby -> round -> break -> ... -> duel-end
                                 // round -> sudden-death -> break/duel-end
      phaseEndsAt: Date.now() + SETTINGS.lobbyMs,
      round: 1, wins: { A: 0, B: 0 },
      scores: { A: 0, B: 0 }, banked: { A: 0, B: 0 },
      giftValue: { A: 0, B: 0 },  // tie-break: total gift value
      orbsEaten: { A: 0, B: 0 },
      snakes: [freshSnake(0), freshSnake(1)],
      orbs: [],
      supporters: {},             // name -> {viewer, side, points}
      roundWinner: null, duelWinner: null, lastFeed: null,
      botFeeds: 0,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0,
      likeRemainder: {},
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(4);
  var queueFx = TikLive.createQueue({ minGapMs: 300 });
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var $ = function (id) { return document.getElementById(id); };
  $('sd-feed').appendChild(feed.root);
  $('sd-leaderboard').appendChild(board.root);
  var ctx = $('sd-arena').getContext('2d');

  // ------------------------------------------------------------ helpers
  function country(side) {
    return side === 'A' ? SETTINGS.countries[0] : SETTINGS.countries[1];
  }
  function snakeOf(side) { return side === 'A' ? state.snakes[0] : state.snakes[1]; }
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function sideMembers(side) {
    return Object.keys(state.supporters).filter(function (n) {
      return state.supporters[n].side === side;
    });
  }
  function smallerSide() {
    return sideMembers('A').length <= sideMembers('B').length ? 'A' : 'B';
  }
  function ensureSupporter(ev, side) {
    var name = ev.viewer.name;
    var s = state.supporters[name];
    if (!s) {
      s = { viewer: viewerObj(ev), side: side || smallerSide(), points: 0 };
      state.supporters[name] = s;
      feed.push({ viewer: ev.viewer, text: '🐍 joined ' + country(s.side).flag + ' ' +
        country(s.side).name + ' (' + s.side + ')!' });
      TikLive.audio.pop();
      var js = snakeOf(s.side);
      spawnFx(js.x, js.y - 40, [country(s.side).glow, '#fff', '#facc15'], 16, 170);
    } else if (side && s.side !== side) {
      if (SETTINGS.lockSides) {
        feed.push({ viewer: ev.viewer, text: '🔒 sides are locked — you fight for ' +
          country(s.side).flag + ' ' + country(s.side).name + '!' });
      } else {
        s.side = side;
        feed.push({ viewer: ev.viewer, text: '🔀 switched to ' + country(side).flag + ' ' +
          country(side).name + '!' });
      }
    }
    renderSupporters(); renderLeaderboard(); renderScorebar();
    return s;
  }
  function addPoints(side, points, byName, suddenWin) {
    if (state.phase === 'round' || state.phase === 'sudden-death') {
      state.scores[side] += points;
    } else {
      state.banked[side] += points; // lobby/break gifts count next round
    }
    if (byName && state.supporters[byName]) {
      state.supporters[byName].points += points;
    }
    renderScorebar(); renderLeaderboard();
    if (state.phase === 'sudden-death' && points > 0 && suddenWin) endRound(side, 'sudden-death feed');
  }
  function spawnOrb(nearSide, golden) {
    var x, y;
    if (nearSide) {
      var s = snakeOf(nearSide);
      var ang = Math.random() * Math.PI * 2;
      var dist = 90 + Math.random() * 160;
      x = Math.max(40, Math.min(W - 40, s.x + Math.cos(ang) * dist));
      y = Math.max(205, Math.min(H - 45, s.y + Math.sin(ang) * dist));
    } else {
      x = 50 + Math.random() * (W - 100);
      y = 205 + Math.random() * (H - 255);
    }
    state.orbs.push({ x: x, y: y, golden: !!golden, side: nearSide || null,
      hue: Math.floor(Math.random() * 360), bornAt: Date.now() });
  }
  function topFeeder() {
    var names = Object.keys(state.supporters);
    if (!names.length) return null;
    names.sort(function (a, b) { return state.supporters[b].points - state.supporters[a].points; });
    return { name: names[0], points: state.supporters[names[0]].points,
      side: state.supporters[names[0]].side };
  }

  // ------------------------------------------------------------ round flow
  function startRound() {
    state.phase = 'round';
    state.phaseEndsAt = Date.now() + armRoundMs();
    state.scores = { A: state.banked.A, B: state.banked.B };
    state.banked = { A: 0, B: 0 };
    state.orbsEaten = { A: 0, B: 0 };
    state.roundWinner = null;
    state.snakes = [freshSnake(0), freshSnake(1)];
    state.orbs = [];
    for (var i = 0; i < SETTINGS.ambientOrbs; i++) spawnOrb(null, false);
    hideBanner();
    setNext('⚔️ Round ' + state.round + ' — ' + country('A').flag + ' ' + country('A').name +
      ' vs ' + country('B').flag + ' ' + country('B').name + '! Gifts feed your snake 🎁');
    feed.push({ viewer: null, text: '⚔️ Round ' + state.round + ' begins — first to ' +
      SETTINGS.winsNeeded + ' round wins takes the duel!' });
    TikLive.audio.beep(660, 160);
    renderAll(); save();
  }
  function endRound(winner, how) {
    if (state.phase !== 'round' && state.phase !== 'sudden-death') return;
    state.roundWinner = winner;
    state.wins[winner]++;
    var c = country(winner);
    var duelDone = state.wins[winner] >= SETTINGS.winsNeeded;
    if (duelDone) {
      state.phase = 'duel-end';
      state.duelWinner = winner;
      state.phaseEndsAt = Date.now() + SETTINGS.duelEndMs;
      var top = topFeeder();
      showBanner('👑🐍🏆', c.flag + ' ' + c.name.toUpperCase() + ' WINS THE DUEL!',
        'Final round ' + state.scores.A + ' — ' + state.scores.B + ' · duel wins ' +
        state.wins.A + ' — ' + state.wins.B + (top ? ' · 👑 top feeder ' + top.name +
        ' (' + top.points + ' pts)' : '') + '. A new lobby opens soon — comment A or B!');
      setNext('🏆 ' + c.flag + ' ' + c.name + ' are duel champions! New lobby soon…');
      burst(['🏆', '👑', '✨', c.flag], 12);
      TikLive.audio.fanfare();
    } else {
      state.phase = 'break';
      state.phaseEndsAt = Date.now() + SETTINGS.breakMs;
      showBanner('🐍✨', c.flag + ' ' + c.name.toUpperCase() + ' TAKES ROUND ' + state.round + '!',
        'Score ' + state.scores.A + ' — ' + state.scores.B + ' (' + how + ') · duel wins ' +
        state.wins.A + ' — ' + state.wins.B + '. Next round in a moment…');
      setNext('✨ ' + c.flag + ' ' + c.name + ' leads the duel ' + state.wins.A + ' — ' + state.wins.B);
      burst(['✨', c.flag, '🐍'], 8);
      TikLive.audio.fanfare();
    }
    var ws = snakeOf(winner);
    spawnFx(ws.x, ws.y - 60, [c.glow, '#facc15', '#f472b6', '#fff'], 70, 320);
    feed.push({ viewer: null, text: '🏁 ' + c.flag + ' ' + c.name + ' wins round ' +
      state.round + ' (' + how + ') — ' + state.scores.A + ' vs ' + state.scores.B });
    renderAll(); save();
  }
  function timerExpired() {
    if (state.scores.A === state.scores.B) {
      // Sudden death: a golden orb at centre court; first feed or bite wins.
      state.phase = 'sudden-death';
      state.phaseEndsAt = Date.now() + SETTINGS.suddenDeathMs;
      state.orbs.push({ x: W / 2, y: H / 2, golden: true, side: null, hue: 45, bornAt: Date.now() });
      showBanner('⚡🐍⚡', 'SUDDEN DEATH!', 'Scores tied ' + state.scores.A + ' — ' + state.scores.B +
        '. First snake to eat the golden orb — or first gift feed — wins the round!');
      setNext('⚡ SUDDEN DEATH — golden orb at centre court! Any gift wins it 🎁');
      feed.push({ viewer: null, text: '⚡ Tie! Sudden-death golden orb spawned!' });
      TikLive.audio.beep(880, 240);
      renderAll();
      return;
    }
    endRound(state.scores.A > state.scores.B ? 'A' : 'B', 'higher score at the timer');
  }
  function suddenDeathExpired() {
    // Still tied: the side with more total gift value wins (suggested).
    var winner = state.giftValue.A >= state.giftValue.B ? 'A' : 'B';
    endRound(winner, 'gift-value tie-break');
  }
  function newLobby() {
    var keepSupporters = state.supporters;
    var totals = { totalLikes: state.totalLikes, totalGifts: state.totalGifts,
      totalComments: state.totalComments, totalShares: state.totalShares,
      totalFollows: state.totalFollows, totalJoins: state.totalJoins };
    state = freshState();
    resetSessionDepth(); // depth: fresh venom/vote/eagle/rally/egg/shield each duel (crew XP persists)
    state.supporters = keepSupporters;
    Object.keys(totals).forEach(function (k) { state[k] = totals[k]; });
    for (var i = 0; i < SETTINGS.ambientOrbs; i++) spawnOrb(null, false);
    hideBanner();
    setNext('🐍 New duel lobby — comment A (' + country('A').flag + ' ' + country('A').name +
      ') or B (' + country('B').flag + ' ' + country('B').name + ')!');
    feed.push({ viewer: null, text: '🐍 New lobby — sides form again, comment A or B!' });
    renderAll(); save();
  }
  function showBanner(emoji, title, sub) {
    $('sd-banner-emoji').textContent = emoji;
    $('sd-banner-title').textContent = title;
    $('sd-banner-sub').textContent = sub;
    $('sd-banner').classList.remove('hidden');
  }
  function hideBanner() { $('sd-banner').classList.add('hidden'); }
  function setNext(t) { $('sd-next').textContent = t; }

  // ------------------------------------------------------------ simulation
  function stepSnake(s, dt, now) {
    // Steer toward the nearest orb (golden first), wander when none.
    var target = null, best = 1e18;
    state.orbs.forEach(function (o) {
      var d = (o.x - s.x) * (o.x - s.x) + (o.y - s.y) * (o.y - s.y);
      if (o.golden) d *= 0.25;
      if (d < best) { best = d; target = o; }
    });
    var desired;
    if (target) desired = Math.atan2(target.y - s.y, target.x - s.x);
    else desired = s.angle + Math.sin(now / 700 + s.wanderSeed) * 0.9;
    // Stay in the arena: steer home near the walls.
    if (s.x < 90 || s.x > W - 90 || s.y < 90 || s.y > H - 90) {
      desired = Math.atan2(H / 2 - s.y, W / 2 - s.x);
    }
    var diff = desired - s.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    var maxTurn = 2.6 * dt;
    s.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
    var speed = now < s.boostUntil ? SETTINGS.boostSpeed : SETTINGS.baseSpeed;
    if (state.phase === 'lobby' || state.phase === 'break' || state.phase === 'duel-end') {
      speed *= 0.45; // idle circling between rounds
    }
    s.x += Math.cos(s.angle) * speed * dt;
    s.y += Math.sin(s.angle) * speed * dt;
    s.x = Math.max(26, Math.min(W - 26, s.x));
    s.y = Math.max(196, Math.min(H - 34, s.y));
    s.trail.unshift({ x: s.x, y: s.y });
    var maxTrail = s.length * 16 + 40;
    while (s.trail.length > maxTrail) s.trail.pop();
    // Eat orbs on contact (round play only).
    if (state.phase === 'round' || state.phase === 'sudden-death') {
      for (var i = state.orbs.length - 1; i >= 0; i--) {
        var o = state.orbs[i];
        var dx = o.x - s.x, dy = o.y - s.y;
        if (dx * dx + dy * dy < 30 * 30) {
          spawnFx(o.x, o.y, o.golden ? ['#fbbf24','#fde68a','#fff'] : [country(s.side).glow,'#fde68a','#fff'], o.golden ? 34 : 16, o.golden ? 240 : 150);
          floatText(o.x, o.y - 26, '+' + (o.golden ? SETTINGS.goldenOrbPoints : SETTINGS.orbPoints), o.golden ? '#fde68a' : '#fff');
          state.orbs.splice(i, 1);
          state.orbsEaten[s.side]++;
          s.length += 1;
          var pts = o.golden ? SETTINGS.goldenOrbPoints : SETTINGS.orbPoints;
          TikLive.audio.beep(520 + Math.min(500, s.length * 18), 70);
          if (state.phase === 'sudden-death' && o.golden) {
            state.scores[s.side] += pts;
            endRound(s.side, 'sudden-death golden orb');
            return;
          }
          addPoints(s.side, pts, null);
          if (state.orbs.length < SETTINGS.ambientOrbs) spawnOrb(null, false);
        }
      }
    }
  }
  // ------------------------------------------------------------ presentation fx
  var fxParts = [], fxFloats = [];
  function spawnFx(x, y, colors, n, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random()) * (power || 160);
      fxParts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
        life: 0, ttl: 0.7 + Math.random() * 0.8, size: 4 + Math.random() * 8,
        color: colors[i % colors.length], rot: Math.random() * 6.28, shape: i % 3 });
    }
    if (fxParts.length > 420) fxParts.splice(0, fxParts.length - 420);
  }
  function floatText(x, y, text, color) { /* PASS-9 registry claim */
    if (__tlF9.recap()) return;
    var fy0 = y - fxFloats.length * 36, el = document.getElementById('sd-arena');
    var cl = __tlF9.claim(el, W, H, x, fy0, Math.max(120, text.length * 22), 46, 'native', text);
    if (cl && cl.merged) { var mf = fxFloats.filter(function (f) { return f.tlId === cl.id; })[0]; if (mf) mf.text = text + ' \u00d7' + cl.count; return; }
    fxFloats.push({ x: x + (cl ? cl.dx : 0), y: fy0 + (cl ? cl.dy : 0), text: text, color: color, born: Date.now(), tlId: cl && cl.id });
    if (fxFloats.length > 6) { var old = fxFloats.shift(); if (old) __tlF9.release(old.tlId); }
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
    var g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
    var b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  // Deterministic pseudo-random for scenery (stable between frames).
  function prand(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function drawFlag(x, y, w, side, wave) {
    var h = w * 0.68;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-3, -6, 6, h + 34);
    ctx.beginPath();
    ctx.moveTo(3, 0);
    for (var i = 0; i <= 8; i++) ctx.lineTo(3 + (w * i) / 8, Math.sin(wave + i * 0.9) * 4 * (i / 8));
    for (var j = 8; j >= 0; j--) ctx.lineTo(3 + (w * j) / 8, h + Math.sin(wave + j * 0.9) * 4 * (j / 8));
    ctx.closePath(); ctx.clip();
    if (side === 'A') {
      ctx.fillStyle = '#16a34a'; ctx.fillRect(0, -8, w + 6, h + 16);
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.moveTo(w / 2, 4); ctx.lineTo(w - 6, h / 2);
      ctx.lineTo(w / 2, h - 4); ctx.lineTo(8, h / 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.24, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(w / 2, h / 2 + h * 0.34, h * 0.3, 3.6, 5.6); ctx.stroke();
    } else {
      ctx.fillStyle = '#7dd3fc'; ctx.fillRect(0, -8, w + 6, h + 16);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, h / 3, w + 6, h / 3);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.17, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
      for (var k = 0; k < 8; k++) {
        var a = (k / 8) * 6.283;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * h * 0.21, h / 2 + Math.sin(a) * h * 0.21);
        ctx.lineTo(w / 2 + Math.cos(a) * h * 0.3, h / 2 + Math.sin(a) * h * 0.3);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawCrowd(now) {
    // Stadium stands: tiered rows of cheering supporters, split by side.
    var grad = ctx.createLinearGradient(0, 0, 0, 150);
    grad.addColorStop(0, '#1e1b4b'); grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, 148);
    var skins = ['#f2c79b', '#d99a63', '#a96b3f', '#7c4a26', '#f7d7b5'];
    for (var row = 0; row < 4; row++) {
      var y = 34 + row * 30, r = 10 + row * 1.6;
      for (var i = 0; i < 34; i++) {
        var x = 18 + i * 30 + (row % 2) * 14;
        var left = x < W / 2;
        var bounce = Math.abs(Math.sin(now / 260 + i * 0.7 + row)) * (3 + row);
        ctx.fillStyle = left ? (i % 3 ? '#16a34a' : '#facc15') : (i % 3 ? '#38bdf8' : '#f8fafc');
        rr(x - r, y - bounce + r * 0.55, r * 2, r * 1.25, r * 0.6); ctx.fill();
        ctx.fillStyle = skins[(i + row * 2) % skins.length];
        ctx.beginPath(); ctx.arc(x, y - bounce, r * 0.78, 0, 6.29); ctx.fill();
        ctx.fillStyle = ['#1f2937', '#4a2c14', '#111827', '#6b4423'][(i + row) % 4];
        ctx.beginPath(); ctx.arc(x, y - bounce - r * 0.22, r * 0.8, Math.PI, 6.29); ctx.fill();
        if ((i + row) % 5 === 0) { // raised arms
          ctx.strokeStyle = skins[(i + row * 2) % skins.length]; ctx.lineWidth = 5; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x - r * 0.8, y - bounce + r * 0.7); ctx.lineTo(x - r * 1.5, y - bounce - r * 0.9);
          ctx.moveTo(x + r * 0.8, y - bounce + r * 0.7); ctx.lineTo(x + r * 1.5, y - bounce - r * 0.9);
          ctx.stroke();
        }
      }
    }
    // Ad boards with the two country names.
    [['A', 14], ['B', W / 2 + 8]].forEach(function (pair) {
      var c = country(pair[0]);
      ctx.fillStyle = pair[0] === 'A' ? '#14532d' : '#0c4a6e';
      rr(pair[1], 116, W / 2 - 22, 30, 8); ctx.fill();
      ctx.strokeStyle = c.glow; ctx.lineWidth = 2; rr(pair[1], 116, W / 2 - 22, 30, 8); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 21px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(c.flag + '  ' + c.name.toUpperCase() + '  (' + pair[0] + ')', pair[1] + (W / 2 - 22) / 2, 139);
    });
    drawFlag(112, 6, 70, 'A', now / 300);
    drawFlag(W - 186, 6, 70, 'B', now / 300 + 2);
    // Floodlight towers + beams.
    [70, W - 70].forEach(function (x) {
      var beam = ctx.createRadialGradient(x, 6, 4, x, 6, 520);
      beam.addColorStop(0, 'rgba(254,249,195,.30)'); beam.addColorStop(1, 'rgba(254,249,195,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(x, 0);
      ctx.lineTo(x + (x < W / 2 ? 430 : -430), H * 0.72); ctx.lineTo(x + (x < W / 2 ? 60 : -60), H * 0.72);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fef9c3';
      for (var lx = -1; lx <= 1; lx++) for (var ly = 0; ly < 2; ly++) {
        ctx.beginPath(); ctx.arc(x + lx * 17, 12 + ly * 16, 7, 0, 6.29); ctx.fill();
      }
    });
  }

  function drawPitch(now) {
    var top = 148;
    // Two home halves with mow stripes.
    for (var i = 0; i < 12; i++) {
      var x = (W / 12) * i, left = i < 6;
      ctx.fillStyle = left ? (i % 2 ? '#15803d' : '#16a34a') : (i % 2 ? '#0e7490' : '#0891b2'); /* PASS-15 brighter halves */
      ctx.fillRect(x, top, W / 12 + 1, H - top);
    }
    var glow = ctx.createRadialGradient(W / 2, H * 0.58, 60, W / 2, H * 0.58, 620);
    glow.addColorStop(0, 'rgba(255,255,220,.20)'); glow.addColorStop(1, 'rgba(0,0,0,.34)');
    ctx.fillStyle = glow; ctx.fillRect(0, top, W, H - top);
    // Pitch markings.
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4;
    rr(26, top + 22, W - 52, H - top - 48, 26); ctx.stroke();
    ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.moveTo(W / 2, top + 22); ctx.lineTo(W / 2, H - 26); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(W / 2, (top + H) / 2, 118, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(W / 2, (top + H) / 2, 7, 0, 6.29); ctx.fill();
    [26, W - 26 - 150].forEach(function (x) {
      ctx.strokeRect(x, (top + H) / 2 - 150, 150, 300);
      ctx.strokeRect(x === 26 ? x : x + 82, (top + H) / 2 - 78, 68, 156);
    });
    // Corner flags + grass tufts + sparkles.
    [[34, top + 30], [W - 34, top + 30], [34, H - 34], [W - 34, H - 34]].forEach(function (p, idx) {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 42); ctx.stroke();
      ctx.fillStyle = idx % 2 ? '#38bdf8' : '#facc15';
      ctx.beginPath(); ctx.moveTo(p[0], p[1] - 42);
      ctx.lineTo(p[0] + (p[0] < W / 2 ? 30 : -30), p[1] - 33); ctx.lineTo(p[0], p[1] - 24);
      ctx.closePath(); ctx.fill();
    });
    ctx.strokeStyle = 'rgba(187,247,208,.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (var g = 0; g < 90; g++) {
      var gx = 36 + prand(g) * (W - 72), gy = top + 40 + prand(g + 200) * (H - top - 80);
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 9);
      ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 7, gy - 10);
      ctx.stroke();
    }
    /* PASS-15: centre crest, side boards, foreground stand silhouettes —
       lower pitch was empty stripes */
    ctx.save(); ctx.globalAlpha = .5;
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(W / 2, (top + H) / 2, 86, 0, 6.29); ctx.stroke();
    ctx.font = '92px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🐍', W / 2, (top + H) / 2 + 4);
    ctx.restore();
    [['#14532d', '💚 BRAZIL', 40], ['#0c4a6e', 'ARGENTINA 💙', W - 40]].forEach(function (bd) {
      ctx.save(); ctx.translate(bd[2], H * .62); ctx.rotate(bd[2] < W / 2 ? -Math.PI / 2 : Math.PI / 2);
      ctx.fillStyle = bd[0]; rr(-190, -26, 380, 52, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 3; rr(-190, -26, 380, 52, 14); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(bd[1], 0, 2); ctx.restore();
    });
    for (var fs2 = 0; fs2 < 30; fs2++) {
      var fx3 = 24 + fs2 * 34, fy3 = H - 26 - Math.abs(Math.sin(now / 300 + fs2 * .8)) * 7;
      ctx.fillStyle = fs2 % 2 ? 'rgba(22,101,52,.92)' : 'rgba(12,74,110,.92)';
      rr(fx3 - 13, fy3 - 8, 26, 34, 9); ctx.fill();
      ctx.fillStyle = ['#f2c79b', '#d99a63', '#a96b3f'][fs2 % 3];
      ctx.beginPath(); ctx.arc(fx3, fy3 - 16, 10, 0, 6.29); ctx.fill();
      if (fs2 % 4 === 0) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(fx3 - 11, fy3); ctx.lineTo(fx3 - 19, fy3 - 22);
        ctx.moveTo(fx3 + 11, fy3); ctx.lineTo(fx3 + 19, fy3 - 22); ctx.stroke(); }
    }
    // Ambient drifting confetti in team colours.
    for (var cf = 0; cf < 34; cf++) {
      var cx = (prand(cf + 500) * W + Math.sin(now / 900 + cf) * 18 + W) % W;
      var cy = top + ((prand(cf + 700) * (H - top) + now / 26 * (0.5 + prand(cf))) % (H - top));
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(now / 500 + cf);
      ctx.fillStyle = ['#4ade80', '#facc15', '#7dd3fc', '#f8fafc'][cf % 4];
      ctx.globalAlpha = 0.55; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawOrb(o, now) {
    var pulse = 1 + Math.sin(now / 210 + o.x * 0.05) * 0.14;
    var r = (o.golden ? 30 : 21) * pulse; /* PASS-15 */
    var bobY = Math.sin(now / 340 + o.x) * 4;
    ctx.save(); ctx.translate(o.x, o.y + bobY);
    ctx.fillStyle = 'rgba(0,0,0,.30)';
    ctx.beginPath(); ctx.ellipse(0, r + 8 - bobY, r * 0.9, r * 0.32, 0, 0, 6.29); ctx.fill();
    if (o.golden) {
      ctx.strokeStyle = 'rgba(251,191,36,.75)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, r + 10 + Math.sin(now / 180) * 4, 0, 6.29); ctx.stroke();
      ctx.strokeStyle = 'rgba(253,224,71,.55)';
      for (var k = 0; k < 8; k++) {
        var a = (k / 8) * 6.283 + now / 700;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r + 16), Math.sin(a) * (r + 16));
        ctx.lineTo(Math.cos(a) * (r + 30), Math.sin(a) * (r + 30));
        ctx.stroke();
      }
    }
    ctx.shadowBlur = o.golden ? 36 : 20;
    ctx.shadowColor = o.golden ? '#fbbf24' : 'hsl(' + o.hue + ',90%,65%)';
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
    if (o.golden) { g.addColorStop(0, '#fffbeb'); g.addColorStop(0.55, '#fde68a'); g.addColorStop(1, '#d97706'); }
    else {
      g.addColorStop(0, 'hsl(' + o.hue + ',95%,86%)');
      g.addColorStop(0.55, 'hsl(' + o.hue + ',90%,62%)');
      g.addColorStop(1, 'hsl(' + o.hue + ',85%,42%)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
    // Little leaf + face: food orbs are living snacks.
    ctx.fillStyle = '#22c55e';
    ctx.save(); ctx.rotate(-0.5);
    ctx.beginPath(); ctx.ellipse(4, -r - 3, 10, 5, 0.6, 0, 6.29); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#14532d';
    ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.08, 2.6, 0, 6.29); ctx.arc(r * 0.32, -r * 0.08, 2.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.34, 0.25, Math.PI - 0.25); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(-r * 0.42, -r * 0.48, r * 0.26, r * 0.15, -0.6, 0, 6.29); ctx.fill();
    ctx.restore();
    if (o.golden) {
      ctx.font = '30px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('👑', o.x, o.y - r - 16 + bobY);
    }
  }

  function drawCrown(x, y, s, tilt) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt || 0); ctx.scale(s, s);
    ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-30, 16); ctx.lineTo(-34, -16); ctx.lineTo(-14, 0); ctx.lineTo(0, -26);
    ctx.lineTo(14, 0); ctx.lineTo(34, -16); ctx.lineTo(30, 16); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(-30, 10, 60, 9);
    [['#ef4444', -18], ['#38bdf8', 0], ['#22c55e', 18]].forEach(function (gem) {
      ctx.fillStyle = gem[0];
      ctx.beginPath(); ctx.arc(gem[1], 2, 5.5, 0, 6.29); ctx.fill();
    });
    [-34, 0, 34].forEach(function (px, i) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(px, i === 1 ? -30 : -20, 6, 0, 6.29); ctx.fill();
    });
    ctx.restore();
  }

  function drawSnake(s, now) {
    var c = country(s.side);
    var accent = s.side === 'A' ? '#facc15' : '#f8fafc';
    var winner = (state.phase === 'break' || state.phase === 'duel-end') && state.roundWinner === s.side;
    var loser = (state.phase === 'break' || state.phase === 'duel-end') && state.roundWinner && state.roundWinner !== s.side;
    var boosting = now < s.boostUntil;
    // Body points: trail (or victory coil), with a gentle slither wave.
    // The winner coils at a centre-pitch showcase spot (draw-only) so the
    // celebration is always visible below the banner card.
    var baseX = winner ? W / 2 : loser ? (s.side === 'A' ? 190 : W - 190) : s.x;
    var baseY = winner ? 660 : loser ? 800 : s.y;
    var pts = [];
    for (var i = 0; i < s.length; i++) {
      var p;
      if (winner) {
        var ang = i * 0.52 + now / 420;
        var rad = 40 + i * 5.2;
        p = { x: baseX + Math.cos(ang) * rad, y: baseY + 30 + Math.sin(ang) * rad * 0.58 };
      } else {
        var t = s.trail[Math.min(s.trail.length - 1, i * 5)] || { x: s.x, y: s.y };
        if (loser) t = { x: baseX + (t.x - s.x) * 0.55, y: baseY + (t.y - s.y) * 0.55 };
        var wave = Math.sin(now / 160 - i * 0.85) * Math.min(9, i * 1.1);
        p = { x: t.x + Math.cos(s.angle + Math.PI / 2) * wave * 0.35,
              y: t.y + Math.sin(s.angle + Math.PI / 2) * wave * 0.35 };
      }
      pts.push(p);
    }
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    pts.forEach(function (p, i) {
      if (i % 2) return;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 24, Math.max(10, 27 - i * 0.8), 9, 0, 0, 6.29); ctx.fill();
    });
    if (boosting) { // speed streaks behind the head
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (var sl = -2; sl <= 2; sl++) {
        var bx = s.x - Math.cos(s.angle) * 52 + Math.cos(s.angle + 1.57) * sl * 17;
        var by = s.y - Math.sin(s.angle) * 52 + Math.sin(s.angle + 1.57) * sl * 17;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.lineTo(bx - Math.cos(s.angle) * (44 + Math.abs(sl) * -8), by - Math.sin(s.angle) * 44);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'round';
    for (var ti = pts.length - 2; ti >= 0; ti--) {
      ctx.strokeStyle = shade(c.color, 0.92);
      ctx.lineWidth = Math.max(24, 62 - ti * 1.7); /* PASS-15 */
      ctx.beginPath(); ctx.moveTo(pts[ti + 1].x, pts[ti + 1].y);
      ctx.lineTo(pts[ti].x, pts[ti].y); ctx.stroke();
    }
    // Tapered segmented body, tail first.
    for (var bi = pts.length - 1; bi >= 0; bi--) {
      var bp = pts[bi];
      var r = Math.max(13, 36 - bi * 1.0); /* PASS-15 */
      var grad = ctx.createRadialGradient(bp.x - r * 0.35, bp.y - r * 0.4, r * 0.2, bp.x, bp.y, r);
      grad.addColorStop(0, shade(c.glow, 1.12));
      grad.addColorStop(0.6, bi % 2 ? shade(c.color, 1.05) : c.color);
      grad.addColorStop(1, shade(c.color, 0.62));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(bp.x, bp.y, r, 0, 6.29); ctx.fill();
      // Belly plate.
      ctx.fillStyle = 'rgba(255,251,235,.55)';
      ctx.beginPath(); ctx.ellipse(bp.x, bp.y + r * 0.42, r * 0.58, r * 0.34, 0, 0, 6.29); ctx.fill();
      // Jersey band every few segments + scale spots.
      if (bi % 4 === 2) {
        ctx.strokeStyle = accent; ctx.lineWidth = Math.max(4, r * 0.3);
        ctx.beginPath(); ctx.arc(bp.x, bp.y, r * 0.82, 0.4, 2.5); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.arc(bp.x - r * 0.34, bp.y - r * 0.42, r * 0.2, 0, 6.29); ctx.fill();
      if (bi === pts.length - 1) { // rattle tail tip
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, r * 0.55, 0, 6.29); ctx.fill();
        ctx.fillStyle = shade(c.color, 0.7);
        ctx.beginPath(); ctx.arc(bp.x, bp.y, r * 0.3, 0, 6.29); ctx.fill();
      }
    }
    // ---- Head: big character face, turned toward travel direction.
    var hx = baseX, hy = baseY + (winner ? -52 + Math.sin(now / 240) * 6 : 0);
    var look = winner ? -Math.PI / 2 : s.angle;
    var ex = Math.cos(look), ey = Math.sin(look);
    var px = -ey, py = ex;
    ctx.save();
    ctx.shadowBlur = 30; ctx.shadowColor = c.glow;
    var hg = ctx.createRadialGradient(hx - 14, hy - 16, 8, hx, hy, 42);
    hg.addColorStop(0, shade(c.glow, 1.18)); hg.addColorStop(0.65, c.glow); hg.addColorStop(1, shade(c.color, 0.8));
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(hx, hy, 47, 42, look, 0, 6.29); ctx.fill(); /* PASS-15 */
    ctx.restore();
    // Snout / muzzle.
    var mx = hx + ex * 30, my = hy + ey * 30;
    ctx.fillStyle = shade(c.glow, 1.1);
    ctx.beginPath(); ctx.ellipse(mx, my, 21, 16, look, 0, 6.29); ctx.fill();
    ctx.fillStyle = shade(c.color, 0.55);
    [-1, 1].forEach(function (sgn) {
      ctx.beginPath();
      ctx.arc(mx + ex * 12 + px * 7 * sgn, my + ey * 12 + py * 7 * sgn, 3, 0, 6.29); ctx.fill();
    });
    // Flicking forked tongue.
    var flick = (now % 1400) < 420 ? Math.sin((now % 1400) / 420 * Math.PI) : 0;
    if (flick > 0.05 && !loser) {
      var tx = mx + ex * (16 + flick * 26), ty = my + ey * (16 + flick * 26);
      ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx + ex * 14, my + ey * 14); ctx.lineTo(tx, ty);
      ctx.moveTo(tx, ty); ctx.lineTo(tx + ex * 12 + px * 8, ty + ey * 12 + py * 8);
      ctx.moveTo(tx, ty); ctx.lineTo(tx + ex * 12 - px * 8, ty + ey * 12 - py * 8);
      ctx.stroke();
    }
    // Mouth: grin / determined / sad.
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    if (loser) ctx.arc(mx + ex * 4, my + ey * 4 + 12, 11, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(mx - ex * 2, my - ey * 2, 13, Math.atan2(ey, ex) - 0.9, Math.atan2(ey, ex) + 0.9);
    ctx.stroke();
    if (!loser) { // one cheeky fang
      ctx.fillStyle = '#fff';
      var fx2 = mx + px * 10, fy2 = my + py * 10;
      ctx.beginPath(); ctx.moveTo(fx2 - 4, fy2); ctx.lineTo(fx2 + 4, fy2);
      ctx.lineTo(fx2, fy2 + 11); ctx.closePath(); ctx.fill();
    }
    // Rosy cheeks.
    ctx.fillStyle = 'rgba(244,114,182,.55)';
    [-1, 1].forEach(function (sgn) {
      ctx.beginPath();
      ctx.ellipse(hx + ex * 12 + px * 27 * sgn, hy + ey * 12 + py * 27 * sgn, 9, 6, look, 0, 6.29);
      ctx.fill();
    });
    // Eyes: blink, winner happy-arcs, loser dizzy spirals, sudden-death glare.
    var blink = (now + (s.side === 'A' ? 0 : 700)) % 3200 < 130;
    [-1, 1].forEach(function (sgn) {
      var eyeX = hx + ex * 14 + px * 17 * sgn, eyeY = hy + ey * 14 + py * 17 * sgn - 6;
      if (winner) {
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(eyeX, eyeY + 4, 9, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        return;
      }
      if (loser) {
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3.4;
        ctx.beginPath();
        for (var sp = 0; sp < 22; sp++) {
          var sa = sp * 0.55, sr = sp * 0.42;
          var sx2 = eyeX + Math.cos(sa) * sr, sy2 = eyeY + Math.sin(sa) * sr;
          if (sp === 0) ctx.moveTo(sx2, sy2); else ctx.lineTo(sx2, sy2);
        }
        ctx.stroke();
        return;
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(eyeX, eyeY, 11, blink ? 2.5 : 12.5, 0, 0, 6.29); ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(eyeX + ex * 4.5, eyeY + ey * 4.5, 6, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(eyeX + ex * 4.5 - 2, eyeY + ey * 4.5 - 2.4, 2.2, 0, 6.29); ctx.fill();
      }
      // Brow: determined in sudden death / boosting.
      if (state.phase === 'sudden-death' || boosting) {
        ctx.strokeStyle = shade(c.color, 0.5); ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(eyeX - px * 10 * sgn - ex * 2, eyeY - 15);
        ctx.lineTo(eyeX + px * 8 * sgn + ex * 3, eyeY - 9);
        ctx.stroke();
      }
    });
    // Team headband with knot.
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(look + Math.PI / 2);
    ctx.fillStyle = accent;
    rr(-38, -34, 76, 15, 7); ctx.fill();
    ctx.fillStyle = c.color; ctx.fillRect(-38, -27, 76, 4);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(36, -26, 8, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.moveTo(38, -20); ctx.lineTo(48, -8); ctx.lineTo(39, -7); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Name flag pill above head.
    ctx.font = '900 24px system-ui'; ctx.textAlign = 'center';
    var label = c.flag + ' ' + c.name;
    var topSup = Object.keys(state.supporters).filter(function (n) { return state.supporters[n].side === s.side; })
      .sort(function (a, b) { return state.supporters[b].points - state.supporters[a].points; })[0];
    var lw = ctx.measureText(label).width + (topSup ? 82 : 30); // pass13 disc slot
    ctx.fillStyle = 'rgba(2,6,23,.72)';
    rr(hx - lw / 2, hy - 98, lw, 36, 18); ctx.fill();
    ctx.strokeStyle = c.glow; ctx.lineWidth = 2.5; rr(hx - lw / 2, hy - 98, lw, 36, 18); ctx.stroke();
    if (topSup) TikLive.drawAvatar(ctx, state.supporters[topSup].viewer, hx - lw / 2 + 24, hy - 80, 22);
    ctx.fillStyle = '#fff'; ctx.fillText(label, hx + (topSup ? 26 : 0), hy - 72);
    if (now < s.crownUntil || winner) drawCrown(hx + 48, hy - 38, 0.82, 0.22 + Math.sin(now / 300) * 0.08);
    if (boosting) {
      ctx.font = '34px system-ui';
      ctx.fillText('💨', hx - ex * 62, hy - ey * 62 + 12);
    }
  }

  function draw() {
    var now = Date.now();
    ctx.clearRect(0, 0, W, H);
    drawPitch(now);
    drawCrowd(now);
    state.orbs.forEach(function (o) { drawOrb(o, now); });
    // Loser first so the winner's coil sits on top.
    var order = state.snakes.slice().sort(function (a, b) {
      return (state.roundWinner === a.side ? 1 : 0) - (state.roundWinner === b.side ? 1 : 0);
    });
    order.forEach(function (s) { drawSnake(s, now); });
    // Particles + floating score text (presentation only).
    fxParts = fxParts.filter(function (p) { return p.life < p.ttl; });
    fxParts.forEach(function (p) {
      p.life += 1 / 30; p.x += p.vx / 30; p.y += p.vy / 30; p.vy += 300 / 30; p.rot += 0.12;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
      ctx.fillStyle = p.color;
      if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 6.29); ctx.fill(); }
      else {
        ctx.beginPath();
        for (var k = 0; k < 5; k++) {
          var a = (k / 5) * 6.283 - 1.57, a2 = a + 0.628;
          ctx.lineTo(Math.cos(a) * p.size * 0.62, Math.sin(a) * p.size * 0.62);
          ctx.lineTo(Math.cos(a2) * p.size * 0.28, Math.sin(a2) * p.size * 0.28);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    fxFloats = fxFloats.filter(function (f) { var k = now - f.born < 1300; if (!k) __tlF9.release(f.tlId); return k; });
    fxFloats.forEach(function (f) {
      var t = (now - f.born) / 1300;
      __tlF9.update(f.tlId, document.getElementById('sd-arena'), W, H, f.x, f.y - t * 74, Math.max(120, f.text.length * 22), 46);
      ctx.globalAlpha = (1 - t * t) * __tlF9.fade();
      ctx.font = '900 34px system-ui'; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(2,6,23,.8)';
      ctx.strokeText(f.text, f.x, f.y - t * 74);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - t * 74);
    });
    ctx.globalAlpha = 1;
    if (state.phase === 'sudden-death') {
      ctx.strokeStyle = 'rgba(251,191,36,' + (0.5 + Math.sin(now / 140) * 0.35) + ')';
      ctx.lineWidth = 8; rr(6, 6, W - 12, H - 12, 24); ctx.stroke();
    }
  }

  // ------------------------------------------------------------ rendering
  function phaseLabel() {
    if (state.phase === 'lobby') return 'Lobby';
    if (state.phase === 'sudden-death') return '⚡ Sudden Death';
    if (state.phase === 'duel-end') return '🏆 Duel Over';
    if (state.phase === 'break') return 'Round ' + state.round + ' done';
    return 'Round ' + state.round + ' / ' + (SETTINGS.winsNeeded * 2 - 1);
  }
  function renderHud() {
    $('sd-round').textContent = phaseLabel();
    var left = Math.max(0, Math.ceil((state.phaseEndsAt - Date.now()) / 1000));
    $('sd-timer').textContent = left + 's';
    $('sd-wins').textContent = state.wins.A + ' — ' + state.wins.B;
  }
  function renderScorebar() {
    $('sd-scorebar').innerHTML = ['A', 'B'].map(function (side) {
      var c = country(side);
      var s = snakeOf(side);
      var top = sideMembers(side).sort(function (a, b) {
        return state.supporters[b].points - state.supporters[a].points;
      })[0];
      return '<div class="sd-score" style="border-color:' + c.color + '">' +
        '<div class="sd-score-name">' + c.flag + ' ' + TikLive.escapeHtml(c.name) +
        ' <span style="color:' + c.glow + '">(' + side + ')</span></div>' +
        '<div class="sd-score-pts" style="color:' + c.glow + '">' +
        TikLive.fmtNum(state.scores[side]) + ' pts</div>' +
        '<div class="sd-score-meta">🐍 length ' + s.length + ' · 🫧 orbs ' +
        state.orbsEaten[side] + ' · 👥 ' + sideMembers(side).length +
        (top ? ' · 👑 ' + TikLive.escapeHtml(top) : '') + '</div></div>';
    }).join('');
  }
  function renderSupporters() {
    ['A', 'B'].forEach(function (side) {
      var c = country(side);
      $('sd-side-' + side.toLowerCase() + '-title').textContent =
        (side === 'A' ? '🅰️ ' : '🅱️ ') + c.flag + ' ' + c.name.toUpperCase();
      var names = sideMembers(side).sort(function (a, b) {
        return state.supporters[b].points - state.supporters[a].points;
      }).slice(0, 6);
      $('sd-supporters-' + side.toLowerCase()).innerHTML = names.length
        ? names.map(function (n) {
            var s = state.supporters[n];
            return '<div class="sd-sup-row" style="border-left:6px solid ' + c.color + '">' +
              TikLive.avatarHTML(s.viewer, 40) +
              '<span class="sd-sup-name">' + TikLive.escapeHtml(n) + '</span>' +
              '<span class="sd-sup-pts">' + s.points + '</span></div>';
          }).join('')
        : '<div class="sd-sup-empty">Comment ' + side + ' to join!</div>';
    });
  }
  function renderLeaderboard() {
    var rows = Object.keys(state.supporters).map(function (n) {
      var s = state.supporters[n];
      return { name: n + ' · ' + country(s.side).flag, photoUrl: s.viewer.photoUrl || '',
        value: s.points, color: TikLive.colorFor(n) };
    }).sort(function (a, b) { return b.value - a.value; });
    board.render(rows.slice(0, SETTINGS.leaderboardRows));
  }
  function burst(icons, count) {
    var fx = $('sd-fx');
    for (var i = 0; i < count; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'sd-burst';
          s.textContent = icons[i % icons.length];
          s.style.left = (8 + Math.random() * 84) + '%';
          s.style.top = (12 + Math.random() * 55) + '%';
          s.style.fontSize = (42 + Math.random() * 40) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1400);
        }, i * 120);
      })(i);
    }
  }
  function renderAll() { renderHud(); renderScorebar(); renderSupporters(); renderLeaderboard(); }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({
      wins: state.wins, round: state.round, scores: state.scores,
      supporters: Object.keys(state.supporters).map(function (n) {
        return { name: n, side: state.supporters[n].side, points: state.supporters[n].points };
      })
    });
  }
  function restore() {
    var saved = store.load();
    if (!saved || !Array.isArray(saved.supporters) || !saved.supporters.length) return;
    state.wins = saved.wins || { A: 0, B: 0 };
    state.round = saved.round || 1;
    saved.supporters.forEach(function (s) {
      state.supporters[s.name] = { viewer: TikLive.viewerFrom(s.name),
        side: s.side, points: s.points || 0 };
    });
    feed.push({ viewer: null, text: '🐍 Duel restored — wins ' + state.wins.A +
      ' — ' + state.wins.B + ', supporters are back!' });
  }


  /* ---- DEPTH PASS (bespoke snake duel): VENOM — STRIKE taps the fangs
     (+6 venom, 5s per-viewer) and normal chat/likes/gifts/shares/follows
     also charge it; at 60-99 STRIKE is a fang strike for the claimer's
     snake (+20 pts, +2 length, speed boost, 4-orb burst), at 100 unspent
     the VENOM OVERFLOWS (leading snake -10 pts, sheds 3 segments, its top
     supporter -10 pts). FANG vs COIL vote, first to 3, switchable, 45s
     (fang: gifts +5 venom and +5 supporter pts; coil: likes charge venom
     double). Stadium EAGLE hazard (periodic, also chat-spotted EAGLE once
     3+ snake crew stand) vs DIVE x3 distinct in 8s (+10 venom) or the
     eagle scatters the leading snake (-12 pts, -2 length, top supporter
     -10 pts). RALLY x3 comeback: once a side trails by 15+ pts, chat
     rallies it (+15 pts, +2 length, speed boost), once per duel. A GOLDEN
     EGG to claim (EGG: golden orb at your snake + crown, +20 supporter
     pts, shield vs the next overflow/eagle penalty) every 5 gifts. Snake
     Crew XP ranks persisted in localStorage. All depth words exact-match,
     no-op while a round/duel celebration banner is up (break/duel-end). ---- */
  var CREW_KEY = TikLive.roomKey('065-snake-duel-crew');
  var D = { venom: 0, strikeClaims: 0, overflows: 0, overflowUntil: 0,
    fangVotes: 0, coilVotes: 0, mode: null, modeUntil: 0, voters: {},
    eagles: 0, lastEagleAt: 0, hazardUntil: 0, dive: null, diveWins: 0, eagleWins: 0,
    nextEagleAt: Date.now() + 50000, eagleCallers: {},
    rally: null, rallyWins: 0, rallyUsed: false,
    goldenPending: 0, eggClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, strikeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Hatchling', 'Scale Polisher', 'Fang Trainer', 'Venom Keeper', 'Serpent Master'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the Snake Crew.' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null }; }
    return best;
  }
  function depthActive() { return state.phase !== 'break' && state.phase !== 'duel-end'; }
  function pool(side) { return state.scores[side] + state.banked[side]; }
  function leaderSide() { return pool('A') >= pool('B') ? 'A' : 'B'; }
  function topSupporterOf(side) {
    var names = sideMembers(side);
    if (!names.length) return null;
    names.sort(function (a, b) { return state.supporters[b].points - state.supporters[a].points; });
    return names[0];
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '🥚 The golden egg shields the arena from the ' + reason + ' — both snakes hold.' });
    renderDepth();
    return true;
  }
  // Penalty on the leading snake: pool points, shed segments, top supporter.
  function penalizeLeader(pts, shrink) {
    var side = leaderSide();
    var fromScores = Math.min(state.scores[side], pts);
    state.scores[side] -= fromScores;
    state.banked[side] = Math.max(0, state.banked[side] - (pts - fromScores));
    var sn = snakeOf(side);
    sn.length = Math.max(5, sn.length - shrink);
    var top = topSupporterOf(side);
    if (top) state.supporters[top].points = Math.max(0, state.supporters[top].points - 10);
    renderAll();
    return side;
  }
  function addVenom(n) {
    if (!depthActive() || n <= 0) return;
    if (D.venom + n >= 100) {
      D.venom = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🧪 The venom hit 100 unspent — it OVERFLOWS across the pitch!' });
      if (!consumeShield('venom overflow')) {
        var side = penalizeLeader(10, 3);
        feed.push({ viewer: null, text: '🐍 ' + country(side).flag + ' ' + country(side).name +
          ' slips in the venom — -10 pts, sheds 3 segments, top supporter -10.' });
      }
    } else D.venom += n;
    renderDepth();
  }
  function checkRally() {
    if (typeof D === 'undefined' || !D) return;
    if (!depthActive() || D.rally || D.rallyUsed) return;
    if (Math.abs(pool('A') - pool('B')) < 15) return;
    var target = pool('A') < pool('B') ? 'A' : 'B';
    D.rally = { by: {}, count: 0, target: target };
    feed.push({ viewer: null, text: '📣 ' + country(target).flag + ' ' + country(target).name +
      ' trails by ' + Math.abs(pool('A') - pool('B')) + ' — chat: RALLY x3 to rally that snake!' });
    renderDepth();
  }
  function startEagle(caller) {
    var now = Date.now();
    D.lastEagleAt = now; D.hazardUntil = now + 8000; D.eagles++;
    D.nextEagleAt = now + 60000;
    D.dive = { by: {}, count: 0 };
    if (caller) D.eagleCallers[caller] = (D.eagleCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🦅 A stadium EAGLE swoops over the pitch' +
      (caller ? ' (spotted by ' + caller + ')' : '') + ' — chat: DIVE x3 in 8s or the leading snake scatters!' });
    renderDepth();
  }
  function resetSessionDepth() {
    if (typeof D === 'undefined' || !D) return;
    D.venom = 0; D.overflowUntil = 0;
    D.fangVotes = 0; D.coilVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazardUntil = 0; D.dive = null; D.nextEagleAt = Date.now() + 50000;
    D.rally = null; D.rallyUsed = false;
    D.goldenPending = 0; D.giftsSeen = 0; D.shield = false;
    D.chargeAt = {}; D.strikeAt = {};
  }
  function resetDepthAll() {
    resetSessionDepth();
    D.strikeClaims = 0; D.overflows = 0;
    D.eagles = 0; D.lastEagleAt = 0; D.diveWins = 0; D.eagleWins = 0; D.eagleCallers = {};
    D.rallyWins = 0; D.eggClaims = 0; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { venom: document.getElementById('d-venom'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.venom, '🧪 VENOM OVERFLOW!', 'd-bad');
    else set(dEls.venom, D.venom >= 60 ? '🧪 STRIKE ' + D.venom + '!' : '🧪 venom ' + D.venom + '/60',
      D.venom >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🦷FANG ' + D.fangVotes + '·🌀COIL ' + D.coilVotes +
      (D.mode === 'fang' ? ' 🦷' : D.mode === 'coil' ? ' 🌀' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🦅 DIVE ' + (D.dive ? D.dive.count : 0) + '/3', 'd-bad');
    else if (D.rally) set(dEls.context, '📣 RALLY ' + country(D.rally.target).name.slice(0, 8) + ' ' + D.rally.count + '/3!', 'd-ready');
    else if (D.goldenPending > 0) set(dEls.context, '🥚 EGG ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🥚 golden shield up', 'd-ready');
    else set(dEls.context, '🥚 egg ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Snake Crew XP', '');
  }
  // Depth words are exact-match only ("strike please" stays normal chat).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (!depthActive()) { feed.push({ viewer: ev.viewer, text: '🏆 the snakes are celebrating — hold that word for the next round.' }); return; }
    if (word === 'STRIKE') {
      if (D.venom >= 60) {
        D.venom = 0; D.strikeClaims++; awardXP(ev.viewer, 10);
        var sup = ensureSupporter(ev, null);
        var sn = snakeOf(sup.side);
        sn.length += 2; sn.boostUntil = Date.now() + SETTINGS.speedBoostMs;
        for (var i = 0; i < 4; i++) spawnOrb(sup.side, false);
        feed.push({ viewer: null, text: '🧪 STRIKE — ' + name + '\'s ' + country(sup.side).flag + ' ' +
          country(sup.side).name + ' snake fang-strikes: +20 pts, +2 length, speed boost, orb burst!' });
        burst(['🧪', '🐍', '✨'], 7);
        TikLive.audio.beep(880, 300);
        addPoints(sup.side, 20, name);
        renderAll();
      } else if (Date.now() - (D.strikeAt[name] || 0) >= 5000) {
        D.strikeAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🦷 taps the fangs — venom ' + (D.venom + 6) + '/60 (STRIKE lands at 60-99).' });
        addVenom(6);
      }
    } else if (word === 'FANG' || word === 'COIL') {
      var side = word === 'FANG' ? 'fang' : 'coil';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'fang') D.fangVotes--; else if (prev === 'coil') D.coilVotes--;
        D.voters[name] = side;
        if (side === 'fang') D.fangVotes++; else D.coilVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'fang' ? '🦷 FANG' : '🌀 COIL') +
          ' — FANG ' + D.fangVotes + ' · COIL ' + D.coilVotes + ' (first to 3 sets the duel style).' });
        if (D.fangVotes >= 3 || D.coilVotes >= 3) {
          D.mode = D.fangVotes >= 3 ? 'fang' : 'coil';
          D.modeUntil = Date.now() + 45000;
          D.fangVotes = 0; D.coilVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'fang'
            ? '🦷 FANG style for 45s — every gift charges +5 bonus venom and +5 supporter pts.'
            : '🌀 COIL style for 45s — every like charges venom double, tight and patient.' });
        }
      }
    } else if (word === 'EAGLE') {
      if (Object.keys(D.crew).length < 3)
        feed.push({ viewer: ev.viewer, text: '🦅 the stadium eagle is asleep — gather 3 snake crew first.' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastEagleAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🦅 the eagle circles back to its perch.' });
      else startEagle(name);
    } else if (word === 'DIVE') {
      if (Date.now() < D.hazardUntil && D.dive && !D.dive.by[name]) {
        D.dive.by[name] = 1; D.dive.count++;
        awardXP(ev.viewer, 5);
        if (D.dive.count >= 3) {
          D.hazardUntil = 0; D.dive = null; D.diveWins++;
          feed.push({ viewer: null, text: '🛡️ DIVE — both snakes dive under the eagle, pitch safe, +10 venom.' });
          addVenom(10);
        } else feed.push({ viewer: ev.viewer, text: '🦅 DIVE ' + D.dive.count + '/3 — dive, snakes!' });
      }
    } else if (word === 'RALLY') {
      if (D.rally && !D.rally.by[name]) {
        D.rally.by[name] = 1; D.rally.count++;
        awardXP(ev.viewer, 10);
        if (D.rally.count >= 3) {
          var target = D.rally.target;
          D.rally = null; D.rallyUsed = true; D.rallyWins++;
          var rsn = snakeOf(target);
          rsn.length += 2; rsn.boostUntil = Date.now() + SETTINGS.speedBoostMs;
          feed.push({ viewer: null, text: '📣 RALLY — ' + country(target).flag + ' ' + country(target).name +
            ' is rallied back into the duel: +15 pts, +2 length, speed boost!' });
          burst(['📣', '✨', country(target).flag], 7);
          addPoints(target, 15, null);
          renderAll();
        } else feed.push({ viewer: ev.viewer, text: '📣 RALLY ' + D.rally.count + '/3 — rally ' +
          country(D.rally.target).name + ' forward.' });
      }
    } else if (word === 'EGG') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.eggClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var esup = ensureSupporter(ev, null);
        esup.points += 20;
        var esn = snakeOf(esup.side);
        esn.crownUntil = Date.now() + 8000;
        spawnOrb(esup.side, true);
        feed.push({ viewer: null, text: '🥚 ' + name + ' takes the GOLDEN EGG — a golden orb drops at the ' +
          country(esup.side).flag + ' ' + country(esup.side).name + ' snake, crown on, +20 supporter pts, ' +
          'and its shine shields the pitch from the next overflow or eagle.' });
        burst(['🥚', '✨', '👑'], 8);
        renderAll(); save();
      }
    }
    renderDepth();
  }
  renderDepth();

  // ------------------------------------------------------------ events
  function parseSide(text) {
    var raw = String(text || '');
    var upper = raw.toUpperCase();
    var words = upper.split(/[^A-Z]+/).filter(Boolean);
    for (var i = 0; i < 2; i++) {
      var c = SETTINGS.countries[i];
      if (words.indexOf(c.id) !== -1) return c.id;
      if (upper.indexOf(c.name.toUpperCase()) !== -1) return c.id;
      if (raw.indexOf(c.flag) !== -1) return c.id;
    }
    return null;
  }
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (['STRIKE', 'FANG', 'COIL', 'EAGLE', 'DIVE', 'RALLY', 'EGG'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); return;
    }
    if (depthActive() && Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addVenom(3); // depth: chat charges the venom
    }
    var side = parseSide(ev.text);
    if (side) { ensureSupporter(ev, side); save(); return; }
    if (state.cooldowns.check('chat:' + ev.viewer.name, 5000)) {
      feed.push({ viewer: ev.viewer, text: '💬 ' + String(ev.text || '').slice(0, 36) +
        ' — comment A or B to join a snake!' });
    }
  });
  TikLive.on('like', function (ev) {
    state.totalLikes += ev.count || 1;
    if (depthActive()) addVenom(Math.min(D.mode === 'coil' ? 20 : 10,
      Math.floor((ev.count || 1) / 20) * (D.mode === 'coil' ? 2 : 1))); // depth: likes charge venom (COIL doubles)
    var name = ev.viewer.name;
    var s = state.supporters[name];
    if (!s) return; // likes feed your snake once you have a side
    state.likeRemainder[name] = (state.likeRemainder[name] || 0) + (ev.count || 1);
    var orbs = Math.floor(state.likeRemainder[name] / SETTINGS.likesPerOrb);
    if (orbs > 0 && state.cooldowns.check('likeorb:' + s.side, SETTINGS.orbSpawnCapMs)) {
      state.likeRemainder[name] -= SETTINGS.likesPerOrb;
      spawnOrb(s.side, false);
      feed.push({ viewer: ev.viewer, text: '❤️ likes spawned a food orb for ' +
        country(s.side).flag + ' ' + country(s.side).name + '!' });
    }
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    var supporter = ensureSupporter(ev, null);
    queueFx.push({
      run: function () {
        var tier = TikLive.tier(ev.coins);
        if (depthActive()) { // depth: gifts charge venom, earn XP, raise golden eggs
          if (tier === 'large') { awardXP(ev.viewer, 20); addVenom(14 + (D.mode === 'fang' ? 5 : 0)); }
          else if (tier === 'medium') { awardXP(ev.viewer, 8); addVenom(10 + (D.mode === 'fang' ? 5 : 0)); }
          else { awardXP(ev.viewer, 5); addVenom(6 + (D.mode === 'fang' ? 5 : 0)); }
          if (D.mode === 'fang' && state.supporters[ev.viewer.name])
            state.supporters[ev.viewer.name].points += 5; // depth: FANG gift supporter bonus
          D.giftsSeen++;
          if (D.giftsSeen % 5 === 0 && D.goldenPending < 3) {
            D.goldenPending++;
            feed.push({ viewer: null, text: '🥚 Every 5th gift raises a GOLDEN EGG — first EGG takes it (golden orb + shield).' });
          }
          renderDepth();
        }
        var side = supporter.side;
        var c = country(side);
        var snake = snakeOf(side);
        state.giftValue[side] += ev.coins;
        snake.length += SETTINGS.giftGrow[tier];
        state.lastFeed = { name: ev.viewer.name, side: side, tier: tier, coins: ev.coins };
        var what = tier === 'small' ? 'feeds +' + SETTINGS.giftPoints.small + ' and grows 🐍' :
          tier === 'medium' ? 'FEED FRENZY +' + SETTINGS.giftPoints.medium + ', orb burst + speed 💨' :
          'GOLDEN ORB +' + SETTINGS.giftPoints.large + ' 👑';
        if (tier === 'medium') {
          for (var i = 0; i < SETTINGS.mediumOrbBurst; i++) spawnOrb(side, false);
          snake.boostUntil = Date.now() + SETTINGS.speedBoostMs;
        }
        if (tier === 'large') {
          spawnOrb(side, true);
          snake.crownUntil = Date.now() + 8000;
          burst(['👑', '✨', c.flag], 8);
        }
        spawnFx(snake.x, snake.y - 30, [c.glow, '#facc15', '#f472b6', '#fff'], tier === 'large' ? 46 : tier === 'medium' ? 30 : 18, 230);
        floatText(snake.x, snake.y - 96, '+' + SETTINGS.giftPoints[tier] + ' 🎁', '#fde68a');
        feed.push({ viewer: ev.viewer, text: '🎁 ' + what + ' for ' + c.flag + ' ' + c.name + '!' });
        setNext('🎁 ' + ev.viewer.name + ' ' + what + ' — ' + c.flag + ' ' + c.name + '!');
        TikLive.audio.chaChing();
        addPoints(side, SETTINGS.giftPoints[tier], ev.viewer.name, true);
        renderAll(); save();
      }
    });
  });
  function freeOrb(ev, how) {
    var s = ensureSupporter(ev, null);
    spawnOrb(s.side, false);
    feed.push({ viewer: ev.viewer, text: how + ' free food orb for ' +
      country(s.side).flag + ' ' + country(s.side).name + '!' });
    TikLive.audio.pop();
    renderAll();
  }
  TikLive.on('share', function (ev) {
    if (!state.cooldowns.check('share:' + ev.viewer.name, 10000)) return;
    state.totalShares++;
    if (depthActive()) { awardXP(ev.viewer, 3); addVenom(5); } // depth: shares charge the venom
    freeOrb(ev, '🔁 shared —');
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    if (depthActive()) { awardXP(ev.viewer, 5); addVenom(5); } // depth: follows charge the venom
    freeOrb(ev, '➕ followed —');
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    burst(['🐍'], 1); // join flash
    feed.push({ viewer: ev.viewer, text: '⚡ entered the arena — comment A or B!' });
  });

  // ------------------------------------------------------------ loop
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(0.05, (now - lastTick) / 1000);
    lastTick = now;
    if (!TikLive.isConnected()) { draw(); return; } // disconnect: freeze play
    if (now >= state.phaseEndsAt) {
      if (state.phase === 'lobby') startRound();
      else if (state.phase === 'round') timerExpired();
      else if (state.phase === 'sudden-death') suddenDeathExpired();
      else if (state.phase === 'break') { state.round++; startRound(); }
      else if (state.phase === 'duel-end') newLobby();
    }
    state.snakes.forEach(function (s) { stepSnake(s, dt, now); });
    draw();
    renderHud();
  }, 33);
  // Bot feeders keep both snakes fed in an empty room.
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    if (Object.keys(state.supporters).length >= SETTINGS.botMinSupporters) return;
    var side = state.botFeeds % 2 === 0 ? 'A' : 'B';
    state.botFeeds++;
    spawnOrb(side, false);
    if (state.phase === 'round') addPoints(side, 2, null);
    feed.push({ viewer: null, text: '🤖 Bot feeder drops an orb for ' +
      country(side).flag + ' ' + country(side).name + ' — comment ' + side + ' to take over!' });
  }, SETTINGS.botFeedMs);
  // depth: periodic eagle, hazard expiry, style-mode expiry, rally watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var now = Date.now();
    if (depthActive() && Object.keys(D.crew).length >= 3 &&
        now >= D.nextEagleAt && now >= D.hazardUntil && now - D.lastEagleAt >= 20000) startEagle(null);
    if (depthActive() && D.dive && now >= D.hazardUntil) {
      D.dive = null; D.eagleWins++;
      feed.push({ viewer: null, text: '🦅 The eagle scatters the leading snake — -12 pts, -2 length, top supporter -10.' });
      if (!consumeShield('eagle swoop')) penalizeLeader(12, 2);
      save();
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkRally();
    renderDepth();
  }, 250);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);

  // ------------------------------------------------------------ boot
  restore();
  for (var i = 0; i < SETTINGS.ambientOrbs; i++) spawnOrb(null, false);
  setNext('🐍 Lobby open — comment A (' + country('A').flag + ' ' + country('A').name +
    ') or B (' + country('B').flag + ' ' + country('B').name + ') to join a snake!');
  renderAll(); draw();
  feed.push({ viewer: null, text: '🐍 ' + country('A').flag + ' ' + country('A').name +
    ' vs ' + country('B').flag + ' ' + country('B').name + ' — comment A or B!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'A' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'B' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'Brazil!' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'Argentina 🇦🇷' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'A' }, delayMs: 500 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 50 }, delayMs: 500 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 10 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 199 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Ava', photoUrl: '' }, coins: 999 }, delayMs: 600 },
    { event: { type: 'share', viewer: { name: 'Liam', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'follow', viewer: { name: 'Zoe', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'go snakes!' }, delayMs: 600 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 50 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Kai', photoUrl: '' }, coins: 199 }, delayMs: 1200 },
    { event: { type: 'gift', viewer: { name: 'Ava', photoUrl: '' }, coins: 999 }, delayMs: 1500 },
    { event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 50 }, delayMs: 1500 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 199 }, delayMs: 1500 }
  ];


  // ===== PASS-2 JUICE LAYER (presentation only; mechanics untouched) =====
  (function pass2() {
    var CFG = {"scene": "sd-scene", "glyphs": ["🫧", "⭐", "✨", "🍎", "👑"], "idle": ["🐍", "👀", "😤", "💨"], "comboName": "🐍 FEED COMBO", "rankLabel": "👑 LEAD CHANGE!", "gift": {"small": "🍎 +10 & GROW", "medium": "🫧 ORB BURST +30", "large": "👑 GOLDEN ORB +100!"}, "endPhases": ["duel-end", "break"], "attractPhases": ["lobby"], "teach": ["💬 Comment A or B to join a snake!", "🎁 Gifts feed points + growth", "❤️ 10 likes = a food orb for your snake"], "baseFreq": 440, "decimals": 0};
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
    function heroInfo() { var a=state.scores.A,b=state.scores.B,lead=a>=b?'A':'B',c=country(lead),gap=Math.abs(a-b);
    if(state.phase==='duel-end')return{main:'🏆 '+c.flag+' '+c.name+' WINS THE DUEL',num:Math.max(a,b),unit:' pts',sub:'duel wins '+state.wins.A+' — '+state.wins.B+' · comment A or B for the rematch',key:'end'+lead};
    var sub=gap===0?'⚖️ DEAD TIED — next orb takes the lead!':'leads by '+gap+' pts · wins '+state.wins.A+' — '+state.wins.B;
    if(state.phase==='sudden-death')sub='⚡ SUDDEN DEATH — golden orb decides!';
    else if(gap>0&&gap<=10)sub='🔥 Only '+gap+' pts in it — one gift flips this!';
    return{main:c.flag+' '+c.name+' ('+lead+') '+a+'—'+b,num:Math.max(a,b),unit:' pts',sub:sub,key:lead,hot:gap<=10||state.phase==='sudden-death'}; }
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
      return {
        game: SETTINGS.gameId, phase: state.phase, round: state.round,
        wins: { A: state.wins.A, B: state.wins.B },
        scores: { A: state.scores.A, B: state.scores.B },
        banked: { A: state.banked.A, B: state.banked.B },
        orbsEaten: { A: state.orbsEaten.A, B: state.orbsEaten.B },
        lengths: { A: state.snakes[0].length, B: state.snakes[1].length },
        orbsOnArena: state.orbs.length,
        supporters: { A: sideMembers('A').length, B: sideMembers('B').length },
        roundWinner: state.roundWinner, duelWinner: state.duelWinner,
        topFeeder: topFeeder(), lastFeed: state.lastFeed,
        botFeeds: state.botFeeds,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        supporterPoints: (function () { var o = {}; for (var n in state.supporters)
          o[n] = state.supporters[n].points; return o; })(),
        venom: D.venom, strikeClaims: D.strikeClaims, overflows: D.overflows,
        fangVotes: D.fangVotes, coilVotes: D.coilVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        eagles: D.eagles, eagleActive: Date.now() < D.hazardUntil,
        dive: D.dive ? D.dive.count : null,
        diveWins: D.diveWins, eagleWins: D.eagleWins,
        eagleInMs: Math.max(0, D.nextEagleAt - Date.now()),
        topEagleCaller: (function () { var t = topOf(D.eagleCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rally: D.rally ? D.rally.count : null,
        rallyTarget: D.rally ? D.rally.target : null,
        rallyWins: D.rallyWins, rallyUsed: D.rallyUsed,
        goldenPending: D.goldenPending, eggClaims: D.eggClaims,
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
      store.clear();
      resetDepthAll();
      for (var j = 0; j < SETTINGS.ambientOrbs; j++) spawnOrb(null, false);
      hideBanner();
      renderAll(); renderDepth(); draw();
    }
  });
})();
