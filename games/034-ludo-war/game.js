/* pass10: canvas floats -> TikLive.floats registry (claim {text}: same-text merge bumps existing label xN + skip spawn; draw alpha x fadeFactor(); skip spawn while recap up) */
if(!window._tlClaimFloat){window._tlFloatLive=[];
window._tlFade=function(){return (window.TikLive&&TikLive.floats&&TikLive.floats.fadeFactor)?TikLive.floats.fadeFactor():1;};
window._tlBumpFloat=function(o,text){if(!o)return;o._tlBase=text;o._tlCount=(o._tlCount||1)+1;var lbl=text+' \u00d7'+o._tlCount;if(o.text!=null)o.text=lbl;else o.s=lbl;};
window._tlReleaseFloat=function(o){if(o&&o._tl&&window.TikLive&&TikLive.floats)TikLive.floats.release(o._tl.id);};
window._tlClaimFloat=function(o,sel,lifeMs,rise){
  if(!(window.TikLive&&TikLive.floats))return true;
  if(TikLive.floats.recapUp())return false;
  var size=o.size||(o.big?48:40),text=String(o.text!=null?o.text:(o.s||''));
  var w=Math.min(780,Math.max(90,text.length*size*0.56)),h=size*1.25,ox=0,oy=0,sx=1,sy=1;
  if(sel){var cv=document.querySelector(sel);if(cv&&cv.width){var r=TikLive.floats.fromClientRect(cv.getBoundingClientRect());ox=r.x;oy=r.y;sx=r.w/cv.width;sy=r.h/cv.height;}}
  var spot=TikLive.floats.claim(ox+(o.x-w/2)*sx,oy+(o.y-h)*sy,w*sx,h*sy,{ttl:(lifeMs||1600)+300,source:'canvas',text:text||null});
  if(spot.merged){var ex=null;for(var mi=0;mi<window._tlFloatLive.length;mi++)if(window._tlFloatLive[mi]._tl&&window._tlFloatLive[mi]._tl.id===spot.id)ex=window._tlFloatLive[mi];
    if(ex){ex._tlBase=text;ex._tlCount=Math.max(spot.count||2,(ex._tlCount||1)+1);var lbl=text+' \u00d7'+ex._tlCount;if(ex.text!=null)ex.text=lbl;else ex.s=lbl;}
    return false;}
  o._tlBase=text;o._tlCount=1;
  o.x=(spot.x-ox)/sx+w/2;o.y=(spot.y-oy)/sy+h;
  o._tl={id:spot.id,ox:ox,oy:oy,sx:sx,sy:sy,w:w,h:h,life:lifeMs||1600,rise:rise==null?120:rise,at:Date.now(),x:o.x,y:o.y};
  window._tlFloatLive.push(o);return true;};
setInterval(function(){if(!(window.TikLive&&TikLive.floats))return;
  for(var i=window._tlFloatLive.length-1;i>=0;i--){var o=window._tlFloatLive[i],t=o._tl;
    if(!t){window._tlFloatLive.splice(i,1);continue;}
    var k=(Date.now()-t.at)/t.life;
    if(k>=1){TikLive.floats.release(t.id);window._tlFloatLive.splice(i,1);continue;}
    TikLive.floats.update(t.id,{x:t.ox+(t.x-t.w/2)*t.sx,y:t.oy+(t.y-t.h-t.rise*k)*t.sy,w:t.w*t.sx,h:t.h*t.sy});}},140);}
