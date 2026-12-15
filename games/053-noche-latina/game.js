/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Noche Latina — a Latin dance club. Any comment puts you on the floor,
   style comments vote the next song (bachata / reggaetón / salsa /
   merengue), likes and shares raise the dance energy, and gifts bring
   the spotlight, the DJ shout-out, the singer and the crown. Each song
   ends by crowning its top contributor King/Queen of the floor. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '053-noche-latina',
    styles: [
      { id: 'bachata', name: 'Bachata', emoji: '🌹', songs: ['Rosa de la Noche', 'Corazón en Vela'] },
      { id: 'reggaeton', name: 'Reggaetón', emoji: '🔥', songs: ['Perreo en la Luna', 'Dale Fuego'] },
      { id: 'salsa', name: 'Salsa', emoji: '🎺', songs: ['Trompeta Brava', 'Azúcar y Sal'] },
      { id: 'merengue', name: 'Merengue', emoji: '🥁', songs: ['Tambora Alegre', 'Paso a Paso'] }
    ],
    songLengthMs: 12000,             // TEST-FRIENDLY; real stream: 150000 (2.5 min)
    crowningMs: 6000,                // crowning overlay before the next song
    startEnergy: 35,                 // dance energy % at doors-open
    energyFloor: 20,                 // energy never decays below this
    energyDecayPerSec: 0.12,
    likesPerEnergy: 25,              // every 25 likes = +1% energy
    shareEnergy: 5,                  // +5% energy per share
    commentEnergy: 0.4,              // small energy bump per comment
    commentPoints: 1,                // song-contribution points per comment
    commentCooldownMs: 2000,
    votePoints: 2,                   // contribution for a style vote
    energyLevels: [                  // club level-up milestones
      { name: 'Warm-up', min: 0 },
      { name: 'Caliente 🌶️', min: 45 },
      { name: 'Fiesta 🎉', min: 65 },
      { name: 'Fuego 🔥', min: 85 },
      { name: 'Leyenda 👑', min: 100 }
    ],
    // Gift → club moment (sourced: DJ, singer, king of the floor;
    // mapping is the suggested default).
    giftMoments: {
      small: { moment: 'Spotlight', points: 10, energy: 2 },
      medium: { moment: 'DJ shout-out + light show', points: 30, energy: 6 },
      large: { moment: 'Singer performance + crown', points: 80, energy: 12 }
    },
    largeGiftCrowns: true,           // large gift crowns the gifter instantly;
                                     // set false for singer-only
    kingRule: 'top-contributor',     // or 'biggest-gifter'
    dancerCap: 30,                   // on-screen dancers; rest in the roster
    spotlightMs: 6000,
    aiDancers: ['Camila 🤖', 'Diego 🤖', 'Lucía 🤖', 'Mateo 🤖', 'Valentina 🤖', 'Sofía 🤖'],
    leaderboardRows: 4
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.songLengthMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state;
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(4);
  var queueFx = TikLive.createQueue({ minGapMs: 300 });
  var cooldowns = TikLive.createCooldowns();
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var bannerTimer = null;

  var els = {};
  ['song', 'timer', 'timer-label', 'dancers', 'level', 'votes', 'energy-fill', 'energy-pct',
   'floor', 'banner', 'crowning', 'crowning-sub', 'fx', 'roster', 'dj',
   'singer', 'king'].forEach(function (id) {
    els[id] = document.getElementById('nl-' + id);
  });
  document.getElementById('nl-feed').appendChild(feed.root);
  document.getElementById('nl-leaderboard').appendChild(board.root);

  /* ---- DEPTH PASS (bespoke noche latina): RITMO charge — DALE calls the
     beat (+6, 5s per-viewer) and normal comments/likes/gifts also charge
     it; at 60-99 DALE drops the beat (+15 pts, +10% energy, spotlight),
     at 100 unspent the speakers BLOW OUT (-15% energy). LUCES vs TAMBOR
     vote, first to 3, switchable, 45s (luces: likes 13 per +1% energy and
     share/follow +10 pts; tambor: comment +3 pts and style vote +4 pts).
     Periodic APAGON blackout (also chat-summoned APAGON when the club is
     hot) vs VELA x3 distinct in 8s (+6% energy, +5 pts each) or the club
     loses -15% energy. FUEGO x3 comeback (+18% energy, +5 pts each) when
     energy crashes to 30% or below, once per song. A ROSA DORADA to claim
     (ROSA, +20 pts, +8% energy, spotlight and a shield vs the next energy
     penalty) every 5 gifts. Bailador XP ranks persisted in localStorage.
     All depth words exact-match, no-op in the crowning phase. ---- */
  var CREW_KEY = TikLive.roomKey('053-noche-latina-crew');
  var D = { ritmo: 0, dales: 0, blowouts: 0, blowoutUntil: 0,
    lucesVotes: 0, tamborVotes: 0, mode: null, modeUntil: 0, voters: {},
    apagons: 0, lastApagonAt: 0, hazardUntil: 0, vela: null, velaWins: 0, apagonWins: 0,
    nextApagonAt: Date.now() + 50000, apagonCallers: {},
    fuego: null, fuegoWins: 0, fuegoUsed: false,
    rosasPending: 0, rosasClaimed: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, daleAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Novato', 'Bailador', 'Salsero', 'Estrella', 'Leyenda'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' of the Noche Latina!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null }; }
    return best;
  }
  function depthActive() { return state.phase === 'song'; }
  function checkComeback() {
    if (!depthActive()) { D.fuego = null; return; }
    if (D.fuego) {
      if (state.energy >= 45) D.fuego = null; // floor recovered on its own
      return;
    }
    if (D.fuegoUsed || state.energy > 30) return;
    D.fuego = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '🥶 Energy crashed to ' + Math.round(state.energy) +
      '% — chat: FUEGO x3 to reignite the floor (+18% energy)!' });
  }
  function applyEnergyPenalty(n, reason) {
    if (n <= 0 || !depthActive()) return 0;
    if (D.shield) {
      D.shield = false; D.shieldedPenalties++;
      feed.push({ viewer: null, text: '🌹 The rosa dorada shield absorbs the ' + reason + ' — the party holds!' });
      renderAll(); return 0;
    }
    var before = state.energy;
    state.energy = Math.max(10, state.energy - n);
    state.levelName = levelFor(state.energy).name;
    checkComeback();
    renderAll();
    return before - state.energy;
  }
  function addCharge(n) {
    if (!depthActive() || n <= 0) return;
    if (D.ritmo + n >= 100) {
      D.ritmo = 0; D.blowouts++; D.blowoutUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🔊💥 SPEAKER BLOWOUT! The ritmo hit 100 unspent — the stacks pop and energy crashes -15%!' });
      banner('🔊💥 SPEAKER BLOWOUT! Energy -15%');
      TikLive.audio.thud();
      applyEnergyPenalty(15, 'speaker blowout');
    } else D.ritmo += n;
    renderDepth();
  }
  function startApagon(caller) {
    var now = Date.now();
    D.lastApagonAt = now; D.hazardUntil = now + 8000; D.apagons++;
    D.nextApagonAt = now + 60000;
    D.vela = { by: {}, count: 0 };
    if (caller) D.apagonCallers[caller] = (D.apagonCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🌑 ¡APAGÓN! The lights cut out' + (caller ? ' (called by ' + caller + ')' : '') +
      ' — chat: VELA x3 in 8s or the club loses -15% energy!' });
    banner('🌑 ¡APAGÓN! — VELA x3!');
    TikLive.audio.thud();
    renderDepth();
  }
  function resetSongDepth() {
    D.ritmo = 0; D.blowoutUntil = 0;
    D.lucesVotes = 0; D.tamborVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazardUntil = 0; D.vela = null; D.nextApagonAt = Date.now() + 50000;
    D.fuego = null; D.fuegoUsed = false;
    D.rosasPending = 0; D.giftsSeen = 0; D.shield = false;
    D.chargeAt = {}; D.daleAt = {};
  }
  function resetDepthAll() {
    resetSongDepth();
    D.dales = 0; D.blowouts = 0;
    D.apagons = 0; D.lastApagonAt = 0; D.velaWins = 0; D.apagonWins = 0; D.apagonCallers = {};
    D.fuegoWins = 0; D.rosasClaimed = 0; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { ritmo: document.getElementById('d-ritmo'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.blowoutUntil) set(dEls.ritmo, '🔊💥 BLOWOUT!', 'd-bad');
    else set(dEls.ritmo, D.ritmo >= 60 ? '🥁 DALE ' + D.ritmo + '!' : '🥁 ritmo ' + D.ritmo + '/60',
      D.ritmo >= 60 ? 'd-ready' : '');
    set(dEls.vote, '✨LUCES ' + D.lucesVotes + '·🥁TAMBOR ' + D.tamborVotes +
      (D.mode === 'luces' ? ' ✨' : D.mode === 'tambor' ? ' 🥁' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🌑 VELA ' + (D.vela ? D.vela.count : 0) + '/3', 'd-bad');
    else if (D.fuego) set(dEls.context, '🔥 FUEGO ' + D.fuego.count + '/3!', 'd-ready');
    else if (D.rosasPending > 0) set(dEls.context, '🌹 ROSA ×' + D.rosasPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🌹 rosa shield up', 'd-ready');
    else set(dEls.context, '🌹 rosa ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Bailador XP', '');
  }
  // Depth words are exact-match only ("dale fuego" stays a normal comment).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (!depthActive()) { feed.push({ viewer: ev.viewer, text: '💬 crowning in progress — hold that shout for the next song!' }); return; }
    if (word === 'DALE') {
      ensureDancer(ev);
      if (D.ritmo >= 60) {
        D.ritmo = 0; D.dales++; awardXP(ev.viewer, 10);
        state.spotlightName = name;
        state.spotlightUntil = Date.now() + SETTINGS.spotlightMs;
        feed.push({ viewer: null, text: '🥁 ¡DALE! ' + name + ' drops the beat — +15 pts, +10% energy, spotlight!' });
        banner('🥁 ¡DALE! ' + name + ' drops the beat!');
        burst('🥁', 5); burst('🔥', 4); TikLive.audio.fanfare();
        addPoints(name, 15);
        addEnergy(10, 'dale');
      } else if (Date.now() - (D.daleAt[name] || 0) >= 5000) {
        D.daleAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🥁 calls the beat — ritmo ' + (D.ritmo + 6) + '/60 (DALE drops it at 60-99!)' });
        addCharge(6);
      }
    } else if (word === 'LUCES' || word === 'TAMBOR') {
      ensureDancer(ev);
      var side = word === 'LUCES' ? 'luces' : 'tambor';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'luces') D.lucesVotes--; else if (prev === 'tambor') D.tamborVotes--;
        D.voters[name] = side;
        if (side === 'luces') D.lucesVotes++; else D.tamborVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'luces' ? '✨ LUCES' : '🥁 TAMBOR') +
          ' — LUCES ' + D.lucesVotes + ' · TAMBOR ' + D.tamborVotes + ' (first to 3 sets the vibe!)' });
        if (D.lucesVotes >= 3 || D.tamborVotes >= 3) {
          D.mode = D.lucesVotes >= 3 ? 'luces' : 'tambor';
          D.modeUntil = Date.now() + 45000;
          D.lucesVotes = 0; D.tamborVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'luces'
            ? '✨ LUCES for 45s — likes raise energy at 13 per +1%, share/follow +10 pts!'
            : '🥁 TAMBOR for 45s — comments +3 pts, style votes +4 pts!' });
          banner(D.mode === 'luces' ? '✨ LUCES! Likes supercharged' : '🥁 TAMBOR! Comments +3');
          TikLive.audio.pop();
        }
      }
    } else if (word === 'APAGON') {
      if (state.energy < 40)
        feed.push({ viewer: ev.viewer, text: '🌑 the club is too quiet for an apagón — raise the energy to 40% first!' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastApagonAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🌑 the fuse box needs a breather — recharging!' });
      else startApagon(name);
    } else if (word === 'VELA') {
      if (Date.now() < D.hazardUntil && D.vela && !D.vela.by[name]) {
        ensureDancer(ev);
        D.vela.by[name] = 1; D.vela.count++;
        awardXP(ev.viewer, 5);
        addPoints(name, 5);
        if (D.vela.count >= 3) {
          D.hazardUntil = 0; D.vela = null; D.velaWins++;
          feed.push({ viewer: null, text: '🕯️ VELAS LIT! Candlelight saves the night — +6% energy, the DJ spins on!' });
          banner('🕯️ VELAS LIT! Energy +6%');
          burst('🕯️', 5); TikLive.audio.pop();
          addEnergy(6, 'vela');
        } else feed.push({ viewer: ev.viewer, text: '🕯️ VELA ' + D.vela.count + '/3 — light another candle!' });
      }
    } else if (word === 'FUEGO') {
      if (D.fuego && !D.fuego.by[name]) {
        ensureDancer(ev);
        D.fuego.by[name] = 1; D.fuego.count++;
        awardXP(ev.viewer, 10);
        addPoints(name, 5);
        if (D.fuego.count >= 3) {
          D.fuego = null; D.fuegoUsed = true; D.fuegoWins++;
          feed.push({ viewer: null, text: '🔥 ¡FUEGO! The floor reignites — +18% energy!' });
          banner('🔥 ¡FUEGO! Energy +18%');
          burst('🔥', 6); TikLive.audio.fanfare();
          addEnergy(18, 'fuego');
        } else feed.push({ viewer: ev.viewer, text: '🔥 FUEGO ' + D.fuego.count + '/3 — shout it again!' });
      }
    } else if (word === 'ROSA') {
      if (D.rosasPending > 0) {
        ensureDancer(ev);
        D.rosasPending--; D.rosasClaimed++; D.shield = true;
        state.spotlightName = name;
        state.spotlightUntil = Date.now() + SETTINGS.spotlightMs;
        awardXP(ev.viewer, 15);
        burst('🌹', 5);
        feed.push({ viewer: null, text: '🌹 ' + name + ' claimed the ROSA DORADA — +20 pts, +8% energy, spotlight and a shield vs the next penalty!' });
        banner('🌹 ROSA DORADA! ' + name);
        TikLive.audio.chaChing();
        addPoints(name, 20);
        addEnergy(8, 'rosa');
      }
    }
    renderDepth(); renderAll();
  }

  function freshState() {
    return {
      phase: 'song',               // song | crowning
      songNumber: 1,
      styleIndex: 0,
      songIndex: 0,
      songEndsAt: Date.now() + armRoundMs(),
      crowningEndsAt: 0,
      energy: SETTINGS.startEnergy,
      levelName: SETTINGS.energyLevels[0].name,
      dancers: {},                 // name -> {viewer, points, giftCoins,
                                   //   lastPointAt, glowing, ai}
      dancerOrder: [],
      votes: {},                   // styleId -> count
      votedBy: {},                 // name -> styleId (one vote per song)
      firstVoteAt: {},             // styleId -> earliest vote time (ties)
      king: null,                  // {name, points, songNumber}
      crownings: 0,
      spotlightName: null,
      spotlightUntil: 0,
      likeRemainder: 0,
      momentsFired: { small: 0, medium: 0, large: 0 },
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, doorJoins: 0
    };
  }
  state = freshState();

  // ------------------------------------------------------------ helpers
  function style() { return SETTINGS.styles[state.styleIndex]; }
  function songName() {
    var s = style();
    return s.songs[state.songIndex % s.songs.length];
  }
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function realDancers() {
    return state.dancerOrder.filter(function (n) { return state.dancers[n] && !state.dancers[n].ai; });
  }
  function levelFor(energy) {
    var lvl = SETTINGS.energyLevels[0];
    SETTINGS.energyLevels.forEach(function (l) { if (energy >= l.min) lvl = l; });
    return lvl;
  }
  function topContributor() {
    var names = realDancers();
    if (!names.length) return null;
    names.sort(function (a, b) {
      var da = state.dancers[a], db = state.dancers[b];
      var ka = SETTINGS.kingRule === 'biggest-gifter' ? da.giftCoins : da.points;
      var kb = SETTINGS.kingRule === 'biggest-gifter' ? db.giftCoins : db.points;
      if (kb !== ka) return kb - ka;
      return da.lastPointAt - db.lastPointAt; // earlier top contributor wins ties
    });
    var d = state.dancers[names[0]];
    return { name: names[0], points: d.points, giftCoins: d.giftCoins };
  }
  function banner(text) {
    els.banner.textContent = text;
    els.banner.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { els.banner.classList.add('hidden'); }, 2800);
  }
  function burst(emoji, n) {
    for (var i = 0; i < (n || 6); i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'nl-burst';
          s.textContent = emoji;
          s.style.left = (12 + Math.random() * 76) + '%';
          s.style.top = (20 + Math.random() * 55) + '%';
          s.style.fontSize = (40 + Math.random() * 42) + 'px';
          els.fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 120);
      })(i);
    }
  }
  function lightShow() {
    burst('✨', 6); burst('🪩', 3); burst('💖', 4);
    [els.dj, els.singer].forEach(function (el) {
      el.classList.add('hot');
      setTimeout(function () { el.classList.remove('hot'); }, 3000);
    });
  }
  function save() {
    store.save({ songNumber: state.songNumber, king: state.king, crownings: state.crownings });
  }
  function addEnergy(n, reason) {
    var before = levelFor(state.energy).name;
    state.energy = Math.max(0, Math.min(100, state.energy + n));
    var after = levelFor(state.energy);
    state.levelName = after.name;
    if (after.name !== before && n > 0) {
      banner('🔥 CLUB LEVEL UP: ' + after.name + '!');
      feed.push({ viewer: null, text: '🔥 Energy milestone — the club levels up to ' + after.name + '!' });
      lightShow();
      TikLive.audio.fanfare();
    }
    checkComeback(); // depth: FUEGO opens/closes with the energy crash
  }
  function addPoints(name, n) {
    var d = state.dancers[name];
    if (!d || d.ai || n <= 0) return;
    d.points += n;
    d.lastPointAt = Date.now();
  }
  function ensureDancer(ev, opts) {
    opts = opts || {};
    var name = ev.viewer.name;
    var d = state.dancers[name];
    if (d) return { dancer: d, isNew: false };
    d = { viewer: viewerObj(ev), points: 0, giftCoins: 0,
          lastPointAt: Date.now(), glowing: !!opts.glowing, ai: !!opts.ai };
    state.dancers[name] = d;
    state.dancerOrder.push(name);
    return { dancer: d, isNew: true };
  }
  function crownKing(name, points, how) {
    state.king = { name: name, points: points, songNumber: state.songNumber };
    state.crownings++;
    els.king.querySelector('.nl-performer-name').textContent =
      '👑 ' + name + ' — King/Queen of the floor!';
    els.king.classList.add('hot');
    feed.push({ viewer: null, text: '👑 ' + name + ' is crowned King/Queen of the floor (' + how + ')!' });
    burst('👑', 5); burst('🎉', 5);
    TikLive.audio.fanfare();
    save();
  }
  function endSong() {
    D.hazardUntil = 0; D.vela = null; D.fuego = null; // depth: no hazard/comeback into crowning
    var top = topContributor();
    state.phase = 'crowning';
    state.crowningEndsAt = Date.now() + SETTINGS.crowningMs;
    if (top && top.points > 0) {
      crownKing(top.name, top.points, 'top contributor of song #' + state.songNumber);
      els['crowning-sub'].textContent = '👑 ' + top.name + ' (' + top.points +
        ' pts) ruled the floor during “' + songName() + '” (' + style().name + ')!';
    } else {
      els['crowning-sub'].textContent = 'The floor was quiet during “' + songName() +
        '” — comment to dance and take the crown next song!';
    }
    els.crowning.classList.remove('hidden');
    renderAll();
  }
  function nextSong() {
    // Most-voted style wins; ties go to the earlier-voted style.
    var best = null;
    SETTINGS.styles.forEach(function (s) {
      var count = state.votes[s.id] || 0;
      if (!count) return;
      if (!best || count > best.count ||
          (count === best.count && (state.firstVoteAt[s.id] || 0) < (state.firstVoteAt[best.id] || 0))) {
        best = { id: s.id, count: count };
      }
    });
    if (best) {
      state.styleIndex = SETTINGS.styles.findIndex(function (s) { return s.id === best.id; });
    } else {
      state.styleIndex = (state.styleIndex + 1) % SETTINGS.styles.length;
    }
    state.songNumber++;
    state.songIndex++;
    state.votes = {};
    state.votedBy = {};
    state.firstVoteAt = {};
    state.dancerOrder.forEach(function (n) {
      state.dancers[n].points = 0;
      state.dancers[n].giftCoins = 0;
    });
    resetSongDepth(); // depth: fresh ritmo/vote/hazard/fuego/rosa/shield each song (crew persists)
    state.phase = 'song';
    state.songEndsAt = Date.now() + armRoundMs();
    els.crowning.classList.add('hidden');
    banner(style().emoji + ' Next song: ' + style().name + ' — “' + songName() + '”');
    feed.push({ viewer: null, text: '🎵 Song #' + state.songNumber + ': ' + style().emoji + ' ' +
      style().name + ' — “' + songName() + '”! Vote the next style in chat!' });
    TikLive.audio.beep(659, 160);
    renderAll(); save();
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    els.song.textContent = style().emoji + ' ' + style().name;
    var now = Date.now();
    var left = state.phase === 'song' ? state.songEndsAt - now : state.crowningEndsAt - now;
    els.timer.textContent = Math.max(0, Math.ceil(left / 1000)) + 's';
    els['timer-label'].textContent = state.phase === 'song' ? '⏱️ SONG ENDS' : '👑 NEXT SONG';
    els.dancers.textContent = String(state.dancerOrder.length);
    els.level.textContent = state.levelName;
    els['energy-fill'].style.width = Math.round(state.energy) + '%';
    els['energy-pct'].textContent = Math.round(state.energy) + '%';
    var maxVotes = 0;
    SETTINGS.styles.forEach(function (s) { maxVotes = Math.max(maxVotes, state.votes[s.id] || 0); });
    els.votes.innerHTML = SETTINGS.styles.map(function (s) {
      var c = state.votes[s.id] || 0;
      return '<span class="nl-vote-chip' + (c > 0 && c === maxVotes ? ' leading' : '') + '">' +
        s.emoji + ' ' + s.name + ' · ' + c + '</span>';
    }).join('');
  }
  function renderFloor() {
    var shown = state.dancerOrder.slice(0, SETTINGS.dancerCap);
    var now = Date.now();
    els.floor.innerHTML = shown.map(function (n) {
      var d = state.dancers[n];
      var cls = 'nl-dancer nl-dance-' + style().id;
      if (d.glowing) cls += ' glowing';
      if (state.spotlightName === n && now < state.spotlightUntil) cls += ' spotlight';
      if (state.king && state.king.name === n) cls += ' crowned';
      var crown = state.king && state.king.name === n ? '👑 ' : '';
      return '<span class="' + cls + '">' + TikLive.avatarHTML(d.viewer, 54) +
        '<span class="nl-dancer-name">' + crown + TikLive.escapeHtml(n) + '</span>' +
        '<span class="nl-dancer-pts">💃 ' + (d.ai ? 'house dancer' : d.points + ' pts') + '</span></span>';
    }).join('') || '<span class="nl-dancer-name">The floor is empty — comment to dance!</span>';
    var rest = state.dancerOrder.slice(SETTINGS.dancerCap);
    els.roster.textContent = state.dancerOrder.length
      ? state.dancerOrder.slice(0, 14).join(' • ') +
        (state.dancerOrder.length > 14 ? '  (+' + (state.dancerOrder.length - 14) + ' more on the floor)' : '')
      : 'No dancers yet — comment to hit the floor!';
    if (rest.length) els.roster.textContent += ' · ' + rest.length + ' in the scrolling floor list';
  }
  function renderLeaderboard() {
    var rows = realDancers().slice().sort(function (a, b) {
      return state.dancers[b].points - state.dancers[a].points;
    }).slice(0, SETTINGS.leaderboardRows).map(function (n) {
      var d = state.dancers[n];
      return { name: (state.king && state.king.name === n ? '👑 ' : '') + n,
               photoUrl: d.viewer.photoUrl || '', value: d.points, color: TikLive.colorFor(n) };
    });
    board.render(rows);
  }
  function renderAll() { renderHud(); renderFloor(); renderLeaderboard(); renderDepth(); }

  // ------------------------------------------------------------ events
  function styleFromText(text) {
    var words = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(Boolean);
    for (var i = 0; i < SETTINGS.styles.length; i++) {
      if (words.indexOf(SETTINGS.styles[i].id) !== -1) return SETTINGS.styles[i];
    }
    return null;
  }
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (depthWord === 'DALE' || depthWord === 'LUCES' || depthWord === 'TAMBOR' ||
        depthWord === 'APAGON' || depthWord === 'VELA' || depthWord === 'FUEGO' || depthWord === 'ROSA') {
      handleDepthWord(ev, depthWord);
      return;
    }
    var res = ensureDancer(ev);
    if (res.isNew) {
      feed.push({ viewer: ev.viewer, text: '💃 hits the dance floor!' });
      TikLive.audio.pop();
      burst('💃', 2);
    }
    var voted = styleFromText(ev.text);
    if (voted) {
      var prev = state.votedBy[ev.viewer.name];
      if (prev !== voted.id) {
        if (prev) state.votes[prev] = Math.max(0, (state.votes[prev] || 1) - 1);
        state.votedBy[ev.viewer.name] = voted.id;
        state.votes[voted.id] = (state.votes[voted.id] || 0) + 1;
        if (!state.firstVoteAt[voted.id]) state.firstVoteAt[voted.id] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🗳️ votes ' + voted.emoji + ' ' + voted.name +
          ' for the next song! (' + state.votes[voted.id] + ')' });
        addPoints(ev.viewer.name, D.mode === 'tambor' ? 4 : SETTINGS.votePoints); // depth: TAMBOR votes
      }
    }
    if (cooldowns.check('comment:' + ev.viewer.name, SETTINGS.commentCooldownMs)) {
      // depth: TAMBOR comments hit harder
      addPoints(ev.viewer.name, D.mode === 'tambor' ? 3 : SETTINGS.commentPoints);
      addEnergy(SETTINGS.commentEnergy, 'comment');
    }
    if (depthActive() && Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3); // depth: comments charge ritmo
    }
    renderAll();
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    ensureDancer(ev);
    state.likeRemainder += n;
    var perEnergy = D.mode === 'luces' ? 13 : SETTINGS.likesPerEnergy; // depth: LUCES likes
    var gain = Math.floor(state.likeRemainder / perEnergy);
    if (gain > 0) {
      state.likeRemainder -= gain * perEnergy;
      addEnergy(gain, 'like');
      addPoints(ev.viewer.name, gain);
      feed.push({ viewer: ev.viewer, text: '❤️ likes raise the energy +' + gain + '%!' });
    }
    if (depthActive()) addCharge(Math.min(25, Math.floor(n / 10))); // depth: likes charge ritmo
    renderAll();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    queueFx.push({ run: function () {
      var res = ensureDancer(ev);
      var tier = TikLive.tier(ev.coins);
      var m = SETTINGS.giftMoments[tier];
      if (depthActive()) { // depth: gifts charge ritmo, earn XP, drop rosas
        if (tier === 'large') { awardXP(ev.viewer, 20); addCharge(18); }
        else if (tier === 'medium') { awardXP(ev.viewer, 8); addCharge(12); }
        else { awardXP(ev.viewer, 5); addCharge(8); }
        D.giftsSeen++;
        if (D.giftsSeen % 5 === 0 && D.rosasPending < 3) {
          D.rosasPending++;
          feed.push({ viewer: null, text: '🌹 Every 5th gift drops a ROSA DORADA — first ROSA claims +20 pts + shield!' });
        }
        renderDepth();
      }
      state.momentsFired[tier]++;
      res.dancer.giftCoins += ev.coins;
      addPoints(ev.viewer.name, m.points);
      addEnergy(m.energy, 'gift');
      TikLive.audio.chaChing();
      if (tier === 'small') {
        state.spotlightName = ev.viewer.name;
        state.spotlightUntil = Date.now() + SETTINGS.spotlightMs;
        banner('🔦 Spotlight on ' + ev.viewer.name + '!');
        feed.push({ viewer: ev.viewer, text: '🎁 small gift — spotlight on their dancer! 🔦 +' + m.points + ' pts' });
        burst('✨', 5);
      } else if (tier === 'medium') {
        banner('🎧 DJ shout-out: ' + ev.viewer.name + '!');
        feed.push({ viewer: ev.viewer, text: '🎁 medium gift — DJ shout-out + light show! 🎧🪩 +' + m.points + ' pts' });
        lightShow();
      } else {
        banner('🎤 La Cantante sings for ' + ev.viewer.name + '!');
        feed.push({ viewer: ev.viewer, text: '🎁 LARGE gift — the singer performs! 🎤 +' + m.points + ' pts' });
        els.singer.classList.add('hot');
        setTimeout(function () { els.singer.classList.remove('hot'); }, 4000);
        lightShow();
        if (SETTINGS.largeGiftCrowns) {
          crownKing(ev.viewer.name, res.dancer.points, 'large gift');
        }
      }
      renderAll(); save();
    } });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    ensureDancer(ev);
    addEnergy(SETTINGS.shareEnergy, 'share');
    addPoints(ev.viewer.name, D.mode === 'luces' ? 10 : 5); // depth: LUCES support
    if (depthActive()) awardXP(ev.viewer, 3);
    feed.push({ viewer: ev.viewer, text: '🔁 shared the club! Energy +' + SETTINGS.shareEnergy + '%! 🪩' });
    burst('🪩', 3);
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    var res = ensureDancer(ev, { glowing: true });
    res.dancer.glowing = true;
    addPoints(ev.viewer.name, D.mode === 'luces' ? 10 : 5); // depth: LUCES support
    if (depthActive()) awardXP(ev.viewer, 5);
    feed.push({ viewer: ev.viewer, text: '➕ followed and joins in a glowing outfit! ✨' });
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.doorJoins++;
    feed.push({ viewer: ev.viewer, text: '🚪 walks in through the club door — comment to dance!' });
    renderHud();
  });

  // ------------------------------------------------------------ loop
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(1000, now - lastTick);
    lastTick = now;
    if (!TikLive.isConnected()) return; // disconnect: keep song + dancers, freeze
    if (state.energy > SETTINGS.energyFloor) {
      state.energy = Math.max(SETTINGS.energyFloor,
        state.energy - SETTINGS.energyDecayPerSec * dt / 1000);
      state.levelName = levelFor(state.energy).name;
    }
    if (state.phase === 'song' && now >= state.songEndsAt) endSong();
    else if (state.phase === 'crowning' && now >= state.crowningEndsAt) nextSong();
    // depth: periodic apagon, hazard expiry, vibe expiry, comeback watch
    if (state.phase === 'song' && realDancers().length >= 2 && state.energy >= 55 &&
        now >= D.nextApagonAt && now >= D.hazardUntil && now - D.lastApagonAt >= 20000) startApagon(null);
    if (D.vela && now >= D.hazardUntil) {
      D.vela = null; D.apagonWins++;
      feed.push({ viewer: null, text: '🌑 The apagón swallows the song — energy -15%!' });
      banner('🌑 APAGÓN! Energy -15%');
      TikLive.audio.thud();
      applyEnergyPenalty(15, 'apagón');
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
    renderHud();
  }, 250);

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state, never mutates mechanics.
  var nlCanvas = document.getElementById('nl-canvas');
  var nctx = nlCanvas.getContext('2d');
  var NLW = 1032, NLH = 1008;
  var nlParts = [], nlPos = {}, nlSeen = { crown: 0, level: '', likes: 0, spot: null, singerHot: false };
  function nlHash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
  function nlPick(a, h, sh) { return a[(h >>> (sh || 0)) % a.length]; }
  function nlRR(x, y, w, h, r) { nctx.beginPath(); nctx.moveTo(x + r, y); nctx.arcTo(x + w, y, x + w, y + h, r); nctx.arcTo(x + w, y + h, x, y + h, r); nctx.arcTo(x, y + h, x, y, r); nctx.arcTo(x, y, x + w, y, r); nctx.closePath(); }
  function nlCirc(x, y, r, f) { nctx.beginPath(); nctx.arc(x, y, r, 0, 6.29); nctx.fillStyle = f; nctx.fill(); }
  function nlEll(x, y, rx, ry, f) { nctx.beginPath(); nctx.ellipse(x, y, rx, ry, 0, 0, 6.29); nctx.fillStyle = f; nctx.fill(); }
  function nlLine(x1, y1, x2, y2, w, c) { nctx.beginPath(); nctx.moveTo(x1, y1); nctx.lineTo(x2, y2); nctx.lineWidth = w; nctx.strokeStyle = c; nctx.lineCap = 'round'; nctx.stroke(); }
  function nlQuad(x1, y1, cx, cy, x2, y2, w, c) { nctx.beginPath(); nctx.moveTo(x1, y1); nctx.quadraticCurveTo(cx, cy, x2, y2); nctx.lineWidth = w; nctx.strokeStyle = c; nctx.lineCap = 'round'; nctx.stroke(); }
  var nlImg = {};
  function nlPhoto(url) { if (!url) return null; if (!nlImg[url]) { var im = new Image(); im.src = url; nlImg[url] = im; } var i2 = nlImg[url]; return (i2.complete && i2.naturalWidth > 0) ? i2 : null; }
  var NL_SKIN = ['#f6c99b', '#eeb287', '#d99a68', '#b97a4e', '#8d5a36', '#ffd9b3'];
  var NL_HAIR = ['#1c110a', '#2d1a10', '#0f0f14', '#4a2c14', '#6b3410', '#3b0764'];
  var NL_OUT = [
    ['#e11d48', '#fbbf24', '#4c0519'], ['#f97316', '#fef3c7', '#431407'], ['#db2777', '#67e8f9', '#500724'],
    ['#0d9488', '#fde68a', '#042f2e'], ['#7c3aed', '#f472b6', '#2e1065'], ['#0284c7', '#fde68a', '#082f49'],
    ['#65a30d', '#fef9c3', '#1a2e05'], ['#c026d3', '#fde68a', '#4a044e'], ['#dc2626', '#fff7ed', '#450a0a'],
    ['#facc15', '#db2777', '#422006']
  ];
  var NL_STYLE_COL = { bachata: '#fb7185', reggaeton: '#fb923c', salsa: '#facc15', merengue: '#2dd4bf' };
  function nlConfetti(n, cx, cy) {
    var cols = ['#f472b6', '#fbbf24', '#2dd4bf', '#fb923c', '#e879f9', '#fde68a'];
    for (var i = 0; i < n; i++) nlParts.push({ k: 'conf', x: cx + (Math.random() - .5) * 360, y: cy + (Math.random() - .5) * 90, vx: (Math.random() - .5) * 110, vy: 40 + Math.random() * 150, rot: Math.random() * 6.28, vr: (Math.random() - .5) * 10, w: 9 + Math.random() * 9, h: 5 + Math.random() * 6, col: cols[i % cols.length], life: 2.4 + Math.random(), t: 0 });
  }
  function nlPill(x, y, text, gold, pts) {
    var label = pts ? text + ' · ' + pts : text;
    nctx.font = '800 20px system-ui, sans-serif';
    var w = Math.min(210, nctx.measureText(label).width + 26);
    nlRR(x - w / 2, y, w, 29, 14);
    nctx.fillStyle = gold ? 'rgba(146,64,14,.94)' : 'rgba(24,6,36,.85)'; nctx.fill();
    nctx.lineWidth = 2; nctx.strokeStyle = gold ? '#fbbf24' : 'rgba(249,168,212,.65)'; nctx.stroke();
    nctx.fillStyle = gold ? '#fde68a' : '#fff'; nctx.textAlign = 'center'; nctx.textBaseline = 'middle';
    nctx.save(); nctx.beginPath(); nctx.rect(x - w / 2 + 4, y, w - 8, 29); nctx.clip(); nctx.fillText(label, x, y + 15); nctx.restore();
  }
  function nlCrown(x, y, s) {
    nctx.save(); nctx.translate(x, y); nctx.scale(s, s);
    nctx.beginPath(); nctx.moveTo(-24, 8); nctx.lineTo(-27, -14); nctx.lineTo(-12, -2); nctx.lineTo(0, -22); nctx.lineTo(12, -2); nctx.lineTo(27, -14); nctx.lineTo(24, 8); nctx.closePath();
    var g = nctx.createLinearGradient(0, -22, 0, 10); g.addColorStop(0, '#fef08a'); g.addColorStop(.6, '#fbbf24'); g.addColorStop(1, '#b45309');
    nctx.fillStyle = g; nctx.fill(); nctx.lineWidth = 2; nctx.strokeStyle = '#92400e'; nctx.stroke();
    nlCirc(-27, -16, 4.5, '#fde68a'); nlCirc(0, -24, 5, '#fde68a'); nlCirc(27, -16, 4.5, '#fde68a');
    nlCirc(-13, 1, 4, '#e11d48'); nlCirc(0, -3, 4.6, '#0d9488'); nlCirc(13, 1, 4, '#7c3aed');
    nctx.restore();
  }
  // Detailed club dancer. Pose varies by song style; role overrides for
  // DJ (headphones, hands on decks), singer (mic), throne (crowned).
  function nlDancer(x, feetY, s, d, t, phase, role) {
    var name = d.viewer.name.replace(' 🤖', ''), h = nlHash(name);
    var skin = nlPick(NL_SKIN, h, 3), hair = nlPick(NL_HAIR, h, 7);
    var out = NL_OUT[h % NL_OUT.length];
    var female = role === 'singer' ? true : role === 'dj' ? false : (h % 2 === 0);
    var sid = style().id;
    var energyK = 0.65 + state.energy / 110;
    var sway = Math.sin(t * 2.4 * energyK + phase), sway2 = Math.cos(t * 2.4 * energyK + phase);
    var bob = 0, lean = sway * 0.05, spinX = 1, crouch = 0;
    if (role) { bob = Math.abs(Math.sin(t * 3 + phase)) * 5; }
    else if (sid === 'bachata') { bob = Math.abs(sway) * 5; lean = sway * 0.09; }
    else if (sid === 'salsa') { bob = Math.abs(Math.sin(t * 4.4 * energyK + phase)) * 10; spinX = Math.cos(t * 2.2 * energyK + phase); if (Math.abs(spinX) < 0.22) spinX = spinX < 0 ? -0.22 : 0.22; lean = sway * 0.04; }
    else if (sid === 'merengue') { bob = Math.abs(Math.sin(t * 5.2 * energyK + phase)) * 8; lean = sway * 0.03; }
    else { bob = Math.abs(Math.sin(t * 3.6 * energyK + phase)) * 12; crouch = (1 - Math.abs(Math.sin(t * 3.6 * energyK + phase))) * 9; lean = 0.05 + sway * 0.03; }
    var crowned = !!(state.king && state.king.name === d.viewer.name);
    var spot = state.spotlightName === d.viewer.name && Date.now() < state.spotlightUntil;
    nlEll(x, feetY + 6 * s, 44 * s, 10 * s, 'rgba(0,0,0,.4)');
    if (d.glowing || crowned) {
      nctx.beginPath(); nctx.ellipse(x, feetY + 7 * s, 56 * s, 15 * s, 0, 0, 6.29);
      nctx.lineWidth = 4 * s; nctx.strokeStyle = crowned ? 'rgba(251,191,36,.95)' : 'rgba(250,204,21,.8)'; nctx.stroke();
    }
    nctx.save(); nctx.translate(x, feetY - bob * s + crouch * s); nctx.rotate(lean); nctx.scale(s * spinX, s);
    var hipY = -74, shY = -120, headY = -150;
    var march = sid === 'merengue' && !role ? Math.sin(t * 5.2 * energyK + phase) : 0;
    var step = sid === 'salsa' && !role ? sway * 9 : sway * 5;
    // legs / skirt
    if (female) {
      var flare = 34 + Math.abs(sway) * 7;
      nctx.beginPath(); nctx.moveTo(-17, hipY); nctx.lineTo(17, hipY); nctx.lineTo(flare, -30); nctx.quadraticCurveTo(0, -18, -flare, -30); nctx.closePath();
      nctx.fillStyle = out[0]; nctx.fill();
      nctx.save(); nctx.clip();
      for (var i = 0; i < 26; i++) nlCirc(-flare + (i * 37 + h) % (flare * 2), hipY + 8 + ((i * 23 + h) % 38), 2.4, i % 2 ? 'rgba(255,255,255,.75)' : out[1]);
      nctx.fillStyle = out[1]; nctx.fillRect(-flare, -34, flare * 2, 6); nctx.restore();
      nlLine(-11, -32, -15 + step, -8 - Math.max(0, march) * 12, 13, skin);
      nlLine(11, -32, 15 - step, -8 - Math.max(0, -march) * 12, 13, skin);
      nlEll(-17 + step, -5 - Math.max(0, march) * 12, 11, 5, out[2]); nlEll(17 - step, -5 - Math.max(0, -march) * 12, 11, 5, out[2]);
      nlLine(-19 + step, -9 - Math.max(0, march) * 12, -19 + step, -2 - Math.max(0, march) * 12, 4, out[2]);
      nlLine(19 - step, -9 - Math.max(0, -march) * 12, 19 - step, -2 - Math.max(0, -march) * 12, 4, out[2]);
    } else {
      nlLine(-11, hipY, -16 + step, -8 - Math.max(0, march) * 13, 17, out[2]);
      nlLine(11, hipY, 16 - step, -8 - Math.max(0, -march) * 13, 17, out[2]);
      nlEll(-18 + step, -4 - Math.max(0, march) * 13, 13, 6, '#fff7ed'); nlEll(18 - step, -4 - Math.max(0, -march) * 13, 13, 6, '#fff7ed');
      nctx.fillStyle = out[0]; nctx.fillRect(-25 + step, -13 - Math.max(0, march) * 13, 16, 5); nctx.fillRect(10 - step, -13 - Math.max(0, -march) * 13, 16, 5);
    }
    // torso
    nctx.beginPath(); nctx.moveTo(-20, hipY + 5); nctx.lineTo(-16, shY); nctx.quadraticCurveTo(0, shY - 9, 16, shY); nctx.lineTo(20, hipY + 5); nctx.closePath();
    nctx.fillStyle = female ? out[0] : (h % 3 === 0 ? '#fff7ed' : out[0]); nctx.fill();
    nctx.save(); nctx.clip();
    if (female) {
      nctx.beginPath(); nctx.moveTo(-16, shY - 4); nctx.lineTo(0, shY + 22); nctx.lineTo(16, shY - 4); nctx.lineTo(16, shY - 12); nctx.lineTo(-16, shY - 12); nctx.closePath();
      nctx.fillStyle = skin; nctx.fill();
      for (var j = 0; j < 18; j++) nlCirc(-18 + ((j * 29 + h) % 36), shY + 16 + ((j * 17) % 34), 2.2, 'rgba(255,255,255,.8)');
    } else {
      nctx.fillStyle = out[1]; nctx.fillRect(-3, shY - 6, 6, 52);
      nlLine(-13, shY, -13, hipY, 3, 'rgba(0,0,0,.18)'); nlLine(13, shY, 13, hipY, 3, 'rgba(0,0,0,.18)');
      nctx.strokeStyle = 'rgba(0,0,0,.25)'; nctx.lineWidth = 2; nctx.strokeRect(-16, shY + 18, 10, 11); nctx.strokeRect(6, shY + 18, 10, 11);
      for (var b = 0; b < 4; b++) nlCirc(0, shY + 8 + b * 12, 2.2, out[2]);
    }
    nctx.restore();
    nctx.fillStyle = out[1]; nctx.fillRect(-20, hipY - 3, 40, 8);
    nlCirc(0, hipY + 1, 5, '#fbbf24');
    // arms by style / role
    var a = sway, a2 = sway2;
    if (role === 'dj') {
      nlQuad(-15, shY + 8, -40, shY + 30, -34, shY + 52 + a * 5, 13, skin);
      nlQuad(15, shY + 8, 40, shY + 30, 34, shY + 52 - a * 5, 13, skin);
      nlCirc(-34, shY + 54 + a * 5, 8, skin); nlCirc(34, shY + 54 - a * 5, 8, skin);
    } else if (role === 'singer') {
      nlQuad(-15, shY + 8, -44, shY - 6 + a * 14, -46, shY - 40 + a * 12, 12, skin);
      nlQuad(15, shY + 8, 38, shY + 16, 26, headY + 26, 12, skin);
      nlCirc(-46, shY - 42 + a * 12, 8, skin); nlCirc(25, headY + 24, 8, skin);
    } else if (role === 'throne') {
      nlQuad(-15, shY + 8, -42, shY - 16, -44, shY - 48 + a * 8, 13, skin);
      nlQuad(15, shY + 8, 42, shY - 16, 44, shY - 48 - a * 8, 13, skin);
      nlCirc(-44, shY - 50 + a * 8, 8, skin); nlCirc(44, shY - 50 - a * 8, 8, skin);
    } else if (sid === 'bachata') {
      nlQuad(-15, shY + 8, -38, shY - 14 + a * 10, -30, shY - 44 + a * 12, 12, skin);
      nlQuad(15, shY + 8, 36, shY + 22, 12, hipY + 14 + a2 * 6, 12, skin);
      nlCirc(-30, shY - 46 + a * 12, 8, skin); nlCirc(11, hipY + 13 + a2 * 6, 8, skin);
    } else if (sid === 'salsa') {
      nlQuad(-15, shY + 8, -40, shY - 20, -34, shY - 56 + a * 10, 12, skin);
      nlQuad(15, shY + 8, 44, shY + 4 + a2 * 16, 54, shY - 22 + a2 * 14, 12, skin);
      nlCirc(-34, shY - 58 + a * 10, 8, skin); nlCirc(55, shY - 24 + a2 * 14, 8, skin);
    } else if (sid === 'merengue') {
      nlQuad(-15, shY + 8, -36, shY + 24, -30, hipY + 8 + march * 14, 12, skin);
      nlQuad(15, shY + 8, 36, shY + 24, 30, hipY + 8 - march * 14, 12, skin);
      nlCirc(-30, hipY + 9 + march * 14, 8, skin); nlCirc(30, hipY + 9 - march * 14, 8, skin);
    } else {
      var pump = Math.abs(Math.sin(t * 3.6 * energyK + phase)) * 16;
      nlQuad(-15, shY + 8, -38, shY + 28, -26, hipY + 16 - pump, 13, skin);
      nlQuad(15, shY + 8, 38, shY + 28, 26, hipY + 16 - pump, 13, skin);
      nlCirc(-26, hipY + 15 - pump, 8.5, skin); nlCirc(26, hipY + 15 - pump, 8.5, skin);
    }
    // bracelets
    nlCirc(-33, shY - 30 + a * 8, 6, '#fbbf24'); nlCirc(38, shY + 2 + a2 * 8, 6, '#fbbf24');
    // neck + head
    nctx.fillStyle = skin; nctx.fillRect(-7, shY - 16, 14, 16);
    var photo = nlPhoto(d.viewer.photoUrl);
    if (photo) {
      TikLive.drawAvatar(nctx, d.viewer, 0, headY, 27); // pass13: engine avatar
      nctx.beginPath(); nctx.arc(0, headY, 27, 0, 6.29); nctx.lineWidth = 3; nctx.strokeStyle = '#f9a8d4'; nctx.stroke();
    } else {
      if (female) { // long wavy hair behind
        nctx.beginPath(); nctx.moveTo(-27, headY - 16); nctx.quadraticCurveTo(-36, headY + 34, -24, shY + 26);
        nctx.quadraticCurveTo(-12, shY + 12, -13, headY + 8); nctx.lineTo(13, headY + 8);
        nctx.quadraticCurveTo(12, shY + 12, 24, shY + 26); nctx.quadraticCurveTo(36, headY + 34, 27, headY - 16);
        nctx.quadraticCurveTo(0, headY - 38, -27, headY - 16); nctx.closePath(); nctx.fillStyle = hair; nctx.fill();
      }
      nlCirc(0, headY, 27, skin);
      nlEll(-27, headY + 2, 6, 9, skin); nlEll(27, headY + 2, 6, 9, skin);
      if (female) { nlCirc(-28, headY + 13, 3.4, '#fbbf24'); nlCirc(28, headY + 13, 3.4, '#fbbf24'); }
      nctx.beginPath(); nctx.arc(0, headY - 3, 27.5, Math.PI * 1.02, Math.PI * 1.98); nctx.quadraticCurveTo(0, headY - 35, -27, headY - 4); nctx.closePath(); nctx.fillStyle = hair; nctx.fill();
      if (female) {
        if (h % 3 === 0) nlCirc(0, headY - 33, 11, hair);
        nlCirc(23, headY - 20, 7, '#e11d48'); nlCirc(23, headY - 20, 3, '#fde68a');
        nlCirc(17, headY - 26, 5, '#f472b6'); nlCirc(29, headY - 14, 5, '#fb923c');
      } else if (role === 'dj') {
        nctx.beginPath(); nctx.arc(0, headY - 2, 31, Math.PI * 1.05, Math.PI * 1.95); nctx.lineWidth = 8; nctx.strokeStyle = '#111827'; nctx.stroke();
        nlRR(-40, headY - 12, 17, 30, 8); nctx.fillStyle = '#db2777'; nctx.fill();
        nlRR(23, headY - 12, 17, 30, 8); nctx.fillStyle = '#db2777'; nctx.fill();
        nlCirc(-31, headY + 3, 5, '#f9a8d4'); nlCirc(31, headY + 3, 5, '#f9a8d4');
      } else if (h % 3 === 0) { // beard
        nctx.beginPath(); nctx.arc(0, headY + 9, 20, .15, Math.PI - .15); nctx.quadraticCurveTo(0, headY + 30, -19, headY + 12); nctx.closePath(); nctx.fillStyle = hair; nctx.fill();
      }
      var blink = ((t * 0.55 + phase) % 3.4) < 0.11;
      if (blink) { nctx.fillStyle = '#221610'; nctx.fillRect(-15, headY + 1, 9, 2.6); nctx.fillRect(6, headY + 1, 9, 2.6); }
      else {
        nlEll(-10.5, headY + 1, 3.4, 4.8, '#221610'); nlEll(10.5, headY + 1, 3.4, 4.8, '#221610');
        nlCirc(-9.4, headY - .8, 1.3, '#fff'); nlCirc(11.6, headY - .8, 1.3, '#fff');
        if (female) { nlLine(-15, headY - 3, -18, headY - 6, 2.4, '#221610'); nlLine(15, headY - 3, 18, headY - 6, 2.4, '#221610'); }
      }
      nctx.beginPath(); nctx.moveTo(-15, headY - 8); nctx.quadraticCurveTo(-10, headY - 11.5, -5, headY - 8);
      nctx.moveTo(5, headY - 8); nctx.quadraticCurveTo(10, headY - 11.5, 15, headY - 8);
      nctx.lineWidth = 2.6; nctx.strokeStyle = 'rgba(34,22,16,.85)'; nctx.stroke();
      nlEll(-17, headY + 10, 6, 4, 'rgba(244,114,182,.55)'); nlEll(17, headY + 10, 6, 4, 'rgba(244,114,182,.55)');
      var open = spot || crowned || role === 'singer' || state.energy >= 65;
      if (open) {
        nctx.beginPath(); nctx.ellipse(0, headY + 14, 7.5, 6.5, 0, 0, 6.29); nctx.fillStyle = '#7f1d2d'; nctx.fill();
        nctx.fillStyle = '#fff'; nctx.fillRect(-6, headY + 8.5, 12, 4);
        nlEll(0, headY + 18, 4, 2.6, '#fb7185');
      } else {
        nctx.beginPath(); nctx.arc(0, headY + 8, 9, .25, Math.PI - .25); nctx.lineWidth = 3.4;
        nctx.strokeStyle = female ? '#be123c' : '#8a3b2e'; nctx.stroke();
      }
    }
    // necklace / chain
    nctx.beginPath(); nctx.arc(0, shY - 12, 16, .35, Math.PI - .35); nctx.lineWidth = 3.4; nctx.strokeStyle = '#fbbf24'; nctx.stroke();
    nlCirc(0, shY + 5, 4.5, female ? '#e11d48' : '#fbbf24');
    if (crowned || role === 'throne') nlCrown(0, headY - 34, 1);
    nctx.restore();
    nlPos[d.viewer.name] = { x: x, y: feetY - bob * s, s: s };
    return { spot: spot, crowned: crowned };
  }
  function nlPalm(x, y, s, flip, col) {
    nctx.save(); nctx.translate(x, y); nctx.scale(flip * s, s);
    nctx.beginPath(); nctx.moveTo(0, 0); nctx.quadraticCurveTo(16, -120, 34, -215); nctx.lineWidth = 17; nctx.strokeStyle = col; nctx.lineCap = 'round'; nctx.stroke();
    for (var i = 0; i < 7; i++) {
      var a = -0.25 - i * 0.42;
      nctx.beginPath(); nctx.moveTo(34, -215);
      nctx.quadraticCurveTo(34 + Math.cos(a) * 78, -215 + Math.sin(a) * 78 - 26, 34 + Math.cos(a) * 138, -215 + Math.sin(a) * 118 + 34);
      nctx.lineWidth = 10; nctx.strokeStyle = col; nctx.stroke();
    }
    nlCirc(24, -206, 11, col); nlCirc(44, -200, 10, col);
    nctx.restore();
  }
  function nlSpeaker(x, y, t, beat) {
    nlRR(x - 52, y - 210, 104, 220, 14); nctx.fillStyle = '#17102a'; nctx.fill();
    nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(249,168,212,.5)'; nctx.stroke();
    [y - 160, y - 78].forEach(function (cy, i) {
      var r = (i ? 34 : 27) + beat * 4;
      nlCirc(x, cy, r + 9, '#2a1b47'); nlCirc(x, cy, r, '#0d0a1a');
      nctx.beginPath(); nctx.arc(x, cy, r - 5, 0, 6.29); nctx.lineWidth = 4; nctx.strokeStyle = i ? '#ec4899' : '#f97316'; nctx.stroke();
      nlCirc(x, cy, 10 + beat * 2, '#4c1d95');
    });
    for (var i = 0; i < 5; i++) nlCirc(x - 32 + i * 16, y - 24, 4.5, i / 5 < state.energy / 100 ? '#4ade80' : 'rgba(255,255,255,.2)');
  }

  // PASS-19 scene density (draw only): mini disco balls, neon signs,
  // club posters, streamers; foreground leaves + cocktail tables.
  function p19Back(t, accent) {
    // hanging streamers from the ceiling
    for (var s2 = 0; s2 < 8; s2++) {
      var sx = 52 + s2 * 132, len = 74 + (s2 % 3) * 30;
      nctx.save(); nctx.globalAlpha = 0.72; nctx.lineWidth = 5; nctx.lineCap = 'round';
      nctx.strokeStyle = ['#f472b6', '#fbbf24', '#2dd4bf', '#a78bfa'][s2 % 4]; nctx.beginPath();
      nctx.moveTo(sx, -4);
      nctx.bezierCurveTo(sx + Math.sin(t * 2.2 + s2 * 2) * 22, len * 0.36, sx - Math.sin(t * 1.9 + s2) * 22, len * 0.7, sx + Math.sin(t * 2.6 + s2 * 3) * 16, len);
      nctx.stroke(); nctx.restore();
      nlCirc(sx + Math.sin(t * 2.6 + s2 * 3) * 16, len + 7, 5.5, '#fde68a');
    }
    // mini disco balls flanking the big one
    [132, 900].forEach(function (mx, mi) {
      var my = 208 + Math.sin(t * 1.7 + mi * 3) * 7;
      nlLine(mx, 0, mx, my - 28, 3, 'rgba(255,255,255,.45)');
      nlCirc(mx, my, 28, '#c4b5fd');
      nctx.save(); nctx.beginPath(); nctx.arc(mx, my, 28, 0, 6.29); nctx.clip();
      for (var fy = -2; fy < 3; fy++) for (var fx = -2; fx < 3; fx++) {
        var sh = 0.5 + 0.5 * Math.sin(t * 3 + fx * 1.6 + fy * 2.3 + mi * 4);
        nctx.fillStyle = 'rgba(' + Math.round(170 + sh * 85) + ',' + Math.round(140 + sh * 80) + ',255,.92)';
        nctx.fillRect(mx + fx * 12 - 5, my + fy * 12 - 5, 10, 10); }
      nctx.restore();
      nctx.beginPath(); nctx.arc(mx, my, 28, 0, 6.29); nctx.lineWidth = 2.5; nctx.strokeStyle = 'rgba(255,255,255,.75)'; nctx.stroke();
      for (var sp = 0; sp < 6; sp++) { var sa = t * 1.4 + sp * 1.05 + mi * 3;
        nctx.save(); nctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * 3.4 + sp + mi));
        nlCirc(mx + Math.cos(sa) * 52, my + Math.sin(sa) * 34, 3, '#fff'); nctx.restore(); }
    });
    // neon heart (left) + neon note (right) on the side walls
    nctx.save(); nctx.shadowColor = '#ec4899'; nctx.shadowBlur = 20;
    nctx.strokeStyle = '#f9a8d4'; nctx.lineWidth = 6; nctx.beginPath();
    nctx.moveTo(74, 392); nctx.bezierCurveTo(28, 348, 44, 302, 74, 326); nctx.bezierCurveTo(104, 302, 120, 348, 74, 392); nctx.stroke();
    nctx.shadowColor = accent; nctx.fillStyle = '#fef3c7';
    nctx.font = '900 74px system-ui, sans-serif'; nctx.textAlign = 'center'; nctx.textBaseline = 'middle';
    nctx.fillText('♪', 958, 348 + Math.sin(t * 2.4) * 5); nctx.restore();
    // framed club posters on the pillars between alcoves
    [[348, 'SALSA', '#db2777', -0.05], [684, 'FIESTA', '#0d9488', 0.05]].forEach(function (po) {
      nctx.save(); nctx.translate(po[0], 292); nctx.rotate(po[3] + Math.sin(t * 1.3 + po[0]) * 0.012);
      nctx.fillStyle = 'rgba(0,0,0,.45)'; nlRR(-40, -54, 84, 116, 8); nctx.fill();
      nlRR(-44, -58, 84, 116, 8); nctx.fillStyle = '#fdf4ff'; nctx.fill();
      nctx.lineWidth = 4; nctx.strokeStyle = '#fbbf24'; nctx.stroke();
      nlRR(-44, -58, 84, 40, 8); nctx.fillStyle = po[2]; nctx.fill();
      nctx.fillStyle = '#fff'; nctx.font = '900 21px system-ui, sans-serif'; nctx.textAlign = 'center'; nctx.textBaseline = 'middle';
      nctx.fillText(po[1], -2, -37);
      nlCirc(-2, 4, 21, '#fbbf24'); nlCirc(-9, -3, 3.4, '#451a03'); nlCirc(5, -3, 3.4, '#451a03');
      nctx.strokeStyle = '#451a03'; nctx.lineWidth = 3; nctx.beginPath(); nctx.arc(-2, 5, 11, 0.25, Math.PI - 0.25); nctx.stroke();
      nctx.fillStyle = po[2]; nctx.font = '900 17px system-ui, sans-serif'; nctx.fillText('★ ★ ★', -2, 42);
      nctx.restore();
    });
  }
  function p19Front(t) {
    // tropical leaves framing the top corners
    [[-14, 1], [NLW + 14, -1]].forEach(function (cn, ci) {
      for (var lf = 0; lf < 6; lf++) {
        var ang = (0.32 + lf * 0.3) * cn[1], sway = Math.sin(t * 1.6 + lf * 1.4 + ci * 3) * 0.05;
        nctx.save(); nctx.translate(cn[0], -16 + lf * 12); nctx.rotate(ang + sway);
        nctx.beginPath(); nctx.ellipse(118, 0, 124, 25 - lf * 2, 0, 0, 6.29);
        nctx.fillStyle = lf % 2 ? 'rgba(6,78,59,.94)' : 'rgba(4,60,44,.96)'; nctx.fill();
        nlLine(8, 0, 228, 0, 4, 'rgba(52,211,153,.5)');
        nctx.restore();
      }
    });
    // light streak reflections along the floor's front edge
    for (var rs = 0; rs < 14; rs++) {
      var rx = 60 + rs * 72 + Math.sin(t * 2 + rs * 2.1) * 8;
      nctx.save(); nctx.globalAlpha = 0.16 + 0.13 * Math.abs(Math.sin(t * 2.8 + rs * 1.7));
      nctx.fillStyle = ['#f472b6', '#fbbf24', '#2dd4bf', '#a78bfa'][rs % 4];
      nlRR(rx, 962, 12, 42, 6); nctx.fill(); nctx.restore();
    }
    // cocktail tables with drinks, bottom corners
    [66, NLW - 66].forEach(function (tx, ti) {
      nlEll(tx, 994, 62, 14, 'rgba(0,0,0,.5)');
      nlLine(tx, 946, tx, 992, 9, '#1f2937'); nlEll(tx, 994, 34, 8, '#111827');
      nlEll(tx, 942, 66, 16, '#3b0a2e'); nlEll(tx, 938, 66, 15, '#701a3d');
      nctx.beginPath(); nctx.ellipse(tx, 938, 66, 15, 0, 0, 6.29); nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(251,191,36,.8)'; nctx.stroke();
      [[-30, '#fb7185'], [4, '#fbbf24'], [34, '#2dd4bf']].forEach(function (dr, di) {
        var dx = tx + dr[0], dy = 934 - (di % 2) * 5;
        nctx.beginPath(); nctx.moveTo(dx - 13, dy - 30); nctx.lineTo(dx + 13, dy - 30); nctx.lineTo(dx + 3, dy - 8); nctx.lineTo(dx - 3, dy - 8); nctx.closePath();
        nctx.fillStyle = dr[1]; nctx.fill(); nctx.strokeStyle = 'rgba(255,255,255,.8)'; nctx.lineWidth = 2; nctx.stroke();
        nlLine(dx, dy - 8, dx, dy + 3, 3.4, '#e5e7eb'); nlEll(dx, dy + 5, 10, 3.4, '#e5e7eb');
        nlLine(dx + 4, dy - 30, dx + 16, dy - 52, 3.4, '#f472b6'); nlCirc(dx - 11, dy - 34, 7, '#a3e635');
        if (di === 1) { nctx.beginPath(); nctx.moveTo(dx - 24, dy - 46); nctx.quadraticCurveTo(dx, dy - 72, dx + 24, dy - 46); nctx.closePath(); nctx.fillStyle = '#f59e0b'; nctx.fill(); }
      });
      var cg = nctx.createRadialGradient(tx, 918, 4, tx, 918, 74);
      cg.addColorStop(0, 'rgba(253,224,71,.34)'); cg.addColorStop(1, 'rgba(253,224,71,0)');
      nctx.fillStyle = cg; nctx.fillRect(tx - 74, 844, 148, 148);
      nlCirc(tx, 916 + Math.sin(t * 7 + ti * 4) * 1.6, 6, '#fde68a');
    });
  }

  function nlDraw(nowMs) {
    var t = nowMs / 1000;
    var sid = style().id, accent = NL_STYLE_COL[sid];
    var beat = Math.pow(Math.abs(Math.sin(t * 3.4)), 3);
    // event reactions (presentation only)
    if (state.crownings !== nlSeen.crown) { if (nlSeen.crown || state.crownings) nlConfetti(70, NLW / 2, 330); nlSeen.crown = state.crownings; }
    if (state.levelName !== nlSeen.level) { if (nlSeen.level) nlConfetti(50, NLW / 2, 240); nlSeen.level = state.levelName; }
    if (state.totalLikes !== nlSeen.likes) { for (var li = 0; li < 4; li++) nlParts.push({ k: 'heart', x: 140 + Math.random() * (NLW - 280), y: 880, vx: (Math.random() - .5) * 30, vy: -70 - Math.random() * 50, life: 1.8, t: 0, r: 13 + Math.random() * 9 }); nlSeen.likes = state.totalLikes; }
    if (state.spotlightName !== nlSeen.spot && state.spotlightName) nlConfetti(26, NLW / 2, 640);
    nlSeen.spot = state.spotlightName;
    var singerHot = els.singer.classList.contains('hot');
    if (singerHot && !nlSeen.singerHot) for (var ni = 0; ni < 10; ni++) nlParts.push({ k: 'note', x: 540 + Math.random() * 90, y: 330, vx: 24 + Math.random() * 40, vy: -55 - Math.random() * 45, life: 2.2, t: 0, r: 26 + Math.random() * 16, col: accent });
    nlSeen.singerHot = singerHot;
    if (Math.random() < 0.10 + state.energy / 900) nlParts.push({ k: 'note', x: 90 + Math.random() * (NLW - 180), y: 760 + Math.random() * 160, vx: (Math.random() - .5) * 26, vy: -42 - Math.random() * 40, life: 2.6, t: 0, r: 20 + Math.random() * 15, col: ['#f9a8d4', '#fde68a', '#67e8f9'][Math.floor(Math.random() * 3)] });

    // ---- club interior depth
    var g = nctx.createLinearGradient(0, 0, 0, NLH);
    g.addColorStop(0, '#3b0764'); g.addColorStop(.42, '#701a3d'); g.addColorStop(.62, '#4a044e'); g.addColorStop(1, '#1e1b4b');
    nctx.fillStyle = g; nctx.fillRect(0, 0, NLW, NLH);
    // arched alcoves with warm glow + bottle shelves
    [168, 516, 864].forEach(function (cx, ai) {
      nctx.beginPath(); nctx.moveTo(cx - 128, 520); nctx.lineTo(cx - 128, 250); nctx.arc(cx, 250, 128, Math.PI, 0); nctx.lineTo(cx + 128, 520); nctx.closePath();
      var ag = nctx.createLinearGradient(0, 120, 0, 520); ag.addColorStop(0, 'rgba(251,146,60,.34)'); ag.addColorStop(1, 'rgba(124,58,237,.14)');
      nctx.fillStyle = ag; nctx.fill(); nctx.lineWidth = 5; nctx.strokeStyle = 'rgba(253,224,71,.4)'; nctx.stroke();
      for (var sh = 0; sh < 3; sh++) {
        var sy = 330 + sh * 62;
        nctx.fillStyle = 'rgba(0,0,0,.4)'; nctx.fillRect(cx - 104, sy, 208, 7);
        for (var bo = 0; bo < 7; bo++) {
          var bx = cx - 92 + bo * 30, bh = 30 + ((bo * 13 + ai * 7 + sh * 5) % 16);
          nctx.fillStyle = ['rgba(45,212,191,.75)', 'rgba(251,191,36,.8)', 'rgba(244,114,182,.75)', 'rgba(96,165,250,.75)'][(bo + sh + ai) % 4];
          nlRR(bx, sy - bh, 15, bh, 4); nctx.fill(); nctx.fillRect(bx + 5, sy - bh - 9, 5, 10);
        }
      }
    });
    // wall panels + sconces
    for (var px = 0; px < 8; px++) { nctx.fillStyle = px % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.08)'; nctx.fillRect(px * 129, 0, 129, 545); }
    [58, 974].forEach(function (sx) {
      var sg = nctx.createRadialGradient(sx, 300, 4, sx, 300, 110); sg.addColorStop(0, 'rgba(253,224,71,.65)'); sg.addColorStop(1, 'rgba(253,224,71,0)');
      nctx.fillStyle = sg; nctx.fillRect(sx - 110, 190, 220, 220);
      nlCirc(sx, 300, 13, '#fde68a'); nctx.fillStyle = '#78350f'; nctx.fillRect(sx - 4, 312, 8, 42);
    });
    // string lights
    for (var row = 0; row < 2; row++) {
      var y0 = 34 + row * 52;
      nctx.beginPath(); nctx.moveTo(-10, y0);
      for (var seg = 0; seg < 4; seg++) nctx.quadraticCurveTo(129 + seg * 258, y0 + 64, 258 + seg * 258, y0);
      nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(0,0,0,.55)'; nctx.stroke();
      for (var bi = 0; bi < 28; bi++) {
        var bx2 = 18 + bi * 37, sag = Math.sin((bx2 % 258) / 258 * Math.PI) * 32;
        var cols = ['#fbbf24', '#f472b6', '#2dd4bf', '#fb923c', '#a78bfa'];
        var tw = 0.65 + 0.35 * Math.sin(t * 3 + bi * 1.7 + row);
        nctx.globalAlpha = tw; nlCirc(bx2, y0 + sag + 9, 7, cols[(bi + row) % 5]); nctx.globalAlpha = 1;
        nlCirc(bx2 - 2, y0 + sag + 6, 2.2, '#fff');
      }
    }
    p19Back(t, accent); // PASS-19
    // neon sign
    nctx.save(); nctx.textAlign = 'center'; nctx.textBaseline = 'middle';
    nctx.font = '900 54px system-ui, sans-serif';
    nctx.shadowColor = '#ec4899'; nctx.shadowBlur = 26 + beat * 14;
    nctx.fillStyle = '#fdf2f8'; nctx.fillText('✦ LA NOCHE ✦', NLW / 2, 138);
    nctx.shadowBlur = 0; nctx.font = '800 24px system-ui, sans-serif'; nctx.fillStyle = accent;
    nctx.fillText(style().emoji + ' ' + style().name.toUpperCase() + ' · “' + songName() + '”', NLW / 2, 178);
    nctx.restore();
    // disco ball + beams
    var dbx = NLW / 2, dby = 262;
    nlLine(dbx, 0, dbx, dby - 54, 4, 'rgba(255,255,255,.5)');
    nctx.save(); nctx.globalCompositeOperation = 'lighter';
    for (var beam = 0; beam < 6; beam++) {
      var ba = t * 0.55 + beam * Math.PI / 3;
      var tx = dbx + Math.cos(ba) * 560, ty = 700 + Math.sin(ba) * 240;
      nctx.beginPath(); nctx.moveTo(dbx, dby); nctx.lineTo(tx - 42, ty); nctx.lineTo(tx + 42, ty); nctx.closePath();
      nctx.fillStyle = ['rgba(236,72,153,.13)', 'rgba(249,115,22,.12)', 'rgba(124,58,237,.14)'][beam % 3]; nctx.fill();
    }
    nctx.restore();
    nlCirc(dbx, dby, 54, '#c4b5fd');
    nctx.save(); nctx.beginPath(); nctx.arc(dbx, dby, 54, 0, 6.29); nctx.clip();
    for (var fy = -4; fy < 5; fy++) for (var fx = -4; fx < 5; fx++) {
      var shade = 0.5 + 0.5 * Math.sin(t * 2.4 + fx * 1.3 + fy * 2.1);
      nctx.fillStyle = 'rgba(' + Math.round(150 + shade * 105) + ',' + Math.round(130 + shade * 90) + ',255,.9)';
      nctx.fillRect(dbx + fx * 13 - 6, dby + fy * 13 - 6, 11, 11);
    }
    var dg = nctx.createRadialGradient(dbx - 18, dby - 20, 4, dbx, dby, 58);
    dg.addColorStop(0, 'rgba(255,255,255,.75)'); dg.addColorStop(.45, 'rgba(255,255,255,0)'); dg.addColorStop(1, 'rgba(30,10,60,.45)');
    nctx.fillStyle = dg; nctx.fillRect(dbx - 54, dby - 54, 108, 108); nctx.restore();
    nctx.beginPath(); nctx.arc(dbx, dby, 54, 0, 6.29); nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(255,255,255,.7)'; nctx.stroke();
    for (var sp = 0; sp < 16; sp++) {
      var sa = t * 0.8 + sp * 2.4, sr = 90 + (sp % 5) * 52;
      nctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 3 + sp));
      nlCirc(dbx + Math.cos(sa) * sr, dby + Math.sin(sa) * sr * 0.55, 3.2, '#fff'); nctx.globalAlpha = 1;
    }
    // palms framing
    nlPalm(6, 560, 1.05, 1, 'rgba(6,40,34,.92)');
    nlPalm(NLW - 6, 560, 1.05, -1, 'rgba(6,40,34,.92)');
    nlSpeaker(88, 548, t, beat); nlSpeaker(NLW - 88, 548, t, beat);
    // ---- stage platform
    nctx.beginPath(); nctx.moveTo(120, 548); nctx.lineTo(912, 548); nctx.lineTo(952, 612); nctx.lineTo(80, 612); nctx.closePath();
    var stg = nctx.createLinearGradient(0, 548, 0, 612); stg.addColorStop(0, '#7c2d5e'); stg.addColorStop(1, '#3b0a2e');
    nctx.fillStyle = stg; nctx.fill();
    nctx.beginPath(); nctx.moveTo(120, 548); nctx.lineTo(912, 548); nctx.lineTo(952, 612); nctx.lineTo(80, 612); nctx.closePath();
    nctx.save(); nctx.clip();
    for (var sb = 0; sb < 22; sb++) nlCirc(104 + sb * 40, 584, 7, sb % 2 ? accent : '#fde68a');
    nctx.fillStyle = 'rgba(255,255,255,.14)'; nctx.fillRect(80, 548, 872, 8); nctx.restore();
    nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(253,224,71,.55)'; nctx.stroke();
    // DJ booth + DJ
    var djHot = els.dj.classList.contains('hot');
    if (djHot) { var jg = nctx.createRadialGradient(300, 420, 10, 300, 420, 190); jg.addColorStop(0, 'rgba(250,204,21,.5)'); jg.addColorStop(1, 'rgba(250,204,21,0)'); nctx.fillStyle = jg; nctx.fillRect(110, 230, 380, 380); }
    nlDancer(300, 540, 1.18, { viewer: { name: 'DJ Noche', photoUrl: '' } }, t, 1.3, 'dj');
    nlRR(196, 452, 208, 100, 16); nctx.fillStyle = '#1c1033'; nctx.fill();
    nctx.lineWidth = 3; nctx.strokeStyle = djHot ? '#facc15' : 'rgba(236,72,153,.8)'; nctx.stroke();
    [248, 352].forEach(function (tx2) {
      nlCirc(tx2, 486, 34, '#0d0a1a'); nctx.beginPath(); nctx.arc(tx2, 486, 34, 0, 6.29); nctx.lineWidth = 3; nctx.strokeStyle = '#a78bfa'; nctx.stroke();
      nlLine(tx2, 486, tx2 + Math.cos(t * 5) * 28, 486 + Math.sin(t * 5) * 28, 4, '#f472b6');
      nlCirc(tx2, 486, 8, '#fbbf24');
    });
    for (var lv = 0; lv < 6; lv++) { var lh = 8 + Math.abs(Math.sin(t * 6 + lv * 1.4)) * 22; nctx.fillStyle = lv < 4 ? '#4ade80' : '#f87171'; nctx.fillRect(282 + lv * 7, 516 - lh, 5, lh); }
    nctx.font = '900 25px system-ui, sans-serif'; nctx.textAlign = 'center'; nctx.fillStyle = '#f9a8d4';
    nctx.fillText('DJ NOCHE', 300, 538);
    // singer + mic stand
    if (singerHot) {
      nctx.save(); nctx.globalCompositeOperation = 'lighter';
      nctx.beginPath(); nctx.moveTo(dbx, dby + 40); nctx.lineTo(452, 560); nctx.lineTo(612, 560); nctx.closePath();
      nctx.fillStyle = 'rgba(253,224,71,.22)'; nctx.fill(); nctx.restore();
    }
    nlDancer(532, 552, 1.28, { viewer: { name: 'La Cantante', photoUrl: '' } }, t, 4.1, 'singer');
    nlLine(578, 552, 566, 372, 6, '#1f2937');
    nlLine(556, 552, 578, 552, 7, '#1f2937'); nlLine(578, 552, 600, 552, 7, '#1f2937');
    nctx.save(); nctx.translate(564, 362); nctx.rotate(-0.5);
    nlRR(-11, -34, 22, 40, 11); nctx.fillStyle = '#374151'; nctx.fill();
    for (var mg = 0; mg < 4; mg++) nlLine(-10, -26 + mg * 8, 10, -26 + mg * 8, 2.5, '#9ca3af');
    nctx.restore();
    nlPill(532, 560, '🎤 La Cantante', singerHot);
    // throne + crowned dancer (or waiting crown)
    var thx = 812;
    nctx.beginPath(); nctx.moveTo(thx - 78, 552); nctx.lineTo(thx - 78, 372); nctx.quadraticCurveTo(thx, 300, thx + 78, 372); nctx.lineTo(thx + 78, 552); nctx.closePath();
    var thg = nctx.createLinearGradient(0, 310, 0, 552); thg.addColorStop(0, '#991b1b'); thg.addColorStop(1, '#450a0a');
    nctx.fillStyle = thg; nctx.fill(); nctx.lineWidth = 7; nctx.strokeStyle = '#b45309'; nctx.stroke();
    nctx.beginPath(); nctx.moveTo(thx - 58, 552); nctx.lineTo(thx - 58, 388); nctx.quadraticCurveTo(thx, 332, thx + 58, 388); nctx.lineTo(thx + 58, 552); nctx.closePath();
    nctx.lineWidth = 3; nctx.strokeStyle = 'rgba(251,191,36,.65)'; nctx.stroke();
    for (var tu = 0; tu < 12; tu++) nlCirc(thx - 38 + (tu % 3) * 38, 400 + Math.floor(tu / 3) * 42, 5, 'rgba(251,191,36,.8)');
    nlCirc(thx, 330, 17, '#fbbf24'); nlCirc(thx, 330, 8, '#e11d48');
    nlRR(thx - 92, 500, 34, 52, 12); nctx.fillStyle = '#7f1d1d'; nctx.fill(); nctx.lineWidth = 4; nctx.strokeStyle = '#b45309'; nctx.stroke();
    nlRR(thx + 58, 500, 34, 52, 12); nctx.fillStyle = '#7f1d1d'; nctx.fill(); nctx.stroke();
    if (state.king) {
      var kd = state.dancers[state.king.name] || { viewer: { name: state.king.name, photoUrl: '' }, points: state.king.points };
      nlDancer(thx, 556, 1.22, kd, t, 2.2, 'throne');
      nlPill(thx, 564, '👑 ' + state.king.name, true);
    } else {
      nlEll(thx, 512, 52, 20, '#7c3aed'); nlEll(thx, 502, 46, 17, '#8b5cf6');
      nlCrown(thx, 486 + Math.sin(t * 2) * 4, 1.25);
      nlPill(thx, 564, '👑 awaiting crowning', false);
    }
    // ---- LED dance floor (perspective tiles)
    var floorTop = 612, rowsY = [612, 664, 724, 794, 874, 1008];
    var tileCols = ['#db2777', '#7c3aed', '#f97316', '#0d9488', '#2563eb', '#c026d3'];
    for (var r2 = 0; r2 < rowsY.length - 1; r2++) {
      var yA = rowsY[r2], yB = rowsY[r2 + 1];
      var insetA = 120 - r2 * 26, insetB = 120 - (r2 + 1) * 26;
      for (var c2 = 0; c2 < 8; c2++) {
        var xa = insetA + c2 * (NLW - insetA * 2) / 8, xb = insetA + (c2 + 1) * (NLW - insetA * 2) / 8;
        var xc = insetB + c2 * (NLW - insetB * 2) / 8, xd = insetB + (c2 + 1) * (NLW - insetB * 2) / 8;
        nctx.beginPath(); nctx.moveTo(xa, yA); nctx.lineTo(xb, yA); nctx.lineTo(xd, yB); nctx.lineTo(xc, yB); nctx.closePath();
        var lit = ((c2 + r2 + Math.floor(t * 2.2)) % 3 === 0);
        nctx.globalAlpha = lit ? 0.55 + state.energy / 220 : 0.3;
        nctx.fillStyle = tileCols[(c2 + r2 * 2) % tileCols.length]; nctx.fill(); nctx.globalAlpha = 1;
        nctx.lineWidth = 2; nctx.strokeStyle = 'rgba(10,4,24,.65)'; nctx.stroke();
      }
    }
    var fg = nctx.createLinearGradient(0, floorTop, 0, NLH);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,.38)');
    nctx.fillStyle = fg; nctx.fillRect(0, floorTop, NLW, NLH - floorTop);
    // ---- dancers in depth rows
    var shown = state.dancerOrder.slice(0, Math.min(SETTINGS.dancerCap, 18));
    shown.sort(function (a2, b2) { return (state.dancers[a2].ai ? 0 : 1) - (state.dancers[b2].ai ? 0 : 1); });
    var rowFeet = [728, 842, 950], rowScale = [0.78, 0.95, 1.12];
    var frontN = Math.min(6, Math.ceil(shown.length * 0.42));
    var midN = Math.min(6, Math.ceil((shown.length - frontN) / 2));
    var rowCounts = [shown.length - frontN - midN, midN, frontN];
    var drawList = [], seenI = 0;
    rowCounts.forEach(function (countInRow, row) {
      for (var colI = 0; colI < countInRow; colI++) {
        var spread = countInRow > 1 ? (colI / (countInRow - 1) - 0.5) * (NLW - 270 + row * 36) : 0;
        drawList.push({ n: shown[seenI], x: NLW / 2 + spread + (row % 2 ? 22 : -12), y: rowFeet[row], s: rowScale[row], row: row, i: seenI });
        seenI++;
      }
    });
    // spotlight cone behind dancers
    var spotName = (state.spotlightName && Date.now() < state.spotlightUntil) ? state.spotlightName : null;
    drawList.forEach(function (it) {
      var d = state.dancers[it.n];
      if (spotName === it.n) {
        nctx.save(); nctx.globalCompositeOperation = 'lighter';
        nctx.beginPath(); nctx.moveTo(dbx, dby + 30); nctx.lineTo(it.x - 92 * it.s, it.y + 16); nctx.lineTo(it.x + 92 * it.s, it.y + 16); nctx.closePath();
        nctx.fillStyle = 'rgba(255,255,255,.20)'; nctx.fill(); nctx.restore();
        nlEll(it.x, it.y + 10, 86 * it.s, 20 * it.s, 'rgba(255,255,255,.28)');
      }
      nlDancer(it.x, it.y, it.s, d, t, it.i * 1.37, null);
    });
    drawList.forEach(function (it) {
      var d = state.dancers[it.n];
      var isKing = state.king && state.king.name === it.n;
      nlPill(it.x, it.y + 10, (isKing ? '👑 ' : '') + it.n.replace(' 🤖', ''), isKing, d.ai ? 'house' : d.points + ' pts');
    });
    if (!shown.length) {
      nctx.font = '800 34px system-ui, sans-serif'; nctx.textAlign = 'center'; nctx.fillStyle = '#fff';
      nctx.fillText('The floor is empty — comment to dance!', NLW / 2, 820);
    }
    // foreground silhouettes: raised hands at frame bottom corners
    nctx.fillStyle = 'rgba(8,2,18,.88)';
    [[-10, 1016], [1042, 1016]].forEach(function (hp, hi) {
      var wave = Math.sin(t * 3.2 + hi * 1.9) * 16;
      nctx.beginPath(); nctx.ellipse(hp[0], hp[1] + 30, 44, 54, 0, 0, 6.29); nctx.fill();
      nlLine(hp[0] + 24, hp[1] - 4, hp[0] + 44 + wave, hp[1] - 92, 22, 'rgba(8,2,18,.88)');
      nlCirc(hp[0] + 46 + wave, hp[1] - 99, 15, 'rgba(8,2,18,.88)');
    });
    p19Front(t); // PASS-19
    // ---- particles
    var dt = 1 / 60;
    nlParts = nlParts.filter(function (p) { return p.t < p.life; });
    nlParts.forEach(function (p) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      var alpha = Math.max(0, 1 - p.t / p.life);
      nctx.save(); nctx.globalAlpha = alpha;
      if (p.k === 'conf') {
        p.vy += 130 * dt; p.rot += p.vr * dt;
        nctx.translate(p.x, p.y); nctx.rotate(p.rot); nctx.fillStyle = p.col; nctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else if (p.k === 'note') {
        p.x += Math.sin(t * 3 + p.y * 0.02) * 0.7;
        nctx.font = '900 ' + p.r + 'px system-ui, sans-serif'; nctx.textAlign = 'center'; nctx.fillStyle = p.col;
        nctx.fillText(p.r > 30 ? '♫' : '♪', p.x, p.y);
      } else if (p.k === 'heart') {
        nctx.translate(p.x, p.y); nctx.scale(p.r / 16, p.r / 16); nctx.fillStyle = '#fb7185';
        nctx.beginPath(); nctx.moveTo(0, 12); nctx.bezierCurveTo(-20, -4, -11, -18, 0, -8); nctx.bezierCurveTo(11, -18, 20, -4, 0, 12); nctx.fill();
      }
      nctx.restore();
    });
    if (nlParts.length > 420) nlParts.splice(0, nlParts.length - 420);
    requestAnimationFrame(nlDraw);
  }
  requestAnimationFrame(nlDraw);

  // ------------------------------------------------------------ boot
  SETTINGS.aiDancers.forEach(function (name) {
    ensureDancer({ viewer: { name: name, photoUrl: '' } }, { ai: true });
  });
  renderAll();
  feed.push({ viewer: null, text: '💃 Bienvenidos a la Noche Latina! Comment to dance, vote bachata / salsa / merengue / reggaeton!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'salsa please!' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'bachata!' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'salsa salsa' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'reggaeton' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 75 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 10 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 199 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 999 }, delayMs: 700 },
    { event: { type: 'share', viewer: { name: 'Zoe', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Luna', photoUrl: '' }, text: 'merengue next!' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 50 }, delayMs: 700 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        phase: state.phase, songNumber: state.songNumber,
        style: style().id, song: songName(),
        energy: Math.round(state.energy * 10) / 10, level: state.levelName,
        dancers: state.dancerOrder.length, realDancers: realDancers().length,
        votes: { bachata: state.votes.bachata || 0, reggaeton: state.votes.reggaeton || 0,
                 salsa: state.votes.salsa || 0, merengue: state.votes.merengue || 0 },
        king: state.king, crownings: state.crownings,
        topContributor: topContributor(),
        spotlight: state.spotlightName,
        momentsFired: { small: state.momentsFired.small, medium: state.momentsFired.medium, large: state.momentsFired.large },
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, doorJoins: state.doorJoins,
        points: (function () { var o = {}; realDancers().forEach(function (n) {
          o[n] = state.dancers[n].points; }); return o; })(),
        ritmo: D.ritmo, dales: D.dales, blowouts: D.blowouts,
        blowoutActive: Date.now() < D.blowoutUntil,
        lucesVotes: D.lucesVotes, tamborVotes: D.tamborVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        apagons: D.apagons, apagonActive: Date.now() < D.hazardUntil,
        vela: D.vela ? D.vela.count : null,
        velaWins: D.velaWins, apagonWins: D.apagonWins,
        apagonInMs: Math.max(0, D.nextApagonAt - Date.now()),
        topApagonCaller: (function () { var t = topOf(D.apagonCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        fuego: D.fuego ? D.fuego.count : null,
        fuegoWins: D.fuegoWins, fuegoUsed: D.fuegoUsed,
        rosasPending: D.rosasPending, rosasClaimed: D.rosasClaimed, giftsSeen: D.giftsSeen,
        shield: D.shield, shieldedPenalties: D.shieldedPenalties,
        crew: (function () { var o = {}; for (var n in D.crew)
          o[n] = { xp: D.crew[n].xp, rank: D.crew[n].rank, rankName: RANK_NAMES[D.crew[n].rank] }; return o; })(),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      state = freshState();
      resetDepthAll();
      cooldowns.reset();
      els.crowning.classList.add('hidden');
      els.banner.classList.add('hidden');
      els.king.classList.remove('hot');
      els.king.querySelector('.nl-performer-name').textContent = 'King/Queen — awaiting crowning';
      store.clear();
      SETTINGS.aiDancers.forEach(function (name) {
        ensureDancer({ viewer: { name: name, photoUrl: '' } }, { ai: true });
      });
      renderAll();
    }
  });
})();

/* ===== PASS-2 JUICE LAYER (presentation only — scoring/mechanics untouched) ===== */
(function(){
'use strict';
var CFG={"scene": "nl-club-wrap", "canvas": "nl-canvas", "feed": "nl-feed", "lb": "nl-leaderboard", "cta": "nl-cta", "a": "#f472b6", "b": "#fbbf24", "glyphs": ["🎵", "💃", "✨", "🪩"], "faces": ["😍", "🥵", "👑"], "prompt": "💬 Comment to dance · vote salsa / bachata / merengue!", "attract": ["1️⃣ Comment anything — you're on the floor!", "2️⃣ Vote the next style: salsa · bachata · merengue · reggaetón", "3️⃣ 🎁 Big gift = singer + crowned King/Queen!"], "fl": {"comment": "💃 dances!", "giftS": "🔦 spotlight!", "giftM": "🎧 DJ shout-out!", "giftL": "🎤 SINGER + CROWN!", "like": "❤️ energy!", "share": "🔁 +5% energy!", "follow": "➕ glowing outfit!"}, "base": 523, "wave": "sine", "gentle": 0,hero:function(s){return [Math.round(s.energy)+'%','🔥 DANCE ENERGY · '+s.level];},tension:function(s){var v=Object.keys(s.votes).map(function(k){return [k,s.votes[k]];}).sort(function(x,y){return y[1]-x[1];}); if(v[0][1]>0&&v[0][1]-v[1][1]<=1) return '🗳️ Style vote tied — '+v[0][0]+' vs '+v[1][0]+'!'; if(s.energy>=85) return '🔥 Floor is ON FIRE!'; if(s.energy<=20) return '🥶 Energy dying — tap those likes!'; return '';},recapKey:function(s){return 'c'+s.crownings;},recap:function(s){return '👑 Crowned on the floor! Song #'+s.songNumber+' · '+s.dancers+' dancers';}};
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
  // club back wall: arches, neon, palms
  R(320,1435,745,220,12,'rgba(46,16,101,.88)');
  for(var i=0;i<3;i++){var ax=420+i*230;E(ax,1545,82,105,'rgba(131,24,67,.85)');E(ax,1545,62,86,'rgba(30,27,75,.9)');}
  palm(365,1655,1); palm(1020,1655,1);
  discoBall(700,1505,42,t);
  // checkered dancefloor
  for(var r=0;r<5;r++)for(var c=0;c<12;c++){R(c*92+(r%2)*20,1655+r*47,90,45,0,(r+c)%2?'rgba(219,39,119,.42)':'rgba(76,29,149,.55)');}
  E(700,1760,300,60,'rgba(244,114,182,.20)');
  dancer(560,1818,1.02,'#ec4899',t); dancer(720,1832,.9,'#f59e0b',t+2); dancer(875,1812,.95,'#14b8a6',t+4);
  stringLights(330,1448,1055,1448,12,t,['#f472b6','#fbbf24','#22d3ee','#fef3c7']);
  djBooth(430,1795,.85);
  sign(185,1621,310,66,'💃 LA NOCHE','#831843','#fbcfe8'); // PASS-22 clear-zone sign, drawn last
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