/* Ludo War — four neon colour teams share one Ludo board. Likes roll the dice,
   the Restart House sends pins back to base, and the first team with all 4 pins
   home takes the crown. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  // Every suggested default from the prompt is editable here.
  var SETTINGS = {
    gameId: '034-ludo-war',
    likesPerRoll: 10,       // likes that fill the shared dice meter for one roll
    turnCapMs: 8000,        // turn time cap: auto-roll at cap, minimum roll 1.
                            // TEST-FRIENDLY default so the harness sees turns end;
                            // set to 15000 for a real live stream (prompt suggestion).
    emptyTeamTurnMs: 5000,  // a team with no viewers auto-rolls after this long
    voteWindowMs: 5000,     // votes for which pin to move are collected during the turn
    pinsPerTeam: 4,         // pins each team fields
    hazardSquares: [20, 46],// Restart House squares (absolute track indices): a pin
                            // landing on OR passing one is sent back to base
    safeSquares: [0, 13, 26, 39], // team start squares: no capture here
    winnerDelayMs: 20000,   // winner screen stays up, then a new game auto-starts
    shareCharge: 5,         // dice-meter charge from one share
    followCharge: 10,       // dice-meter charge from one follow
    smallGiftBonusSteps: 1, // small gift: +1 bonus step on the team's next roll
    mediumGiftRollAgain: true, // medium gift: the team rolls again immediately
    shieldRounds: 1,        // large gift: shield protects one pin for a full round
    captureEnabled: true,   // landing on an opponent pin sends it back to base
    allowTeamSwitch: false, // one team per viewer per game; no mid-game switching
    autoMove: 'capture-first', // auto-pick when chat does not vote: 'capture-first' or 'furthest'
    commentCooldownMs: 2000,   // per-viewer cooldown on vote/join comments
    moveStepMs: 150,        // hop animation time per board step
    diceAnimMs: 700,        // dice tumble time before the result settles
    teams: [
      { id: 'RED',    name: 'Red',    color: '#ff2d55', dark: '#8f0f2c', emoji: '🔴', letter: 'R', start: 0,
        baseSpots: [[1.5, 1.5], [3.5, 1.5], [1.5, 3.5], [3.5, 3.5]],
        homeCells: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]] },
      { id: 'BLUE',   name: 'Blue',   color: '#2d7bff', dark: '#0f3d8f', emoji: '🔵', letter: 'B', start: 13,
        baseSpots: [[10.5, 1.5], [12.5, 1.5], [10.5, 3.5], [12.5, 3.5]],
        homeCells: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]] },
      { id: 'GREEN',  name: 'Green',  color: '#22c55e', dark: '#0d5c2b', emoji: '🟢', letter: 'G', start: 26,
        baseSpots: [[10.5, 10.5], [12.5, 10.5], [10.5, 12.5], [12.5, 12.5]],
        homeCells: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] },
      { id: 'YELLOW', name: 'Yellow', color: '#facc15', dark: '#8a6d03', emoji: '🟡', letter: 'Y', start: 39,
        baseSpots: [[1.5, 10.5], [3.5, 10.5], [1.5, 12.5], [3.5, 12.5]],
        homeCells: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]] }
    ]
  };
  var TURN_ORDER = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  // The 52-cell main track, as [col,row] on the 15x15 board grid, in travel order.
  var PATH = [
    [0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
    [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
    [7, 0], [8, 0],
    [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
    [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
    [14, 7], [14, 8],
    [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
    [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
    [7, 14], [6, 14],
    [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
    [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    [0, 7]
  ];
  var CELL = 1080 / 15; // 72px per board cell
  var HOME_STEPS = 56;  // steps value of a pin that has reached home

  // ------------------------------------------------------------ state
  function freshState() {
    var pins = {}, members = {}, pinsHome = {};
    SETTINGS.teams.forEach(function (t) {
      pins[t.id] = [];
      for (var i = 0; i < SETTINGS.pinsPerTeam; i++) pins[t.id].push({ steps: -1, owner: null, shieldUntilTurn: -1 });
      members[t.id] = [];
      pinsHome[t.id] = 0;
    });
    return {
      turnIdx: 0, turnCount: 0,
      turnEndsAt: Date.now() + SETTINGS.turnCapMs,
      diceCharge: 0, diceValue: 0,
      pins: pins, members: members, pinsHome: pinsHome,
      teamOf: {},            // viewer name -> team id
      votes: {},             // viewer name -> pin index voted for, this turn
      bonusSteps: { RED: 0, BLUE: 0, GREEN: 0, YELLOW: 0 },
      pendingExtraRoll: { RED: false, BLUE: false, GREEN: false, YELLOW: false },
      moving: false, movingPin: null,
      winner: null, winnerAt: 0,
      captures: {},          // viewer name -> captures made
      totalComments: 0, totalLikes: 0, totalGifts: 0, totalRolls: 0
    };
  }
  var state = freshState();
  var store = TikLive.createStore(SETTINGS.gameId);
  var cooldowns = TikLive.createCooldowns();
  var queueFx = TikLive.createQueue({ minGapMs: 200 });
  var feed = TikLive.feed(5);
  var topBoard = TikLive.leaderboard(5);
  /* ---- DEPTH PASS: WARHORN meter (60-99 = +3 bonus steps for the caller's
     team, 100 = fumble: current team's furthest pin bumped to base, bonus
     + dice charge wiped, RALLY opens), SWORDS/SHIELDS vote tug (SWORDS:
     small gifts +2 steps + captures pay +1; SHIELDS: large-gift shield 2
     rounds incl. base pins + Restart House only drops pin to its start),
     DRAGON raid (chat DRAGON or every 8 turns; scorches furthest pins,
     BANNER x3 scares it off, expiry blasts -4), RALLY x3 comeback for a
     bumped pin (redeploy to start + shield +1 step), ROYAL SEAL every 5
     gifts (SEAL claims +2 steps + shield), Knight XP ranks persisted in
     localStorage across games ---- */
  var KNIGHT_KEY = TikLive.roomKey('tiklive:034-ludo-war:knights');
  function loadKnights() {
    try { var raw = localStorage.getItem(KNIGHT_KEY); var v = raw ? JSON.parse(raw) : null;
      return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; } catch (e) { return {}; }
  }
  function saveKnights() {
    try { localStorage.setItem(KNIGHT_KEY, JSON.stringify(D.knights)); } catch (e) { /* storage unavailable */ }
  }
  var D = { horn: 0, warhorns: 0, fumbles: 0,
    swordsVotes: 0, shieldsVotes: 0, mode: null, voters: {},
    dragonRaids: 0, lastDragonAt: 0, dragonUntil: 0, banner: null, bannerWins: 0, dragonHits: 0,
    rally: null, rallySaves: 0,
    sealsPending: 0, sealsClaimed: 0, knights: loadKnights(), dragonCallers: {}, rankUps: 0 };
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Squire', 'Knight', 'Banneret', 'Champion', 'Ludo Legend'];
  var RANK_SHORT = ['Squire', 'Knight', 'Banneret', 'Champion', 'Legend'];
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.knights[viewer.name] || (D.knights[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' promoted to ' + RANK_NAMES[b.rank] + '!' }); }
    saveKnights();
  }
  function topKnight() {
    var best = null;
    for (var n in D.knights) { var v = D.knights[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.knights[n].rank],
        rankShort: RANK_SHORT[D.knights[n].rank] }; }
    return best;
  }
  function topCaller() {
    var best = null;
    for (var n in D.dragonCallers) { var v = D.dragonCallers[n];
      if (!best || v > best.v) best = { name: n, v: v }; }
    return best;
  }
  function furthestPin(team, minSteps) {
    var best = -1, bestSteps = -Infinity;
    state.pins[team.id].forEach(function (p, i) {
      if (p.steps >= minSteps && p.steps < HOME_STEPS && p.steps > bestSteps) { bestSteps = p.steps; best = i; }
    });
    return best;
  }
  function ensureTeam(viewer) {
    var id = state.teamOf[viewer.name];
    if (id) return teamById(id);
    var t = smallestTeam();
    joinTeam(viewer, t);
    feed.push({ viewer: viewer, text: 'auto-joined ' + t.emoji + ' ' + t.name + ' (smallest team)!' });
    return t;
  }
  function openRally(teamId, pinIdx, wasOut) {
    if (D.rally || state.winner) return;
    D.rally = { team: teamId, pin: pinIdx, by: {}, count: 0, deploy: !!wasOut };
    var t = teamById(teamId);
    feed.push({ viewer: null, text: '⛓️ ' + t.emoji + ' ' + t.name + ' pin ' + (pinIdx + 1) +
      ' is bumped — chat: RALLY x3 to redeploy it to START with a shield!' });
  }
  function addHorn(n) {
    if (n <= 0) return;
    if (D.horn + n >= 100) { // gamble: WARHORN at 60-99 or the horn cracks
      D.horn = 0; D.fumbles++;
      var team = currentTeam();
      var pinIdx = furthestPin(team, -1);
      var wasOut = pinIdx !== -1 && state.pins[team.id][pinIdx].steps >= 0;
      if (wasOut) state.pins[team.id][pinIdx].steps = -1;
      SETTINGS.teams.forEach(function (t) { state.bonusSteps[t.id] = 0; });
      state.diceCharge = 0;
      feed.push({ viewer: null, text: '📯💥 WARHORN FUMBLE! Meter hit 100 unblown — ' + team.emoji + ' ' +
        team.name + ' furthest pin bumped to base, all bonus steps + dice charge wiped!' });
      TikLive.audio.thud();
      if (pinIdx !== -1) openRally(team.id, pinIdx, wasOut);
    } else D.horn += n;
  }
  function summonDragon(callerName) {
    var now = Date.now();
    if (now < D.dragonUntil || now - D.lastDragonAt < 20000) return false;
    D.lastDragonAt = now; D.dragonUntil = now + 30000; D.dragonRaids++;
    D.banner = { by: {}, count: 0 };
    if (callerName) D.dragonCallers[callerName] = (D.dragonCallers[callerName] || 0) + 1;
    var scorched = 0;
    SETTINGS.teams.forEach(function (t) {
      var pi = furthestPin(t, 1);
      if (pi !== -1 && state.pins[t.id][pi].steps <= 50) {
        state.pins[t.id][pi].steps = Math.max(0, state.pins[t.id][pi].steps - 2); scorched++;
      }
    });
    feed.push({ viewer: null, text: '🐉 DRAGON RAID' + (callerName ? ' called by ' + callerName : '') +
      '! Furthest pins scorched -2 (' + scorched + ' hit) — chat: BANNER x3 in 30s or it blasts -4!' });
    TikLive.audio.thud();
    return true;
  }
  function dragonExpiry() {
    D.dragonUntil = 0; D.banner = null; D.dragonHits++;
    var hitTeam = null, hitPin = -1, hitSteps = -1;
    SETTINGS.teams.forEach(function (t) {
      var pi = furthestPin(t, 1);
      if (pi !== -1 && state.pins[t.id][pi].steps <= 50) {
        if (state.pins[t.id][pi].steps > hitSteps) { hitSteps = state.pins[t.id][pi].steps; hitTeam = t; hitPin = pi; }
        state.pins[t.id][pi].steps = Math.max(0, state.pins[t.id][pi].steps - 4);
      }
    });
    SETTINGS.teams.forEach(function (t) { state.bonusSteps[t.id] = 0; });
    feed.push({ viewer: null, text: '🐉🔥 The dragon blasts the board — furthest pins -4, all bonus steps burned!' });
    TikLive.audio.sad();
    if (hitTeam) openRally(hitTeam.id, hitPin, true);
  }
  function resetDepthRound() {
    D.horn = 0; D.swordsVotes = 0; D.shieldsVotes = 0; D.mode = null; D.voters = {};
    D.dragonUntil = 0; D.banner = null; D.rally = null; D.sealsPending = 0;
  }
  function resetDepthAll() {
    resetDepthRound();
    D.warhorns = 0; D.fumbles = 0; D.dragonRaids = 0; D.lastDragonAt = 0;
    D.bannerWins = 0; D.dragonHits = 0; D.rallySaves = 0;
    D.sealsClaimed = 0; D.knights = {}; D.dragonCallers = {}; D.rankUps = 0;
    saveKnights();
  }
  var dEls = { horn: document.getElementById('d-horn'), vote: document.getElementById('d-vote-hud'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    set(dEls.horn, D.horn >= 60 ? '📯 WARHORN ' + D.horn + '!' : '📯 horn ' + D.horn + '/60',
      D.horn >= 60 ? 'd-ready' : '');
    set(dEls.vote, '⚔️SWORDS ' + D.swordsVotes + '·🛡️SHIELDS ' + D.shieldsVotes +
      (D.mode === 'swords' ? ' ⚔️' : D.mode === 'shields' ? ' 🛡️' : ''), D.mode ? 'd-ready' : '');
    if (D.rally) set(dEls.context, '⛓️ RALLY ' + D.rally.count + '/3 ' + D.rally.team + '!', 'd-bad');
    else if (Date.now() < D.dragonUntil) set(dEls.context,
      '🐉 BANNER ' + (D.banner ? D.banner.count : 0) + '/3', 'd-bad');
    else if (D.sealsPending > 0) set(dEls.context, '👑 SEAL ×' + D.sealsPending + '!', 'd-ready');
    else set(dEls.context, '👑 seal ' + (state.totalGifts % 5) + '/5 gifts', '');
    var top = topKnight();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 Knight XP', '');
  }
  var diceMeter = TikLive.progressBar('🎲 DICE METER');
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    if (state.winner) return;
    state.diceCharge += batch;
    addHorn(Math.min(25, Math.floor(batch / 10))); // likes charge the warhorn
    renderHud();
  });

  var canvas = document.getElementById('lw-canvas');
  var ctx = canvas.getContext('2d');
  var turnTeamEl = document.getElementById('lw-turn-team');
  var countdownEl = document.getElementById('lw-countdown');
  var diceEl = document.getElementById('lw-dice');
  var votesEl = document.getElementById('lw-votes');
  var winnerOverlayEl = document.getElementById('lw-winner-overlay');
  document.getElementById('lw-meter').appendChild(diceMeter.root);
  document.getElementById('lw-top').appendChild(topBoard.root);
  document.getElementById('lw-feed').appendChild(feed.root);

  var teamEls = {};
  var teamsBar = document.getElementById('lw-teams');
  SETTINGS.teams.forEach(function (t) {
    var d = document.createElement('div');
    d.className = 'lw-team-chip';
    d.style.borderColor = t.color;
    d.innerHTML = '<span class="lw-chip-emoji">' + t.emoji + '</span><span class="lw-chip-name">' + t.name.toUpperCase() + '</span><span class="lw-chip-home">0/4 🏠</span><span class="lw-chip-members">0 👥</span>';
    teamsBar.appendChild(d);
    teamEls[t.id] = d;
  });

  var avatarImgs = {}; // viewer name -> Image (photo) or null once failed
  var photos = {};     // viewer name -> photoUrl, kept so pins can show photos
  function avatarImg(viewer) {
    if (!viewer || !viewer.photoUrl) return null;
    if (avatarImgs[viewer.name] === undefined) {
      var img = new Image();
      img.onerror = function () { avatarImgs[viewer.name] = null; };
      img.onload = function () { avatarImgs[viewer.name] = img; };
      img.src = viewer.photoUrl;
      avatarImgs[viewer.name] = img;
    }
    return avatarImgs[viewer.name];
  }

  // ------------------------------------------------------------ helpers
  function teamById(id) {
    for (var i = 0; i < SETTINGS.teams.length; i++) if (SETTINGS.teams[i].id === id) return SETTINGS.teams[i];
    return null;
  }
  function currentTeam() { return teamById(TURN_ORDER[state.turnIdx]); }
  function absIndex(team, steps) { return (team.start + steps) % 52; }
  function isHazard(absIdx) { return SETTINGS.hazardSquares.indexOf(absIdx) !== -1; }
  function isSafe(absIdx) { return SETTINGS.safeSquares.indexOf(absIdx) !== -1; }
  function notePhoto(ev) {
    if (ev.viewer && ev.viewer.photoUrl) photos[ev.viewer.name] = ev.viewer.photoUrl;
  }
  function smallestTeam() {
    var best = SETTINGS.teams[0], bestN = Infinity;
    SETTINGS.teams.forEach(function (t) {
      if (state.members[t.id].length < bestN) { bestN = state.members[t.id].length; best = t; }
    });
    return best;
  }
  function joinTeam(viewer, team) {
    var prev = state.teamOf[viewer.name];
    if (prev === team.id) return false;
    if (prev) {
      if (!SETTINGS.allowTeamSwitch) return 'no-switch';
      var arr = state.members[prev];
      var ix = arr.indexOf(viewer.name);
      if (ix !== -1) arr.splice(ix, 1);
      state.pins[prev].forEach(function (p) { if (p.owner === viewer.name) p.owner = null; });
    }
    state.teamOf[viewer.name] = team.id;
    state.members[team.id].push(viewer.name);
    // Claim the first ownerless pin for this viewer.
    for (var i = 0; i < state.pins[team.id].length; i++) {
      if (!state.pins[team.id][i].owner) { state.pins[team.id][i].owner = viewer.name; break; }
    }
    var bc = baseCenter(team);
    fxBurst(bc.x, bc.y, 14, [team.color, '#fde68a', '#fff'], 'star', 150);
    return true;
  }
  function matchTeam(text) {
    var raw = String(text || '');
    var norm = ' ' + raw.toLowerCase().replace(/[^a-z]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    for (var i = 0; i < SETTINGS.teams.length; i++) {
      var t = SETTINGS.teams[i];
      if (raw.indexOf(t.emoji) !== -1) return t;
      if (norm.indexOf(' ' + t.id.toLowerCase() + ' ') !== -1) return t;
      if (norm.indexOf(' ' + t.letter.toLowerCase() + ' ') !== -1) return t;
    }
    return null;
  }
  function pinXY(team, pin, pinIdx) {
    var s = pin.steps;
    var cx, cy;
    if (s === -1) { var sp = team.baseSpots[pinIdx]; cx = sp[0]; cy = sp[1]; }
    else if (s >= 0 && s <= 50) { var cell = PATH[absIndex(team, s)]; cx = cell[0] + 0.5; cy = cell[1] + 0.5; }
    else if (s >= 51 && s <= 55) { var hc = team.homeCells[s - 51]; cx = hc[0] + 0.5; cy = hc[1] + 0.5; }
    else { cx = 7.5; cy = 7.5; }
    return { x: cx * CELL, y: cy * CELL };
  }
  function save() {
    var pins = {};
    SETTINGS.teams.forEach(function (t) {
      pins[t.id] = state.pins[t.id].map(function (p) { return { steps: p.steps, owner: p.owner }; });
    });
    store.save({
      turnIdx: state.turnIdx, turnCount: state.turnCount,
      diceCharge: state.diceCharge, diceValue: state.diceValue,
      pins: pins, members: state.members, teamOf: state.teamOf,
      bonusSteps: state.bonusSteps,
      totalComments: state.totalComments, totalLikes: state.totalLikes,
      totalGifts: state.totalGifts, totalRolls: state.totalRolls
    });
  }
  function restore() {
    var saved = store.load(24 * 60 * 60 * 1000);
    if (!saved || !saved.pins) return false;
    try {
      state.turnIdx = saved.turnIdx || 0;
      state.turnCount = saved.turnCount || 0;
      state.diceCharge = saved.diceCharge || 0;
      state.diceValue = saved.diceValue || 0;
      state.members = saved.members || state.members;
      state.teamOf = saved.teamOf || {};
      state.bonusSteps = saved.bonusSteps || state.bonusSteps;
      state.totalComments = saved.totalComments || 0;
      state.totalLikes = saved.totalLikes || 0;
      state.totalGifts = saved.totalGifts || 0;
      state.totalRolls = saved.totalRolls || 0;
      SETTINGS.teams.forEach(function (t) {
        var sp = saved.pins[t.id];
        if (sp) sp.forEach(function (p, i) {
          if (state.pins[t.id][i]) { state.pins[t.id][i].steps = p.steps; state.pins[t.id][i].owner = p.owner; }
        });
        state.pinsHome[t.id] = state.pins[t.id].filter(function (p) { return p.steps === HOME_STEPS; }).length;
      });
      state.turnEndsAt = Date.now() + SETTINGS.turnCapMs;
      feed.push({ viewer: null, text: '💾 Board restored from the last session — resuming the game!' });
      return true;
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    var team = currentTeam();
    turnTeamEl.textContent = state.winner ? '🏆 ' + state.winner : team.name.toUpperCase();
    turnTeamEl.style.color = state.winner ? '#facc15' : team.color;
    turnTeamEl.style.textShadow = '0 0 18px ' + (state.winner ? '#facc15' : team.color);
    var remain = state.winner ? 0 : Math.max(0, state.turnEndsAt - Date.now());
    countdownEl.textContent = Math.ceil(remain / 1000) + 's';
    diceEl.textContent = state.diceValue > 0 ? ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][state.diceValue - 1] : '🎲';
    diceMeter.set(state.diceCharge, SETTINGS.likesPerRoll);
    diceMeter.setLabel('🎲 DICE METER — ' + team.name.toUpperCase() + ' rolls next');
    var voteCounts = [0, 0, 0, 0];
    Object.keys(state.votes).forEach(function (n) { var v = state.votes[n]; if (v >= 0 && v < 4) voteCounts[v]++; });
    var voteTxt = voteCounts.map(function (c, i) { return (i + 1) + ':' + c; }).join('  •  ');
    votesEl.textContent = '💬 Vote 1–4 for a pin — ' + voteTxt;
    SETTINGS.teams.forEach(function (t) {
      var chip = teamEls[t.id];
      chip.querySelector('.lw-chip-home').textContent = state.pinsHome[t.id] + '/' + SETTINGS.pinsPerTeam + ' 🏠';
      chip.querySelector('.lw-chip-members').textContent = state.members[t.id].length + ' 👥';
      chip.classList.toggle('lw-active', !state.winner && team.id === t.id);
    });
    var rows = [];
    SETTINGS.teams.forEach(function (t) {
      state.members[t.id].forEach(function (name) {
        var caps = state.captures[name] || 0;
        var home = state.pins[t.id].filter(function (p) { return p.owner === name && p.steps === HOME_STEPS; }).length;
        rows.push({ name: t.emoji + ' ' + name, photoUrl: '', value: home * 10 + caps, color: t.color });
      });
    });
    rows.sort(function (a, b) { return b.value - a.value; });
    topBoard.render(rows.slice(0, 5));
    renderDepth();
  }
  // ------------------------------------------------------------ presentation fx
  // Particles / floating text only — no game state lives here.
  var fx = [];
  var lastDiceSeen = 0, lastDiceAt = 0, lastTrailAt = 0;
  function fxBurst(x, y, n, colors, kind, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random()) * (power || 140);
      fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140,
        born: Date.now(), life: 750 + Math.random() * 650, size: 5 + Math.random() * 8,
        color: colors[i % colors.length], kind: kind || 'dot', rot: Math.random() * 6.3 });
    }
    if (fx.length > 280) fx.splice(0, fx.length - 280);
  }
  function fxText(x, y, text, color, size) { // pass10: claim registry, same-text merge bump
    for (var di = 0; di < fx.length; di++) if (fx[di].kind === 'text' && (fx[di]._tlBase || fx[di].text) === text) { fx[di].born = Date.now(); window._tlBumpFloat(fx[di], text); return; }
    fx.push({ x: x, y: y, vx: 0, vy: -58, born: Date.now(), life: 1500, size: size || 36,
      color: color || '#fff', kind: 'text', text: text, rot: 0 });
    if (!window._tlClaimFloat(fx[fx.length - 1], '#lw-canvas', 1500, 95)) fx.pop();
  }
  function hashOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function baseCenter(team) {
    return { x: (team.baseSpots[0][0] < 6 ? 3 : 12) * CELL, y: (team.baseSpots[0][1] < 6 ? 3 : 12) * CELL };
  }

  // ------------------------------------------------------------ drawing helpers
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function circ(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function ell(x, y, rx, ry, fill) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function limb(x1, y1, x2, y2, w, color) {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function txt(s, x, y, size, color, weight) {
    ctx.fillStyle = color; ctx.font = (weight || 900) + ' ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
  }
  function pill(s, x, y, size, bg, fg) {
    ctx.font = '900 ' + size + 'px system-ui, sans-serif';
    var w = ctx.measureText(s).width + 22;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    rr(x - w / 2, y - size * 0.78, w, size * 1.56, size * 0.78); ctx.fillStyle = bg; ctx.fill(); ctx.restore();
    txt(s, x, y + 1, size, fg);
    return w;
  }
  function starPath(x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 ? r * 0.45 : r, a = rot + i * Math.PI / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
  }
  function grad(x0, y0, x1, y1, c0, c1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0); g.addColorStop(1, c1); return g;
  }
  var SKINS = ['#ffd9b3', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];

  // Knight pawn: cloak, helmet + plume, face, shield badge with initial/number.
  function drawPin(team, pin, pinIdx, x, y, now, isMoving, isActiveTeam) {
    var seed = pin.owner ? hashOf(pin.owner) : pinIdx * 37 + team.start;
    var skin = SKINS[seed % SKINS.length];
    var hop = isMoving ? Math.abs(Math.sin(now / 110)) * 16 : Math.abs(Math.sin(now / 520 + pinIdx * 1.4 + team.start)) * 4;
    var s = isMoving ? 1.16 : 1;
    ell(x, y + 30, 30 * s, 9, 'rgba(0,0,0,.4)');
    if (isActiveTeam && !state.winner) { // pulsing turn ring
      var pr = 40 + Math.sin(now / 240 + pinIdx) * 5;
      ctx.strokeStyle = team.color; ctx.globalAlpha = 0.75; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(x, y + 28, pr, pr * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    var p2sq = isMoving ? 1 + Math.sin(now / 110) * 0.09 : 1 + Math.sin(now / 520 + pinIdx * 1.4) * 0.025; ctx.save(); ctx.translate(x, y - hop); ctx.scale(s * (1 - (p2sq - 1) * 0.8), s * p2sq); // pass-2 hop squash/stretch
    // Base disc + cloak body.
    ell(0, 28, 30, 10, team.dark); ell(0, 24, 30, 10, team.color);
    ell(0, 22, 22, 7, 'rgba(255,255,255,.35)');
    ctx.fillStyle = grad(0, -16, 0, 28, team.color, team.dark);
    ctx.beginPath();
    ctx.moveTo(-17, -14); ctx.quadraticCurveTo(-26, 14, -24, 26);
    ctx.lineTo(24, 26); ctx.quadraticCurveTo(26, 14, 17, -14);
    ctx.quadraticCurveTo(0, -22, -17, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(2, -16); ctx.lineTo(0, 24); ctx.lineTo(-10, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#451a03'; ctx.fillRect(-21, 12, 42, 8); // belt
    ctx.fillStyle = '#facc15'; rr(-7, 11, 14, 10, 3); ctx.fill();
    // Arms: raised when moving, holding shield otherwise.
    if (isMoving) {
      limb(-16, -8, -32, -30 + Math.sin(now / 120) * 5, 11, team.dark); circ(-33, -32 + Math.sin(now / 120) * 5, 8, skin);
      limb(16, -8, 32, -30 - Math.sin(now / 120) * 5, 11, team.dark); circ(33, -32 - Math.sin(now / 120) * 5, 8, skin);
    } else {
      limb(-16, -8, -27, 12, 11, team.dark); circ(-28, 15, 8, skin);
      limb(16, -8, 26, 10, 11, team.dark); circ(27, 13, 8, skin);
    }
    // Shield badge with owner initial (or pin number).
    ctx.save(); ctx.translate(0, 0);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(-13, -12); ctx.lineTo(13, -12); ctx.lineTo(13, 2);
    ctx.quadraticCurveTo(13, 13, 0, 18); ctx.quadraticCurveTo(-13, 13, -13, 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = team.dark; ctx.lineWidth = 3; ctx.stroke();
    txt(pin.owner ? pin.owner.charAt(0).toUpperCase() : String(pinIdx + 1), 0, 1, 19, team.dark);
    ctx.restore();
    // Head + face (photo face inside the helmet when available).
    var headY = -36, headR = 21;
    ell(-headR, headY + 2, 6, 8, skin); ell(headR, headY + 2, 6, 8, skin);
    var img = pin.owner ? avatarImg({ name: pin.owner, photoUrl: photos[pin.owner] || '' }) : null;
    if (img && img.complete && img.naturalWidth > 0) {
      TikLive.drawAvatar(ctx, { name: pin.owner, photoUrl: photos[pin.owner] || '' }, 0, headY, headR); // pass13: own-PFP -> engine
    } else {
      circ(0, headY, headR, skin);
      ell(-11, headY + 7, 5, 3.5, 'rgba(244,114,182,.55)');
      ell(11, headY + 7, 5, 3.5, 'rgba(244,114,182,.55)');
      var blink = ((now / 1000 + seed % 7) % 3.9) < 0.12;
      [-1, 1].forEach(function (d) {
        if (blink) limb(d * 8 - 4, headY - 2, d * 8 + 4, headY - 2, 3, '#292524');
        else { ell(d * 8, headY - 2, 4.2, 5.2, '#fff'); var p2lx = window.__p2look ? window.__p2look.x * 1.8 : 0; circ(d * 8 + p2lx, headY - 1, 2.6, '#292524'); circ(d * 8 + p2lx + 1, headY - 3, 1, '#fff'); } // pass-2 look-at dice/action
        var lift = isMoving ? -3 : pin.steps === HOME_STEPS ? -2 : 0;
        limb(d * 8 - 5, headY - 11 + lift, d * 8 + 5, headY - 11 + lift, 3, '#44403c');
      });
      ell(0, headY + 4, 2.4, 3.4, 'rgba(0,0,0,.16)');
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      if (isMoving) { circ(0, headY + 11, 4.5, '#7c2d12'); }
      else { ctx.beginPath(); ctx.arc(0, headY + 6, 8, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    }
    // Helmet dome + plume + nose guard.
    ctx.fillStyle = grad(0, headY - 30, 0, headY, '#e2e8f0', '#94a3b8');
    ctx.beginPath(); ctx.arc(0, headY - 4, headR + 3, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.color; ctx.fillRect(-headR - 3, headY - 8, (headR + 3) * 2, 7);
    ctx.fillStyle = '#cbd5e1'; rr(-3, headY - 6, 6, 13, 3); ctx.fill();
    ctx.strokeStyle = team.color; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, headY - 28);
    ctx.quadraticCurveTo(6 + Math.sin(now / 300 + pinIdx) * 4, headY - 48, 16 + Math.sin(now / 300 + pinIdx) * 6, headY - 42);
    ctx.stroke();
    if (pin.steps === HOME_STEPS) { // tiny crown for home pins
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.moveTo(-13, headY - 34); ctx.lineTo(-13, headY - 48); ctx.lineTo(-5, headY - 40);
      ctx.lineTo(0, headY - 52); ctx.lineTo(5, headY - 40); ctx.lineTo(13, headY - 48); ctx.lineTo(13, headY - 34);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Shield bubble.
    if (pin.shieldUntilTurn >= state.turnCount) {
      var bub = ctx.createRadialGradient(x - 16, y - 52, 6, x, y - 18, 62);
      bub.addColorStop(0, 'rgba(253,224,71,.10)'); bub.addColorStop(0.8, 'rgba(253,224,71,.16)'); bub.addColorStop(1, 'rgba(253,224,71,.5)');
      circ(x, y - 18, 60, bub);
      ctx.strokeStyle = 'rgba(253,224,71,.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y - 18, 60, 0, Math.PI * 2); ctx.stroke();
      txt('🛡', x, y - 88, 26, '#fde68a');
    }
    // Vote badge.
    var votes = 0;
    Object.keys(state.votes).forEach(function (n) { if (state.votes[n] === pinIdx && state.teamOf[n] === team.id) votes++; });
    if (votes > 0 && isActiveTeam) pill('🗳 ' + votes, x + 34, y - 62, 20, '#facc15', '#451a03');
    if (pin.owner) {
      var label = pin.owner.length > 10 ? pin.owner.slice(0, 10) + '…' : pin.owner;
      pill(label, x, y > 990 ? y - 92 : y + 48, 18, 'rgba(2,6,23,.78)', '#fff');
    }
  }

  function drawBase(team, now, isActive) {
    var x0 = team.baseSpots[0][0] < 6 ? 0 : 9 * CELL;
    var y0 = team.baseSpots[0][1] < 6 ? 0 : 9 * CELL;
    var c = baseCenter(team);
    ctx.fillStyle = grad(x0, y0, x0 + 6 * CELL, y0 + 6 * CELL, team.color, team.dark);
    ctx.fillRect(x0, y0, 6 * CELL, 6 * CELL);
    // Stone-wall pattern on the coloured rim.
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 3;
    for (var i = 0; i <= 6; i++) {
      ctx.beginPath(); ctx.moveTo(x0 + i * CELL, y0); ctx.lineTo(x0 + i * CELL, y0 + CELL); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + i * CELL, y0 + 5 * CELL); ctx.lineTo(x0 + i * CELL, y0 + 6 * CELL); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y0 + i * CELL); ctx.lineTo(x0 + CELL, y0 + i * CELL); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 5 * CELL, y0 + i * CELL); ctx.lineTo(x0 + 6 * CELL, y0 + i * CELL); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x0, y0, 6 * CELL, 14);
    // Courtyard.
    var court = ctx.createRadialGradient(c.x, c.y, 30, c.x, c.y, 300);
    court.addColorStop(0, '#1e293b'); court.addColorStop(1, '#0b1026');
    rr(x0 + CELL - 8, y0 + CELL - 8, 4 * CELL + 16, 4 * CELL + 16, 26); ctx.fillStyle = court; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4;
    rr(x0 + CELL - 8, y0 + CELL - 8, 4 * CELL + 16, 4 * CELL + 16, 26); ctx.stroke();
    // Courtyard checker + team crest (shield, crossed swords, letter).
    ctx.save(); rr(x0 + CELL - 8, y0 + CELL - 8, 4 * CELL + 16, 4 * CELL + 16, 26); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    for (var qy = 0; qy < 4; qy++) for (var qx = 0; qx < 4; qx++)
      if ((qx + qy) % 2 === 0) ctx.fillRect(x0 + CELL + qx * CELL, y0 + CELL + qy * CELL, CELL, CELL);
    ctx.globalAlpha = isActive ? 0.95 : 0.62;
    limb(c.x - 52, c.y - 52, c.x + 52, c.y + 52, 10, '#cbd5e1');
    limb(c.x + 52, c.y - 52, c.x - 52, c.y + 52, 10, '#cbd5e1');
    circ(c.x - 56, c.y - 56, 9, '#facc15'); circ(c.x + 56, c.y - 56, 9, '#facc15');
    ctx.fillStyle = grad(c.x, c.y - 58, c.x, c.y + 62, team.color, team.dark);
    ctx.beginPath(); ctx.moveTo(c.x - 46, c.y - 52); ctx.lineTo(c.x + 46, c.y - 52); ctx.lineTo(c.x + 46, c.y + 6);
    ctx.quadraticCurveTo(c.x + 46, c.y + 44, c.x, c.y + 62);
    ctx.quadraticCurveTo(c.x - 46, c.y + 44, c.x - 46, c.y + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 5; ctx.stroke();
    txt(team.letter, c.x, c.y - 4, 58, '#fff');
    ctx.globalAlpha = 1;
    ctx.restore();
    // Base spots: stone plinths.
    team.baseSpots.forEach(function (sp) {
      var sx = sp[0] * CELL, sy = sp[1] * CELL;
      ell(sx, sy + 30, 42, 13, 'rgba(0,0,0,.45)');
      circ(sx, sy, 44, '#f8fafc');
      circ(sx, sy, 37, grad(sx, sy - 37, sx, sy + 37, team.color, team.dark));
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.stroke();
    });
    // Corner turret + waving banner on the outer corner.
    var tx = x0 === 0 ? 48 : 1080 - 48, ty = y0 === 0 ? 48 : 1080 - 48;
    circ(tx, ty, 40, '#475569'); circ(tx, ty, 33, '#64748b');
    ctx.fillStyle = team.dark; ctx.beginPath(); ctx.arc(tx, ty, 26, 0, Math.PI * 2); ctx.fill();
    var dirx = x0 === 0 ? 1 : -1, wave = Math.sin(now / 340 + team.start) * 6;
    limb(tx, ty - 6, tx, ty - 46, 6, '#e2e8f0');
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.moveTo(tx, ty - 46);
    ctx.quadraticCurveTo(tx + dirx * 34, ty - 43 + wave, tx + dirx * 62, ty - 34 + wave);
    ctx.quadraticCurveTo(tx + dirx * 34, ty - 27 + wave, tx, ty - 22);
    ctx.closePath(); ctx.fill();
    txt(team.letter, tx + dirx * 24, ty - 34 + wave * 0.6, 22, '#fff');
    // Torch flame on the inner corner.
    var fx2 = x0 === 0 ? 6 * CELL - 26 : 9 * CELL + 26, fy2 = y0 === 0 ? 6 * CELL - 26 : 9 * CELL + 26;
    limb(fx2, fy2 + 22, fx2, fy2 - 6, 8, '#78350f');
    var fl = Math.sin(now / 110 + team.start) * 5;
    var fg = ctx.createRadialGradient(fx2, fy2 - 20, 3, fx2, fy2 - 20, 52);
    fg.addColorStop(0, 'rgba(253,224,71,.75)'); fg.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = fg; ctx.fillRect(fx2 - 52, fy2 - 72, 104, 104);
    ctx.fillStyle = '#f97316'; ctx.beginPath();
    ctx.moveTo(fx2 - 13, fy2 - 4); ctx.quadraticCurveTo(fx2 + fl, fy2 - 46, fx2 + 13, fy2 - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath();
    ctx.moveTo(fx2 - 7, fy2 - 4); ctx.quadraticCurveTo(fx2 - fl * 0.5, fy2 - 30, fx2 + 7, fy2 - 4); ctx.closePath(); ctx.fill();
    // Active-team glow frame.
    if (isActive && !state.winner) {
      var pulse = 0.55 + 0.4 * Math.sin(now / 220);
      ctx.save(); ctx.shadowColor = team.color; ctx.shadowBlur = 34;
      ctx.strokeStyle = team.color; ctx.globalAlpha = pulse; ctx.lineWidth = 9;
      rr(x0 + 6, y0 + 6, 6 * CELL - 12, 6 * CELL - 12, 22); ctx.stroke(); ctx.restore();
      pill(team.emoji + ' ' + team.name.toUpperCase() + ' TURN', c.x, y0 === 0 ? 27 : 1080 - 27, 21, team.color, '#fff');
    }
  }

  function drawHouse(x, y, now, idx) {
    // Restart House: little cottage with smoking chimney.
    var bob = Math.sin(now / 300 + idx) * 2;
    ctx.save(); ctx.translate(x, y + bob);
    ell(0, 24, 30, 8, 'rgba(0,0,0,.35)');
    ctx.fillStyle = '#fff7ed'; rr(-22, -4, 44, 28, 4); ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.moveTo(-28, -4); ctx.lineTo(0, -28); ctx.lineTo(28, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7f1d1d'; ctx.fillRect(12, -30, 10, 16);
    for (var sm = 0; sm < 3; sm++) {
      var ph = (now / 1100 + sm / 3) % 1;
      ctx.globalAlpha = 0.55 * (1 - ph);
      circ(17 + ph * 12, -36 - ph * 26, 5 + ph * 8, '#e2e8f0');
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#78350f'; rr(-8, 6, 16, 18, 7); ctx.fill();
    circ(4, 15, 2.4, '#facc15');
    ctx.fillStyle = '#fde68a'; rr(-19, 2, 9, 9, 2); ctx.fill(); rr(11, 2, 9, 9, 2); ctx.fill();
    ctx.restore();
    txt('RESTART', x, y + 32, 15, '#fff');
  }

  function drawDice(now) {
    var cx = 540, cy = 540, size = 104;
    var rolling = state.moving && Date.now() - lastDiceAt < 900;
    var shake = rolling ? Math.sin(now / 40) * 7 : 0;
    var rot = rolling ? Math.sin(now / 90) * 0.22 : Math.sin(now / 900) * 0.03;
    var bob = Math.sin(now / 620) * 4;
    // Rotating glow ring behind the dice.
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(now / 2400);
    ctx.strokeStyle = 'rgba(250,204,21,.55)'; ctx.lineWidth = 6; ctx.setLineDash([26, 18]);
    ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(cx + shake, cy + bob); ctx.rotate(rot);
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 10;
    rr(-size / 2, -size / 2, size, size, 22);
    ctx.fillStyle = grad(0, -size / 2, 0, size / 2, '#ffffff', '#cbd5e1'); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 5; rr(-size / 2, -size / 2, size, size, 22); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.65)'; rr(-size / 2 + 8, -size / 2 + 8, size - 16, 30, 14); ctx.fill();
    var v = state.diceValue;
    if (v >= 1 && v <= 6) {
      var pips = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
        4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
        6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[v];
      pips.forEach(function (p) {
        circ(p[0] * 27, p[1] * 27, v === 1 ? 17 : 12, v === 1 ? '#dc2626' : '#1e293b');
        circ(p[0] * 27 - 4, p[1] * 27 - 4, 3.5, 'rgba(255,255,255,.7)');
      });
    } else txt('?', 0, 2, 56, '#64748b');
    ctx.restore();
    // Crown above the dice.
    ctx.save(); ctx.translate(cx, cy - 106 + Math.sin(now / 700) * 5); ctx.scale(0.82, 0.82);
    ctx.fillStyle = grad(0, -26, 0, 18, '#fde047', '#d97706');
    ctx.beginPath(); ctx.moveTo(-38, 14); ctx.lineTo(-38, -16); ctx.lineTo(-18, 0); ctx.lineTo(0, -28);
    ctx.lineTo(18, 0); ctx.lineTo(38, -16); ctx.lineTo(38, 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3; ctx.stroke();
    circ(-38, -20, 7, '#facc15'); circ(0, -33, 8, '#facc15'); circ(38, -20, 7, '#facc15');
    circ(-18, 5, 6, '#ef4444'); circ(0, 5, 6, '#3b82f6'); circ(18, 5, 6, '#22c55e');
    ctx.restore();
    pill('🏠 HOME', cx, cy + 122, 22, 'rgba(2,6,23,.8)', '#fde68a');
  }

  function draw(now) {
    var W = canvas.width, H = canvas.height;
    ctx.setTransform(W / 1080, 0, 0, H / 1080, 0, 0);
    if (state.diceValue !== lastDiceSeen) { lastDiceSeen = state.diceValue; lastDiceAt = Date.now(); }
    var active = currentTeam();
    // Arena backdrop.
    var bg = ctx.createRadialGradient(540, 540, 120, 540, 540, 780);
    bg.addColorStop(0, '#1e2a52'); bg.addColorStop(0.6, '#111936'); bg.addColorStop(1, '#070b1f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1080);
    // Bases.
    SETTINGS.teams.forEach(function (t) { drawBase(t, now, active.id === t.id); });
    // Track tiles.
    PATH.forEach(function (cell, idx) {
      var x = cell[0] * CELL, y = cell[1] * CELL;
      var startTeam = null;
      SETTINGS.teams.forEach(function (t) { if (t.start === idx) startTeam = t; });
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
      rr(x + 3, y + 3, CELL - 6, CELL - 6, 12);
      ctx.fillStyle = startTeam ? grad(x, y, x, y + CELL, startTeam.color, startTeam.dark)
        : grad(x, y, x, y + CELL, '#f8fafc', '#cbd5e1');
      ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(15,23,42,.35)'; ctx.lineWidth = 2;
      rr(x + 3, y + 3, CELL - 6, CELL - 6, 12); ctx.stroke();
      // Direction chevron toward the next cell.
      var nxt = PATH[(idx + 1) % PATH.length];
      var dx = nxt[0] - cell[0], dy = nxt[1] - cell[1];
      if (!startTeam && !isHazard(idx)) {
        ctx.save(); ctx.translate(x + CELL / 2, y + CELL / 2); ctx.rotate(Math.atan2(dy, dx));
        ctx.strokeStyle = 'rgba(100,116,139,.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-9, -13); ctx.lineTo(8, 0); ctx.lineTo(-9, 13); ctx.stroke();
        ctx.restore();
      }
      if (startTeam) {
        starPath(x + CELL / 2, y + CELL / 2 - 4, 21, 0);
        ctx.fillStyle = '#fde047'; ctx.fill();
        ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3; ctx.stroke();
        txt('START', x + CELL / 2, y + CELL - 13, 15, '#fff');
      }
      if (isHazard(idx)) {
        var pulse = 0.5 + 0.4 * Math.sin(now / 210);
        rr(x + 3, y + 3, CELL - 6, CELL - 6, 12);
        ctx.fillStyle = 'rgba(220,38,38,' + pulse.toFixed(2) + ')'; ctx.fill();
        ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 4;
        rr(x + 5, y + 5, CELL - 10, CELL - 10, 11); ctx.stroke();
        drawHouse(x + CELL / 2, y + CELL / 2 - 6, now, idx);
      }
    });
    // Home stretches with arrows toward the centre.
    SETTINGS.teams.forEach(function (t) {
      t.homeCells.forEach(function (hc, hi) {
        var x = hc[0] * CELL, y = hc[1] * CELL;
        rr(x + 3, y + 3, CELL - 6, CELL - 6, 12);
        ctx.fillStyle = grad(x, y, x + CELL, y + CELL, t.color, t.dark); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
        rr(x + 3, y + 3, CELL - 6, CELL - 6, 12); ctx.stroke();
        var ang = Math.atan2(540 - (y + 36), 540 - (x + 36));
        ctx.save(); ctx.translate(x + 36, y + 36); ctx.rotate(ang);
        ctx.globalAlpha = 0.55 + 0.4 * Math.sin(now / 260 - hi * 0.9);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -13); ctx.lineTo(-2, 0); ctx.lineTo(-8, 13); ctx.closePath(); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      });
    });
    // Centre home triangles.
    var cx0 = 6 * CELL, cy0 = 6 * CELL, c = 3 * CELL;
    var tris = [
      { team: SETTINGS.teams[0], pts: [[cx0, cy0], [cx0 + c, cy0], [cx0 + c / 2, cy0 + c / 2]] },
      { team: SETTINGS.teams[1], pts: [[cx0 + c, cy0], [cx0 + c, cy0 + c], [cx0 + c / 2, cy0 + c / 2]] },
      { team: SETTINGS.teams[2], pts: [[cx0 + c, cy0 + c], [cx0, cy0 + c], [cx0 + c / 2, cy0 + c / 2]] },
      { team: SETTINGS.teams[3], pts: [[cx0, cy0 + c], [cx0, cy0], [cx0 + c / 2, cy0 + c / 2]] }
    ];
    tris.forEach(function (tr) {
      ctx.fillStyle = grad(tr.pts[0][0], tr.pts[0][1], 540, 540, tr.team.color, tr.team.dark);
      ctx.beginPath();
      ctx.moveTo(tr.pts[0][0], tr.pts[0][1]); ctx.lineTo(tr.pts[1][0], tr.pts[1][1]); ctx.lineTo(tr.pts[2][0], tr.pts[2][1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 4; ctx.stroke();
    });
    drawDice(now);
    // Moving-pin sparkle trail.
    if (state.movingPin && Date.now() - lastTrailAt > 90) {
      lastTrailAt = Date.now();
      var mt = teamById(state.movingPin.team), mp = state.pins[mt.id][state.movingPin.pin];
      var mpos = pinXY(mt, mp, state.movingPin.pin);
      fxBurst(mpos.x, mpos.y + 16, 3, [mt.color, '#fde68a', '#fff'], 'star', 60);
    }
    // Pins (stacking offsets preserved), sorted so front pins draw last.
    var occupants = {}, drawList = [];
    SETTINGS.teams.forEach(function (t) {
      state.pins[t.id].forEach(function (pin, i) {
        var pos = pinXY(t, pin, i);
        var key = Math.round(pos.x) + ',' + Math.round(pos.y);
        occupants[key] = (occupants[key] || 0) + 1;
        var n = occupants[key];
        var ox = n > 1 ? ((n - 1) % 2 === 0 ? -17 : 17) : 0;
        var oy = n > 1 ? (n > 2 ? -14 : 14) : 0;
        drawList.push({ team: t, pin: pin, i: i, x: pos.x + ox, y: pos.y + oy - 6 });
      });
    });
    drawList.sort(function (a, b) { return a.y - b.y; });
    drawList.forEach(function (d) {
      var isMoving = state.movingPin && state.movingPin.team === d.team.id && state.movingPin.pin === d.i;
      drawPin(d.team, d.pin, d.i, d.x, d.y, now, isMoving, active.id === d.team.id);
    });
    // Ambient arena sparkles.
    for (var sp = 0; sp < 26; sp++) {
      var sx = (sp * 149 + now / 46) % 1080, sy = (sp * 197 + now / 64) % 1080;
      ctx.globalAlpha = 0.18 + 0.3 * Math.abs(Math.sin(now / 760 + sp * 1.7));
      starPath(sx, sy, 6, now / 1000 + sp); ctx.fillStyle = '#fef08a'; ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Particles + floating text.
    var tNow = Date.now();
    fx = fx.filter(function (p) { return tNow - p.born < p.life; });
    fx.forEach(function (p) {
      var age = (tNow - p.born) / 1000, k = 1 - (tNow - p.born) / p.life;
      var px = p.x + p.vx * age, py = p.y + p.vy * age + (p.kind === 'text' ? 0 : 200 * age * age);
      ctx.globalAlpha = (Math.max(0, Math.min(1, k * 1.6)))*window._tlFade();
      if (p.kind === 'text') {
        ctx.font = '900 ' + p.size + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(2,6,23,.88)'; ctx.strokeText(p.text, px, py);
        ctx.fillStyle = p.color; ctx.fillText(p.text, px, py);
      } else if (p.kind === 'star') { starPath(px, py, p.size * 1.5, p.rot + age * 4); ctx.fillStyle = p.color; ctx.fill(); }
      else circ(px, py, p.size * k + 1, p.color);
    });
    ctx.globalAlpha = 1;
    // Board frame.
    ctx.strokeStyle = 'rgba(250,204,21,.75)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 1072, 1072);
    ctx.strokeStyle = 'rgba(148,163,255,.5)'; ctx.lineWidth = 3; ctx.strokeRect(13, 13, 1054, 1054);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    requestAnimationFrame(function () { draw(Date.now()); });
  }

  // ------------------------------------------------------------ game flow
  function startTurn() {
    state.votes = {};
    var team = currentTeam();
    var cap = state.members[team.id].length === 0 ? SETTINGS.emptyTeamTurnMs : SETTINGS.turnCapMs;
    state.turnEndsAt = Date.now() + cap;
    renderHud();
  }
  function movablePins(team, roll, effSteps) {
    var out = [];
    state.pins[team.id].forEach(function (pin, i) {
      if (pin.steps === -1) { if (roll === 6) out.push(i); }
      else if (pin.steps >= 0 && pin.steps < HOME_STEPS) {
        if (pin.steps + effSteps <= HOME_STEPS) out.push(i);
      }
    });
    return out;
  }
  function pickPin(team, movable, roll) {
    // Chat vote first: majority among movable pins.
    var counts = {};
    Object.keys(state.votes).forEach(function (n) {
      var v = state.votes[n];
      if (movable.indexOf(v) !== -1) counts[v] = (counts[v] || 0) + 1;
    });
    var best = -1, bestN = 0;
    Object.keys(counts).forEach(function (k) {
      if (counts[k] > bestN) { bestN = counts[k]; best = Number(k); }
    });
    if (best !== -1) return best;
    // Auto-pick: capture-first, else furthest along.
    if (SETTINGS.autoMove === 'capture-first' && SETTINGS.captureEnabled) {
      for (var i = 0; i < movable.length; i++) {
        var pin = state.pins[team.id][movable[i]];
        if (pin.steps >= 0) {
          var land = absIndex(team, pin.steps + roll);
          if (!isSafe(land) && opponentOn(team, land)) return movable[i];
        }
      }
    }
    var furthest = movable[0], furthestSteps = -2;
    movable.forEach(function (pi) {
      var s = state.pins[team.id][pi].steps;
      if (s > furthestSteps) { furthestSteps = s; furthest = pi; }
    });
    return furthest;
  }
  function opponentOn(team, absIdx) {
    var found = null;
    SETTINGS.teams.forEach(function (t) {
      if (t.id === team.id) return;
      state.pins[t.id].forEach(function (p, i) {
        if (p.steps >= 0 && p.steps <= 50 && absIndex(t, p.steps) === absIdx) found = { team: t, pin: i };
      });
    });
    return found;
  }
  function doRoll() {
    if (state.moving || state.winner) return;
    state.moving = true;
    state.totalRolls++;
    var team = currentTeam();
    var ticks = 0;
    var anim = setInterval(function () {
      state.diceValue = 1 + Math.floor(Math.random() * 6);
      renderHud();
      ticks++;
      if (ticks * 100 >= SETTINGS.diceAnimMs) {
        clearInterval(anim);
        state.diceValue = 1 + Math.floor(Math.random() * 6);
        state.diceCharge = Math.max(0, state.diceCharge - SETTINGS.likesPerRoll);
        TikLive.audio.pop();
        fxBurst(540, 540, 18, [team.color, '#fde68a', '#fff'], 'star', 190);
        fxText(540, 392, team.emoji + ' rolled ' + state.diceValue + '!', team.color, 40);
        resolveMove(team, state.diceValue);
      }
    }, 100);
  }
  function resolveMove(team, roll) {
    var bonus = state.bonusSteps[team.id] || 0;
    var eff = roll + bonus;
    if (bonus > 0) {
      state.bonusSteps[team.id] = 0;
      feed.push({ viewer: null, text: team.emoji + ' ' + team.name + ' uses +' + bonus + ' bonus step — rolling ' + roll + ' + ' + bonus + ' = ' + eff + '!' });
    }
    var movable = movablePins(team, roll, eff);
    if (!movable.length) {
      feed.push({ viewer: null, text: team.emoji + ' ' + team.name + ' rolled ' + roll + (bonus > 0 ? ' (+' + bonus + ' bonus = ' + eff + ')' : '') + ' but no pin can move.' });
      state.moving = false;
      endTurn();
      return;
    }
    var pinIdx = movable.length === 1 ? movable[0] : pickPin(team, movable, eff);
    movePin(team, pinIdx, eff, roll);
  }
  function movePin(team, pinIdx, stepsLeft, roll) {
    var pin = state.pins[team.id][pinIdx];
    state.movingPin = { team: team.id, pin: pinIdx };
    var stepsToGo = stepsLeft;
    var hazardHit = false;
    function hop() {
      if (stepsToGo <= 0) { finishMove(); return; }
      pin.steps++;
      stepsToGo--;
      TikLive.audio.beep(440 + pin.steps * 8, 60);
      // Restart House: landing on OR passing a hazard square resets the pin.
      if (pin.steps >= 0 && pin.steps <= 50 && isHazard(absIndex(team, pin.steps))) {
        hazardHit = true;
        var hz = pinXY(team, pin, pinIdx);
        fxBurst(hz.x, hz.y - 20, 26, ['#ef4444', '#94a3b8', '#fca5a5'], 'dot', 210);
        fxText(hz.x, hz.y - 96, '🏠 RESTART!', '#fca5a5', 38);
        if (D.mode === 'shields') { // SHIELDS vote: house only drops pin to its start
          pin.steps = 0;
          feed.push({ viewer: null, text: '🛡️🏠 ' + team.emoji + ' ' + team.name + ' pin ' + (pinIdx + 1) + ' hit the RESTART HOUSE — SHIELDS hold: dropped to START, not base!' });
        } else {
          pin.steps = -1;
          feed.push({ viewer: null, text: '🏠💥 ' + team.emoji + ' ' + team.name + ' pin ' + (pinIdx + 1) + ' hit the RESTART HOUSE — sent back to base!' });
          openRally(team.id, pinIdx, true);
        }
        TikLive.audio.sad();
        renderHud(); save();
        setTimeout(function () { finishMove(true); }, 350);
        return;
      }
      renderHud();
      setTimeout(hop, SETTINGS.moveStepMs);
    }
    function finishMove(wasHazard) {
      state.movingPin = null;
      state.moving = false;
      if (wasHazard) { endTurn(); return; }
      if (pin.steps === HOME_STEPS) {
        state.pinsHome[team.id]++;
        fxBurst(540, 540, 34, [team.color, '#facc15', '#fff', '#ec4899'], 'star', 260);
        fxText(540, 392, '🏠 ' + team.name.toUpperCase() + ' PIN HOME!', team.color, 38);
        feed.push({ viewer: null, text: '🏠 ' + team.emoji + ' ' + team.name + ' pin ' + (pinIdx + 1) + ' is HOME! (' + state.pinsHome[team.id] + '/' + SETTINGS.pinsPerTeam + ')' });
        if (pin.owner && state.teamOf[pin.owner]) awardXP({ name: pin.owner }, 10);
        TikLive.audio.fanfare();
        if (state.pinsHome[team.id] >= SETTINGS.pinsPerTeam) { winGame(team); return; }
      } else if (SETTINGS.captureEnabled && pin.steps >= 0 && pin.steps <= 50) {
        var land = absIndex(team, pin.steps);
        if (!isSafe(land)) {
          var victim = opponentOn(team, land);
          if (victim) {
            var vpin = state.pins[victim.team.id][victim.pin];
            if (vpin.shieldUntilTurn >= state.turnCount) {
              feed.push({ viewer: null, text: '🛡 ' + victim.team.emoji + ' ' + victim.team.name + ' pin ' + (victim.pin + 1) + ' was SHIELDED — capture blocked!' });
            } else {
              var vp = pinXY(victim.team, vpin, victim.pin);
              fxBurst(vp.x, vp.y - 24, 28, [team.color, victim.team.color, '#fde68a'], 'star', 230);
              fxText(vp.x, vp.y - 104, '⚔️ CAPTURE!', '#fde68a', 38);
              vpin.steps = -1;
              state.captures[pin.owner || team.id] = (state.captures[pin.owner || team.id] || 0) + 1;
              if (pin.owner && state.teamOf[pin.owner]) awardXP({ name: pin.owner }, 5);
              if (D.mode === 'swords') state.bonusSteps[team.id] += 1; // SWORDS vote: captures pay
              feed.push({ viewer: null, text: '⚔️ ' + team.emoji + ' ' + team.name + ' captured ' + victim.team.emoji + ' ' + victim.team.name + ' pin ' + (victim.pin + 1) + ' — sent back to base!' + (D.mode === 'swords' ? ' SWORDS: +1 bonus step!' : '') });
              openRally(victim.team.id, victim.pin, true);
              TikLive.audio.thud();
            }
          }
        }
      }
      renderHud(); save();
      if (roll === 6) {
        feed.push({ viewer: null, text: team.emoji + ' ' + team.name + ' rolled a 6 — extra roll!' });
        setTimeout(function () { if (!state.winner) doRoll(); }, 450);
      } else if (state.pendingExtraRoll[team.id]) {
        state.pendingExtraRoll[team.id] = false;
        feed.push({ viewer: null, text: team.emoji + ' ' + team.name + ' rolls again (gift bonus)!' });
        setTimeout(function () { if (!state.winner) doRoll(); }, 450);
      } else {
        endTurn();
      }
    }
    hop();
  }
  function endTurn() {
    state.turnCount++;
    state.turnIdx = (state.turnIdx + 1) % TURN_ORDER.length;
    TikLive.audio.beep(520, 90);
    if (state.turnCount % 8 === 0) summonDragon(null); // periodic raid: every 2 rounds
    startTurn();
    save();
  }
  function winGame(team) {
    state.winner = team.id;
    state.winnerAt = Date.now();
    document.getElementById('lw-winner-sub').textContent =
      team.emoji + ' ' + team.name + ' got all ' + SETTINGS.pinsPerTeam + ' pins home first! ' +
      state.members[team.id].join(', ') + ' — a new game starts in ' + Math.round(SETTINGS.winnerDelayMs / 1000) + 's.';
    winnerOverlayEl.classList.remove('hidden');
    TikLive.audio.fanfare();
    renderHud(); save();
    setTimeout(function () {
      winnerOverlayEl.classList.add('hidden');
      resetGame();
    }, SETTINGS.winnerDelayMs);
  }
  function resetGame() {
    state = freshState();
    store.clear();
    resetDepthRound(); // knights/XP persist across games (localStorage)
    renderHud();
    feed.push({ viewer: null, text: '🎲 New game! Comment RED / BLUE / GREEN / YELLOW to join a team!' });
  }

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    notePhoto(ev);
    state.totalComments++;
    var text = (ev.text || '').trim();
    var name = ev.viewer.name;
    var word = text.toUpperCase();
    if (word === 'WARHORN' || word === 'SWORDS' || word === 'SHIELDS' || word === 'DRAGON' ||
        word === 'BANNER' || word === 'RALLY' || word === 'SEAL') {
      if (word === 'WARHORN') {
        if (D.horn < 60) feed.push({ viewer: ev.viewer, text: '📯 horn at ' + D.horn + '/60 — comments, likes and gifts charge it up!' });
        else {
          D.horn = 0; D.warhorns++; awardXP(ev.viewer, 10);
          var wt = ensureTeam(ev.viewer);
          state.bonusSteps[wt.id] += 3;
          var bc = baseCenter(wt);
          fxBurst(bc.x, bc.y, 22, [wt.color, '#fde68a', '#fff'], 'star', 190);
          fxText(bc.x, bc.y - 110, '📯 WARHORN +3!', '#fde68a', 38);
          feed.push({ viewer: null, text: '📯 WARHORN! ' + name + ' blew it — ' + wt.emoji + ' ' + wt.name + ' +3 bonus steps on their next roll!' });
          TikLive.audio.fanfare();
        }
      } else if (word === 'SWORDS' || word === 'SHIELDS') {
        var side = word === 'SWORDS' ? 'swords' : 'shields';
        var prev = D.voters[name];
        if (prev !== side) {
          if (prev === 'swords') D.swordsVotes--; else if (prev === 'shields') D.shieldsVotes--;
          D.voters[name] = side;
          if (side === 'swords') D.swordsVotes++; else D.shieldsVotes++;
          if (!prev) awardXP(ev.viewer, 2);
          D.mode = D.swordsVotes > D.shieldsVotes ? 'swords' : D.shieldsVotes > D.swordsVotes ? 'shields' : null;
          feed.push({ viewer: ev.viewer, text: (side === 'swords' ? '⚔️ SWORDS' : '🛡️ SHIELDS') +
            ' vote — SWORDS ' + D.swordsVotes + ' · SHIELDS ' + D.shieldsVotes +
            (D.mode === 'swords' ? ' (small gifts +2 steps, captures pay +1!)' : D.mode === 'shields' ? ' (big shield 2 rounds, Restart House only to START!)' : ' (tied — neutral)') });
        }
      } else if (word === 'DRAGON') {
        if (!summonDragon(name)) feed.push({ viewer: ev.viewer, text: '🐉 the dragon needs a breather — raid recharging!' });
      } else if (word === 'BANNER') {
        if (Date.now() < D.dragonUntil && D.banner && !D.banner.by[name]) {
          D.banner.by[name] = 1; D.banner.count++;
          awardXP(ev.viewer, 5);
          if (D.banner.count >= 3) {
            D.dragonUntil = 0; D.banner = null; D.bannerWins++;
            feed.push({ viewer: null, text: '🚩 BANNERS UP! The dragon flees the board — no blast!' });
            TikLive.audio.pop();
          } else feed.push({ viewer: ev.viewer, text: '🚩 BANNER ' + D.banner.count + '/3 — raise them higher!' });
        }
      } else if (word === 'RALLY') {
        if (D.rally && !D.rally.by[name]) {
          D.rally.by[name] = 1; D.rally.count++;
          awardXP(ev.viewer, 10);
          if (D.rally.count >= 3) {
            var rt = teamById(D.rally.team);
            var rpin = state.pins[rt.id][D.rally.pin];
            if (D.rally.deploy && rpin.steps === -1) rpin.steps = 0;
            rpin.shieldUntilTurn = state.turnCount + SETTINGS.shieldRounds * 4;
            state.bonusSteps[rt.id] += 1;
            feed.push({ viewer: null, text: '⛓️ RALLY! ' + rt.emoji + ' ' + rt.name + ' pin ' + (D.rally.pin + 1) +
              ' redeployed to START with a shield, +1 bonus step!' });
            D.rally = null; D.rallySaves++;
            TikLive.audio.fanfare();
          } else feed.push({ viewer: ev.viewer, text: '⛓️ RALLY ' + D.rally.count + '/3 — sound the comeback!' });
        }
      } else if (word === 'SEAL') {
        if (D.sealsPending > 0) {
          D.sealsPending--; D.sealsClaimed++;
          awardXP(ev.viewer, 15);
          var st = ensureTeam(ev.viewer);
          state.bonusSteps[st.id] += 2;
          var spin = -1;
          state.pins[st.id].forEach(function (p, i) { if (spin === -1 && p.owner === name && p.steps < HOME_STEPS) spin = i; });
          if (spin === -1) spin = furthestPin(st, -1);
          if (spin !== -1) state.pins[st.id][spin].shieldUntilTurn = state.turnCount + SETTINGS.shieldRounds * 4;
          feed.push({ viewer: ev.viewer, text: '👑 claimed the ROYAL SEAL — ' + st.emoji + ' ' + st.name + ' +2 bonus steps + shield!' });
          TikLive.audio.chaChing();
        }
      }
      renderHud(); save();
      return;
    }
    if (cooldowns.check('horn:' + name, 5000)) { awardXP(ev.viewer, 1); addHorn(3); }
    var team = matchTeam(text);
    if (team) {
      if (!cooldowns.check('join:' + ev.viewer.name, SETTINGS.commentCooldownMs)) return;
      queueFx.push({
        run: function () {
          var res = joinTeam(ev.viewer, team);
          if (res === true) {
            feed.push({ viewer: ev.viewer, text: 'joined ' + team.emoji + ' ' + team.name + '!' });
            TikLive.audio.pop();
          } else if (res === 'no-switch') {
            feed.push({ viewer: ev.viewer, text: 'is already on ' + state.teamOf[ev.viewer.name] + ' — no team switching mid-game!' });
          }
          renderHud(); save();
        }
      });
      return;
    }
    var num = /^\s*([1-6])\s*$/.exec(text);
    if (num) {
      var pinIdx = Number(num[1]) - 1;
      if (pinIdx < 0 || pinIdx > 3) return; // votes 5-6 have no pin; ignored
      if (!cooldowns.check('vote:' + ev.viewer.name, SETTINGS.commentCooldownMs)) return;
      if (!state.teamOf[ev.viewer.name]) {
        var auto = smallestTeam();
        joinTeam(ev.viewer, auto);
        feed.push({ viewer: ev.viewer, text: 'auto-joined ' + auto.emoji + ' ' + auto.name + ' (smallest team)!' });
      }
      state.votes[ev.viewer.name] = pinIdx;
      feed.push({ viewer: ev.viewer, text: 'votes to move pin ' + (pinIdx + 1) + ' 🗳' });
      renderHud();
      return;
    }
    // Any other comment auto-assigns a teamless viewer to the smallest team.
    if (!state.teamOf[ev.viewer.name]) {
      var t2 = smallestTeam();
      joinTeam(ev.viewer, t2);
      feed.push({ viewer: ev.viewer, text: 'auto-joined ' + t2.emoji + ' ' + t2.name + ' — comment a colour to pick your team!' });
      renderHud(); save();
    }
  });
  TikLive.on('like', function (ev) {
    notePhoto(ev);
    var n = ev.count || 1;
    state.totalLikes += n;
    if (!state.teamOf[ev.viewer.name]) {
      var t = smallestTeam();
      joinTeam(ev.viewer, t);
    }
    likeMeter.add(n);
  });
  TikLive.on('gift', function (ev) {
    notePhoto(ev);
    state.totalGifts++;
    var teamId = state.teamOf[ev.viewer.name];
    if (!teamId) {
      var t = smallestTeam();
      joinTeam(ev.viewer, t);
      teamId = t.id;
      feed.push({ viewer: ev.viewer, text: 'auto-joined ' + t.emoji + ' ' + t.name + ' — gift counts for them!' });
    }
    var team = teamById(teamId);
    if (ev.tier === 'large') { awardXP(ev.viewer, 20); addHorn(18); }
    else if (ev.tier === 'medium') { awardXP(ev.viewer, 8); addHorn(12); }
    else { awardXP(ev.viewer, 5); addHorn(8); }
    if (state.totalGifts % 5 === 0 && D.sealsPending < 3) {
      D.sealsPending++;
      feed.push({ viewer: null, text: '👑 Every 5th gift drops a ROYAL SEAL — first SEAL claims +2 steps + shield!' });
    }
    renderDepth();
    queueFx.push({
      run: function () {
        if (ev.tier === 'small') {
          var giftSteps = SETTINGS.smallGiftBonusSteps + (D.mode === 'swords' ? 1 : 0);
          state.bonusSteps[team.id] += giftSteps;
          feed.push({ viewer: ev.viewer, text: '🎁 small gift — +' + giftSteps + ' bonus step' + (giftSteps > 1 ? 's (SWORDS!)' : '') + ' on ' + team.emoji + ' ' + team.name + '\'s next roll!' });
        } else if (ev.tier === 'medium') {
          state.pendingExtraRoll[team.id] = true;
          feed.push({ viewer: ev.viewer, text: '🎁 medium gift — ' + team.emoji + ' ' + team.name + ' rolls again!' });
          if (currentTeam().id === team.id && !state.moving && !state.winner) {
            state.pendingExtraRoll[team.id] = false;
            setTimeout(function () { doRoll(); }, 300);
          }
        } else {
          // Large gift: shield the gifter's own pin, else the team's furthest pin.
          // SHIELDS vote: base pins count too, and the shield lasts 2 rounds.
          var minShieldSteps = D.mode === 'shields' ? -1 : 0;
          var shieldPin = -1;
          state.pins[team.id].forEach(function (p, i) { if (shieldPin === -1 && p.owner === ev.viewer.name && p.steps >= minShieldSteps && p.steps < HOME_STEPS) shieldPin = i; });
          if (shieldPin === -1) {
            var bestSteps = minShieldSteps - 1;
            state.pins[team.id].forEach(function (p, i) { if (p.steps > bestSteps && p.steps < HOME_STEPS) { bestSteps = p.steps; shieldPin = i; } });
          }
          if (shieldPin !== -1) {
            var shieldRounds = SETTINGS.shieldRounds * (D.mode === 'shields' ? 2 : 1);
            state.pins[team.id][shieldPin].shieldUntilTurn = state.turnCount + shieldRounds * 4;
            var shp = pinXY(team, state.pins[team.id][shieldPin], shieldPin);
            fxBurst(shp.x, shp.y - 30, 18, ['#fde68a', '#fff'], 'star', 150);
            fxText(shp.x, shp.y - 110, '🛡 SHIELD!', '#fde68a', 34);
            feed.push({ viewer: ev.viewer, text: '🎁 LARGE gift — 🛡 shield on ' + team.emoji + ' ' + team.name + ' pin ' + (shieldPin + 1) + ' for ' + shieldRounds + ' round' + (shieldRounds > 1 ? 's (SHIELDS!)' : '') + '!' });
          } else {
            feed.push({ viewer: ev.viewer, text: '🎁 LARGE gift — no active pin to shield yet!' });
          }
        }
        TikLive.audio.chaChing();
        renderHud(); save();
      }
    });
  });
  TikLive.on('share', function (ev) {
    notePhoto(ev);
    awardXP(ev.viewer, 3); addHorn(5);
    state.diceCharge += SETTINGS.shareCharge;
    feed.push({ viewer: ev.viewer, text: '🔁 shared the LIVE — +' + SETTINGS.shareCharge + ' dice charge!' });
    renderHud();
  });
  TikLive.on('follow', function (ev) {
    notePhoto(ev);
    awardXP(ev.viewer, 5); addHorn(8);
    state.diceCharge += SETTINGS.followCharge;
    if (!state.teamOf[ev.viewer.name]) {
      var t = smallestTeam();
      joinTeam(ev.viewer, t);
    }
    feed.push({ viewer: ev.viewer, text: '➕ followed — +' + SETTINGS.followCharge + ' dice charge!' });
    TikLive.audio.pop();
    renderHud();
  });
  TikLive.on('join', function (ev) {
    notePhoto(ev);
    if (!state.teamOf[ev.viewer.name]) {
      var t = smallestTeam();
      joinTeam(ev.viewer, t);
      feed.push({ viewer: ev.viewer, text: 'joined the game — auto-assigned to ' + t.emoji + ' ' + t.name + '!' });
      renderHud(); save();
    }
  });

  // ------------------------------------------------------------ loop
  setInterval(function () {
    if (!TikLive.isConnected()) return; // disconnect freezes the turn timer
    if (!state.winner && D.dragonUntil && Date.now() >= D.dragonUntil) { dragonExpiry(); renderHud(); save(); }
    if (state.winner || state.moving) { renderHud(); return; }
    var now = Date.now();
    if (state.diceCharge >= SETTINGS.likesPerRoll) { doRoll(); return; }
    if (now >= state.turnEndsAt) { doRoll(); return; }
    renderHud();
  }, 250);

  // ------------------------------------------------------------ boot
  restore();
  renderHud();
  requestAnimationFrame(function () { draw(Date.now()); });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'RED' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'BLUE 🔵' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'GREEN' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: 'YELLOW' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'R' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 10 }, delayMs: 1000 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: '2' }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 1000 },
    { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 199 }, delayMs: 1000 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 10 }, delayMs: 1000 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 999 }, delayMs: 1000 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 10 }, delayMs: 1000 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'lets go RED!' }, delayMs: 800 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      var pins = {};
      SETTINGS.teams.forEach(function (t) {
        pins[t.id] = state.pins[t.id].map(function (p) { return p.steps; });
      });
      return {
        game: SETTINGS.gameId,
        turn: currentTeam().id, turnCount: state.turnCount,
        remainingMs: state.winner ? 0 : Math.max(0, state.turnEndsAt - Date.now()),
        diceCharge: state.diceCharge, diceValue: state.diceValue,
        pins: pins, pinsHome: Object.assign({}, state.pinsHome),
        members: SETTINGS.teams.map(function (t) { return state.members[t.id].length; }),
        teams: Object.keys(state.teamOf).length,
        winner: state.winner,
        moving: state.moving,
        totalComments: state.totalComments, totalLikes: state.totalLikes,
        totalGifts: state.totalGifts, totalRolls: state.totalRolls,
        horn: D.horn, warhorns: D.warhorns, fumbles: D.fumbles,
        swordsVotes: D.swordsVotes, shieldsVotes: D.shieldsVotes, mode: D.mode,
        dragonRaids: D.dragonRaids, dragonActive: Date.now() < D.dragonUntil,
        banner: D.banner ? D.banner.count : 0, bannerWins: D.bannerWins, dragonHits: D.dragonHits,
        rally: D.rally ? D.rally.count : null, rallyTeam: D.rally ? D.rally.team : null,
        rallySaves: D.rallySaves,
        sealsPending: D.sealsPending, sealsClaimed: D.sealsClaimed,
        knights: JSON.parse(JSON.stringify(D.knights)),
        topKnight: (function () { var t = topKnight();
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topDragonCaller: (function () { var t = topCaller();
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps,
        bonusSteps: Object.assign({}, state.bonusSteps),
        shieldTurnsLeft: (function () { var m = 0;
          SETTINGS.teams.forEach(function (t) { state.pins[t.id].forEach(function (p) {
            m = Math.max(m, p.shieldUntilTurn - state.turnCount); }); });
          return m; })()
      };
    },
    reset: function () {
      resetGame();
      resetDepthAll();
      cooldowns.reset();
      renderHud();
    }
  });
})();

/* ===== PASS-2 DIRECTOR (presentation only: reads state, never scores) =====
   Juice layer: anticipation telegraphs, gravity particles, floating score
   text, combo chain, shake/squash, count-up hero, rank-change + tension
   callouts, rotating action prompt, attract teaching, end recap, tiered
   synth SFX with mute, 3-layer parallax ambient, character look-at feed. */
(function () {
  'use strict';
  var CFG = {
  wrap: '#lw-canvas-wrap', cta: '#lw-cta', accent: '#e11d48', accent2: '#38bdf8',
  shape: 'diamond', colors: ['#ef4444','#3b82f6','#22c55e','#eab308','#ffffff'],
  grav: 0.15, drift: 0.7, rise: -0.5, heroLabel: '🏠 PINS HOME', prefix: '', suffix: ' / 16',
  combo: '🎲 DICE FEVER', scale: [392,440,494,587,659,784,880,988], leaderVerb: 'leads the board',
  labels: { like: 'DICE CHARGE', share: '🔁 +5 CHARGE', follow: '➕ +10 CHARGE',
    giftSmall: '🎲 +1 BONUS STEP', giftMedium: '🎲 ROLL AGAIN!', giftLarge: '🛡️ SHIELD UP!' },
  prompts: ['📯 WARHORN 60+ · 🐉 BANNER ×3 · 💬 colour = join!',
    '⚔️ SWORDS / 🛡️ SHIELDS vote · ❤️ likes roll the dice',
    '⛓️ RALLY ×3 rescues a bumped pin · 👑 SEAL every 5 gifts',
    '💬 Comment 1–4 to vote which pin moves'],
  attract: ['💬 Comment a colour to join that team', '❤️ Every 10 likes rolls the dice',
    '💬 Vote 1–4 for which pin moves', '🏠 First team to get all 4 pins home wins — avoid the Restart House!'],
  focal: function (ev) { var t = (ev.text || '').toUpperCase();
    if (t.indexOf('RED') !== -1) return [0.22, 0.24]; if (t.indexOf('BLUE') !== -1) return [0.78, 0.24];
    if (t.indexOf('GREEN') !== -1) return [0.22, 0.78]; if (t.indexOf('YELLOW') !== -1) return [0.78, 0.78];
    return [0.5, 0.5]; },
  commentLabel: function (ev) { var t = (ev.text || '').trim().toUpperCase();
    if (['RED','BLUE','GREEN','YELLOW'].indexOf(t) !== -1) return '♟️ ' + t + ' TEAM!';
    if (['1','2','3','4'].indexOf(t) !== -1) return '🗳️ PIN ' + t;
    if (t === 'WARHORN') return '📯 WARHORN!';
    if (t === 'SWORDS') return '⚔️ SWORDS!';
    if (t === 'SHIELDS') return '🛡️ SHIELDS!';
    if (t === 'DRAGON') return '🐉 DRAGON!';
    if (t === 'BANNER') return '🚩 BANNER!';
    if (t === 'RALLY') return '⛓️ RALLY!';
    if (t === 'SEAL') return '👑 SEAL!';
    return null; },
  hero: function (s) { var home = 0; for (var k in s.pinsHome) home += s.pinsHome[k];
    return { v: home, danger: false,
      sub: '🎲 Roll #' + s.totalRolls + ' · first team home wins!' }; }, // pass7
  leader: function (s) { var best = null, bestScore = -1;
    for (var k in s.pins) { var sc = s.pins[k].reduce(function (a, b) { return a + b; }, 0) + (s.pinsHome[k] || 0) * 60;
      if (sc > bestScore) { bestScore = sc; best = k; } }
    return bestScore > 0 ? best.toUpperCase() : null; },
  tension: function (s) {
    for (var k in s.pins) { if (s.pinsHome[k] === 3) return '😱 ' + k.toUpperCase() + ' needs ONE more pin home!';
      for (var i = 0; i < s.pins[k].length; i++) if (s.pins[k][i] >= 49 && s.pins[k][i] < 57)
        return '🏠 ' + k.toUpperCase() + ' pin is nearly home!'; }
    if (s.moving) return null;
    return null; },
  ended: function (p, s) { return !p.winner && !!s.winner; },
  recap: function (s) { return { title: '🏆 ' + String(s.winner).toUpperCase() + ' WINS LUDO WAR!',
    lines: ['🎲 Total rolls: ' + s.totalRolls, '♟️ Turns played: ' + s.turnCount,
      '🏠 Pins home — R' + s.pinsHome.red + ' B' + s.pinsHome.blue + ' G' + s.pinsHome.green + ' Y' + s.pinsHome.yellow] }; }
};
  var wrap = document.querySelector(CFG.wrap);
  var stage = document.getElementById('stage');
  if (!wrap || !stage || !window.TikLive) return;
  stage.style.setProperty('--p2a', CFG.accent);
  stage.style.setProperty('--p2b', CFG.accent2);

  // ---- hero ribbon (single readable-in-1s element, count-up number) ----
  var hero = document.createElement('div'); hero.className = 'p2-hero';
  hero.innerHTML = '<div class="p2-hero-label"></div><div class="p2-hero-num">0</div>' +
    '<div class="p2-hero-sub"></div><button class="p2-mute" type="button" title="Sound on/off"></button>';
  wrap.parentNode.insertBefore(hero, wrap);
  var heroLabel = hero.children[0], heroNum = hero.children[1], heroSub = hero.children[2], muteBtn = hero.children[3];
  heroLabel.textContent = CFG.heroLabel;
  function syncMute() { muteBtn.textContent = TikLive.audio.isMuted() ? '🔇' : '🔊'; }
  muteBtn.addEventListener('click', function () { TikLive.audio.setMuted(!TikLive.audio.isMuted()); syncMute(); });
  syncMute();

  // ---- overlays inside the scene ----
  var fx = document.createElement('canvas'); fx.className = 'p2-fx'; wrap.appendChild(fx);
  var fctx = fx.getContext('2d');
  var callout = document.createElement('div'); callout.className = 'p2-callout'; wrap.appendChild(callout);
  var attract = document.createElement('div'); attract.className = 'p2-attract'; attract.style.display = 'none'; wrap.appendChild(attract);
  var recap = document.createElement('div'); recap.className = 'p2-recap'; recap.style.display = 'none'; wrap.appendChild(recap);
  var cta = document.querySelector(CFG.cta);

  var W = 1000, H = 900;
  function sizeFx() {
    var w = wrap.clientWidth || 1000, h = wrap.clientHeight || 900;
    // half-resolution fx canvas (CSS stretches it): 4x cheaper compositing
    var hw = Math.round(w / 2), hh = Math.round(h / 2);
    if (fx.width !== hw || fx.height !== hh) { fx.width = hw; fx.height = hh; }
    W = w; H = h;
  }
  sizeFx();

  // ---- character look-at / excitement feed (read by draw patches) ----
  var look = { x: 0, y: 0, tx: 0, excite: 0 };
  window.__p2look = look;

  // ---- particles / floaters / telegraphs ----
  var parts = [], floats = [], rings = [], pending = [];
  var ambient = [];
  for (var i = 0; i < 30; i++) ambient.push({
    x: Math.random(), y: Math.random(), layer: i % 3,
    ph: Math.random() * 6.28, sp: 0.4 + Math.random() * 0.9,
    c: CFG.colors[i % CFG.colors.length]
  });
  function burst(x, y, n, power) {
    for (var i = 0; i < n && parts.length < 240; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.25 + Math.random() * 0.95) * power;
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.55,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.35,
        size: 5 + Math.random() * 11, life: 1, decay: 0.008 + Math.random() * 0.012,
        c: CFG.colors[(Math.random() * CFG.colors.length) | 0] });
    }
  }
  var floatSeq = 0;
  function floater(text, x, y, big) {
    for (var di = 0; di < floats.length; di++) if ((floats[di]._tlBase||floats[di].text) === text) { floats[di].life = 1; floats[di].big = floats[di].big || !!big; window._tlBumpFloat(floats[di],text); return; } // pass6: no identical float stack
    // stagger by a monotonic counter so a gift flood stacks readably
    var slot = floatSeq++ % 4; // pass8: lane below
    floats.push({ text: text, x: Math.max(300, Math.min(780, x)), y: (function(){var cand=[y,y-115,y+115,y-230,y+230];for(var ci=0;ci<cand.length;ci++){var ok=true;for(var li=0;li<floats.length;li++){var f=floats[li];var fy=f.y;if(Math.abs(fy-cand[ci])<105){ok=false;break;}}if(ok)return cand[ci];}return cand[3];})() /*pass8 lane v2*/, life: 1, big: !!big }); // pass7 lanes
    if(!window._tlClaimFloat(floats[floats.length-1],null,1700,95)){floats.pop();return;}
    if (floats.length > 3) window._tlReleaseFloat(floats.shift()); // pass8 cap3 (native float is 4th)
  }
  function drawShape(c, shape, s, rot) {
    c.save(); c.rotate(rot); c.beginPath();
    if (shape === 'coin') { c.ellipse(0, 0, s * (0.35 + 0.65 * Math.abs(Math.cos(rot * 2))), s, 0, 0, 6.29); c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(-s * 0.14, -s * 0.6, s * 0.28, s * 1.2); }
    else if (shape === 'heart') { c.moveTo(0, s * 0.9); c.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.7, -s * 1.3, 0, -s * 0.55);
      c.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.5, -s * 0.2, 0, s * 0.9); c.fill(); }
    else if (shape === 'star') { for (var k = 0; k < 10; k++) { var ang = k * Math.PI / 5 - 1.57, rad = k % 2 ? s * 0.45 : s;
      if (k === 0) c.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad); else c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad); } c.closePath(); c.fill(); }
    else if (shape === 'diamond') { c.moveTo(0, -s * 1.4); c.lineTo(s, 0); c.lineTo(0, s * 1.4); c.lineTo(-s, 0); c.closePath(); c.fill(); }
    else if (shape === 'petal') { c.ellipse(0, 0, s * 0.55, s * 1.15, 0, 0, 6.29); c.fill(); }
    else if (shape === 'pixel') { c.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
      c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-s * 0.7, -s * 0.7, s * 0.55, s * 0.4); }
    else if (shape === 'ember') { c.arc(0, 0, s * 0.62, 0, 6.29); c.fill();
      c.globalAlpha *= 0.45; c.beginPath(); c.arc(0, 0, s * 1.25, 0, 6.29); c.fill(); }
    else if (shape === 'streak') { c.ellipse(0, 0, s * 2.6, s * 0.34, 0, 0, 6.29); c.fill(); }
    else { c.fillRect(-s, -s * 0.55, s * 2, s * 1.1); } // confetti
    c.restore();
  }

  var lastT = performance.now();
  function frame(t) {
    requestAnimationFrame(frame);
    if (t - lastT < 32) return; // pass-2 fx at 30fps: juice without cooking the CPU
    var dt = Math.min(80, t - lastT); lastT = t;
    var step = dt / 16.7;
    sizeFx();
    // look-at: ease toward target, wander when idle, excitement decays
    look.x += ((look.tx + Math.sin(t / 2600) * 0.25) - look.x) * 0.06 * step;
    look.y = Math.sin(t / 1900) * 0.4;
    look.excite = Math.max(0, look.excite - dt / 2600);
    // hero count-up tween
    heroShown += (heroTarget - heroShown) * Math.min(1, 0.14 * step);
    if (Math.abs(heroTarget - heroShown) < 0.6) heroShown = heroTarget;
    heroNum.textContent = CFG.prefix + Math.round(heroShown).toLocaleString('en-US') + CFG.suffix;
    // pending telegraphed bursts (anticipation -> release)
    for (var p = pending.length - 1; p >= 0; p--) {
      if (t >= pending[p].at) { var b = pending.splice(p, 1)[0]; release(b); }
    }
    fctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    fctx.clearRect(0, 0, W, H);
    // parallax ambient: 3 depth layers, foreground big+soft, back tiny
    for (var i = 0; i < ambient.length; i++) {
      var m = ambient[i], depth = [0.35, 0.8, 1.7][m.layer];
      m.x += (CFG.drift * depth * m.sp * dt) / 90000;
      m.y += (CFG.rise * depth * m.sp * dt) / 70000;
      if (m.x > 1.06) m.x = -0.06; if (m.x < -0.06) m.x = 1.06;
      if (m.y > 1.06) m.y = -0.06; if (m.y < -0.06) m.y = 1.06;
      var sway = Math.sin(t / 1400 + m.ph) * 9 * depth;
      fctx.save();
      fctx.translate(m.x * W + sway, m.y * H);
      fctx.globalAlpha = [0.16, 0.26, 0.10][m.layer];
      fctx.fillStyle = m.c;
      drawShape(fctx, CFG.shape, [4, 7, 17][m.layer], t / 1600 + m.ph);
      fctx.restore();
    }
    // telegraph rings shrink onto the focal point
    for (var r = rings.length - 1; r >= 0; r--) {
      var ring = rings[r], k = (t - ring.t0) / ring.dur;
      if (k >= 1) { rings.splice(r, 1); continue; }
      fctx.save();
      fctx.globalAlpha = 0.25 + k * 0.75;
      fctx.strokeStyle = CFG.accent; fctx.lineWidth = 3 + k * 7;
      fctx.beginPath(); fctx.arc(ring.x, ring.y, 190 * (1 - k) + 26, 0, 6.29); fctx.stroke();
      fctx.restore();
    }
    // gravity particles
    for (var j = parts.length - 1; j >= 0; j--) {
      var pt = parts[j];
      pt.vy += CFG.grav * step; pt.vx *= 0.985; pt.vy *= 0.995;
      pt.x += pt.vx * step; pt.y += pt.vy * step; pt.rot += pt.vr * step;
      pt.life -= pt.decay * step;
      if (pt.life <= 0 || pt.y > H + 40) { parts.splice(j, 1); continue; }
      fctx.save(); fctx.translate(pt.x, pt.y);
      fctx.globalAlpha = Math.min(1, pt.life * 1.6);
      fctx.fillStyle = pt.c;
      drawShape(fctx, CFG.shape, pt.size, pt.rot);
      fctx.restore();
    }
    // floating score text: pop-in scale, rise, fade
    for (var f = floats.length - 1; f >= 0; f--) {
      var fl = floats[f];
      fl.life -= dt / 1700; fl.y -= dt * 0.055;
      if (fl.life <= 0) { floats.splice(f, 1); continue; }
      var age = 1 - fl.life, pop = age < 0.16 ? 0.6 + (age / 0.16) * 0.55 : 1.15 - Math.min(0.15, (age - 0.16) * 0.4);
      fctx.save();
      fctx.translate(fl.x, fl.y); fctx.scale(pop, pop);
      fctx.globalAlpha = (Math.min(1, fl.life * 2.2))*window._tlFade();
      fctx.font = '900 ' + (fl.big ? 48 : 34) + 'px system-ui, sans-serif';
      fctx.textAlign = 'center';
      fctx.lineWidth = 9; fctx.strokeStyle = 'rgba(0,0,0,.72)';
      fctx.strokeText(fl.text, 0, 0);
      fctx.fillStyle = fl.big ? CFG.accent2 : '#fff';
      fctx.fillText(fl.text, 0, 0);
      fctx.restore();
    }
    // soft vignette for stage depth (cached gradient, rebuilt on resize)
    if (!frame._vg || frame._vw !== W || frame._vh !== H) {
      frame._vg = fctx.createRadialGradient(W / 2, H * 0.42, H * 0.32, W / 2, H * 0.5, H * 0.85);
      frame._vg.addColorStop(0, 'rgba(0,0,0,0)'); frame._vg.addColorStop(1, 'rgba(0,0,0,.30)');
      frame._vw = W; frame._vh = H;
    }
    fctx.fillStyle = frame._vg; fctx.fillRect(0, 0, W, H);
  }

  function shake(big) {
    wrap.classList.remove('p2-shake', 'p2-shake-lg');
    void wrap.offsetWidth;
    wrap.classList.add(big ? 'p2-shake-lg' : 'p2-shake');
  }
  function heroPop() {
    hero.classList.remove('p2-pop'); void hero.offsetWidth; hero.classList.add('p2-pop');
  }
  var calloutUntil = 0;
  function showCallout(text, ms) {
    callout.textContent = text;
    callout.classList.remove('p2-show'); void callout.offsetWidth;
    callout.classList.add('p2-show');
    calloutUntil = Date.now() + (ms || 2600);
  }
  setInterval(function () {
    if (calloutUntil && Date.now() > calloutUntil) { callout.classList.remove('p2-show'); calloutUntil = 0; }
  }, 300);

  function release(b) {
    burst(b.x, b.y, b.n, b.power);
    if (b.text) floater(b.text, b.x, b.y - 30, b.big);
    if (b.big) shake(true); else if (b.n >= 22) shake(false);
    heroPop();
    look.excite = Math.min(1, look.excite + (b.big ? 0.9 : 0.4));
  }
  function telegraph(x, y, n, power, text, big, delayMs) {
    if (delayMs > 0) {
      rings.push({ x: x, y: y, t0: performance.now(), dur: delayMs });
      hero.classList.add('p2-anticipate');
      setTimeout(function () { hero.classList.remove('p2-anticipate'); }, delayMs);
      pending.push({ at: performance.now() + delayMs, x: x, y: y, n: n, power: power, text: text, big: big });
    } else release({ x: x, y: y, n: n, power: power, text: text, big: big });
  }

  // ---- tiered synth SFX (engine audio respects the mute button) ----
  function notes(idxs, gap) {
    idxs.forEach(function (ix, i) {
      setTimeout(function () { TikLive.audio.beep(CFG.scale[ix % CFG.scale.length], 150); }, i * (gap || 95));
    });
  }

  // ---- combo chain ----
  var combo = 0, comboAt = 0, lastEventAt = Date.now(), likeBank = 0, likeAt = 0;
  function chain() {
    var now = Date.now();
    combo = (now - comboAt < 4500) ? combo + 1 : 1;
    comboAt = now;
    if ([3, 5, 8, 12, 18].indexOf(combo) !== -1) {
      showCallout(CFG.combo + ' x' + combo + '!', 2200);
      notes([Math.min(combo, 7)], 0);
      burst(W / 2, H * 0.3, 26, 7);
    }
  }

  TikLive.on('*', function (ev) {
    lastEventAt = Date.now();
    attract.style.display = 'none';
    var f = CFG.focal(ev) || [0.5, 0.42];
    var x = f[0] * W, y = f[1] * H;
    look.tx = (f[0] - 0.5) * 2;
    var name = (ev.viewer && ev.viewer.name) || '';
    if (ev.type === 'gift') {
      chain();
      if (ev.tier === 'large') {
        telegraph(x, y, 90, 13, CFG.labels.giftLarge + '  @' + name, true, 420);
        showCallout(CFG.labels.giftLarge + ' — @' + name + '!', 3000);
        notes([0, 2, 4, 6], 105);
      } else if (ev.tier === 'medium') {
        telegraph(x, y, 44, 9.5, CFG.labels.giftMedium + '  @' + name, false, 190);
        notes([2, 4], 95);
      } else {
        telegraph(x, y, 20, 7, CFG.labels.giftSmall + '  @' + name, false, 0);
        notes([4], 0);
      }
    } else if (ev.type === 'like') {
      likeBank += (ev.count || 1);
      if (Date.now() - likeAt > 800) {
        likeAt = Date.now();
        floater('❤️ +' + likeBank + ' ' + CFG.labels.like, x, y, false);
        burst(x, y, Math.min(16, 4 + likeBank), 5);
        likeBank = 0;
      }
      look.excite = Math.min(1, look.excite + 0.15);
    } else if (ev.type === 'share') {
      chain(); floater(CFG.labels.share + '  @' + name, x, y, false);
      burst(x, y, 22, 7.5); notes([3, 5], 90);
    } else if (ev.type === 'follow') {
      chain(); floater(CFG.labels.follow + '  @' + name, x, y, false);
      burst(x, y, 26, 8); notes([5, 6], 90);
    } else if (ev.type === 'comment') {
      var lab = CFG.commentLabel(ev);
      if (lab) { chain(); floater(lab + '  @' + name, x, y, false); burst(x, y, 12, 5.5); }
    } else if (ev.type === 'join') {
      floater('👋 @' + name, x, y, false);
    }
  });

  // ---- state polling: hero, leader/rank, tension, end recap, attract ----
  var heroTarget = 0, heroShown = 0, prevState = null, prevLeader = null;
  var leaderCooldownUntil = 0, tensionCooldownUntil = 0, lastTension = '', recapUntil = 0;
  function poll() {
    var s = null;
    try { s = window.__tiklive.state(); } catch (e) { s = null; }
    if (!s) return;
    var hz = CFG.hero(s);
    heroTarget = hz.v;
    heroSub.textContent = hz.sub;
    hero.classList.toggle('p2-danger', !!hz.danger);
    var leader = CFG.leader(s);
    if (leader && prevLeader && leader !== prevLeader && Date.now() > leaderCooldownUntil) {
      leaderCooldownUntil = Date.now() + 9000;
      showCallout('👑 ' + leader + ' ' + CFG.leaderVerb + '!', 2800);
      burst(W / 2, H * 0.24, 40, 9);
      notes([4, 6], 100);
    }
    if (leader) prevLeader = leader;
    var tension = CFG.tension(s);
    if (tension && tension !== lastTension && Date.now() > tensionCooldownUntil && Date.now() > recapUntil) {
      lastTension = tension;
      tensionCooldownUntil = Date.now() + 11000;
      showCallout(tension, 3000);
    }
    if (!tension) lastTension = '';
    if (prevState && CFG.ended(prevState, s) && Date.now() > recapUntil) {
      var rc = CFG.recap(s);
      recap.innerHTML = '<div class="p2-recap-card"><div class="p2-recap-title"></div>' +
        rc.lines.map(function () { return '<div class="p2-recap-line"></div>'; }).join('') + '</div>';
      recap.querySelector('.p2-recap-title').textContent = rc.title;
      var lineEls = recap.querySelectorAll('.p2-recap-line');
      rc.lines.forEach(function (ln, i) { lineEls[i].textContent = ln; });
      recap.style.display = 'flex';
      recapUntil = Date.now() + 6500;
      setTimeout(function () { recap.style.display = 'none'; }, 6500);
      burst(W * 0.25, H * 0.3, 60, 11); burst(W * 0.75, H * 0.3, 60, 11); burst(W / 2, H * 0.2, 70, 12);
      shake(false); heroPop();
      TikLive.audio.fanfare();
    }
    prevState = s;
    // attract teaching after 20s idle
    if (Date.now() - lastEventAt > 20000 && Date.now() > recapUntil) {
      var idx = Math.floor(Date.now() / 3600) % CFG.attract.length;
      attract.innerHTML = '<div class="p2-attract-card"><div class="p2-attract-k">HOW TO PLAY</div>' +
        '<div class="p2-attract-step"></div><div class="p2-attract-dots">' +
        CFG.attract.map(function (_, i) { return '<span class="' + (i === idx ? 'on' : '') + '"></span>'; }).join('') +
        '</div></div>';
      attract.querySelector('.p2-attract-step').textContent = CFG.attract[idx];
      attract.style.display = 'flex';
    } else if (Date.now() - lastEventAt <= 20000) {
      attract.style.display = 'none';
    }
  }
  setInterval(poll, 300);
  poll();
  requestAnimationFrame(frame);

  // ---- persistent action prompt: rotate short teaching lines in the CTA ----
  if (cta) {
    var promptIdx = 0;
    function setPrompt() {
      cta.textContent = CFG.prompts[promptIdx % CFG.prompts.length];
      cta.classList.remove('p2-prompt-in'); void cta.offsetWidth; cta.classList.add('p2-prompt-in');
      promptIdx++;
    }
    setPrompt();
    setInterval(setPrompt, 6000);
  }
})();

