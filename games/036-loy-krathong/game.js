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
/* Loy Krathong — a night river at a Thai temple fair. Gifts float krathongs
   full of coins downstream; swimmers, hook poles and boats collect them.
   Most coins at the round end is crowned River Star. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  // Every suggested default from the prompt is editable here.
  var SETTINGS = {
    gameId: '036-loy-krathong',
    roundMs: 45000,         // round length. TEST-FRIENDLY default so the harness
                            // sees a round end; set to 3*60*1000 (3 minutes) for
                            // a real live stream.
    intermissionMs: 8000,   // fireworks pause between rounds. Real stream: 15000.
    riverCap: 40,           // max krathongs on the river; excess gifts queue
    trickleMs: 4000,        // ambient krathong spawn interval (river never empty)
    ambientCoins: 10,       // coins on an ambient (trickle) krathong
    giftCoins: { small: 10, medium: 50, large: 200 }, // coins per gift tier
    riverSpeed: 42,         // base downstream drift, px/s
    goldenSpeed: 72,        // large (golden) krathongs drift faster, px/s
    collectorSpeed: { swim: 58, hook: 95, boat: 135 }, // collector move speed, px/s
    collectorRadius: { swim: 48, hook: 210, boat: 62 }, // catch / reach radius, px
    boatCapacity: 3,        // krathongs a boat carries before its catch pause
    catchCooldownMs: 1500,  // pause after a collector fills its capacity
    likesPerBoost: 25,      // every N likes from one viewer = current boost
    boostMs: 2000,          // how long a current boost pushes krathongs
    likeSpeedNudge: 1.15,   // each like nudges the liker's collector speed x1.15 briefly
    lanternMs: 30000,       // follow: lantern doubles collection radius for this long
    npcCollectors: [        // NPC collectors keep the river alive in an empty room
      { name: 'Nok', type: 'swim' },
      { name: 'Chai', type: 'boat' }
    ],
    commentCooldownMs: 5000, // per-viewer cooldown on collector commands
    leaderboardRows: 5
  };
  var RIVER = { x0: 150, x1: 930, top: -50, bottom: 1200 }; // river bounds on canvas
  var CANVAS_W = 1080, CANVAS_H = 1150;

  // ------------------------------------------------------------ state
  function freshState() {
    return {
      round: 1,
      phase: 'river',           // river | intermission
      roundEndsAt: Date.now() + SETTINGS.roundMs,
      phaseEndsAt: 0,
      krathongs: [],            // {id, x, y, vy, coins, kind, gifter, sway, pulledBy}
      queue: [],                // gift krathongs waiting for a river slot
      collectors: [],           // {name, photoUrl, type, x, y, side, coins, catches, carried, cooldownUntil, lanternUntil, pendingType, npc, firstCatchAt, speedUntil, speedMul}
      particles: [],            // fireworks / coin pops / fireflies {x,y,vx,vy,life,maxLife,color,size,kind}
      riverStar: null,          // last round's winner name
      riverStarCoins: 0,
      totalCollected: 0, totalLost: 0, totalSpawned: 0,
      totalComments: 0, totalLikes: 0, totalGifts: 0,
      likeCounts: {}            // viewer name -> likes this round (for boost thresholds)
    };
  }
  SETTINGS.roundMs = TikLive.roundSeconds(45) * 1000; // pass13: host round length (0=config default 45s)
  var state = freshState();
  var store = TikLive.createStore(SETTINGS.gameId);
  var cooldowns = TikLive.createCooldowns();
  var queueFx = TikLive.createQueue({ minGapMs: 200 });
  var feed = TikLive.feed(5);
  var topBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  /* ---- DEPTH PASS (bespoke, festival-respectful): MOONLIGHT meter charged
     by chat — WISH at 60-99 grants every collector +20 coins and a lantern,
     100 unspent rolls in river MIST (collectors -10 coins, slowed, krathongs
     hurry away); LOTUS vs MARIGOLD krathong-style vote (+5 coins/catch vs
     +25% collector speed); periodic monsoon GUST (also chat-summoned) vs
     SHELTER x3; RELAUNCH x3 comeback for collectors trailing the leader by
     60+; a GOLDEN BLOOM to claim (BLOOM, +60 coins) every 5 gifts; River
     Crew XP ranks persisted in localStorage. ---- */
  var CREW_KEY = TikLive.roomKey('036-loy-krathong-river-crew');
  var D = { moon: 0, wishes: 0, mists: 0, mistUntil: 0,
    lotusVotes: 0, marigoldVotes: 0, mode: null, voters: {},
    gusts: 0, lastGustAt: 0, gustUntil: 0, shelter: null, shelterWins: 0,
    calmUntil: 0, nextGustAt: Date.now() + 50000,
    relaunch: null, relaunchSaves: 0, relaunchUsed: false,
    bloomsPending: 0, bloomsClaimed: 0, crew: {}, gustCallers: {}, rankUps: 0 };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['River Guest', 'Krathong Maker', 'Lantern Keeper', 'Festival Guide', 'Moonlit Legend'];
  var RANK_SHORT = ['Guest', 'Maker', 'Keeper', 'Guide', 'Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' is now a ' + RANK_NAMES[b.rank] + ' of the River Crew!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null,
        rankShort: withRank ? RANK_SHORT[map[n].rank] : null }; }
    return best;
  }
  function eachCollector(fn) { state.collectors.forEach(function (c) { if (!c.npc) fn(c); }); }
  function addMoon(n) {
    if (D.moon + n >= 100) { // gamble: WISH at 60-99 or the mist rolls in
      D.moon = 0; D.mists++; D.mistUntil = Date.now() + 12000;
      eachCollector(function (c) { c.coins = Math.max(0, c.coins - 10); });
      feed.push({ viewer: null, text: '🌫️ RIVER MIST! The moonlight hit 100 unspent — candles gutter, every collector -10 coins and slowed while krathongs hurry away!' });
      TikLive.audio.thud();
      checkComeback();
    } else D.moon += n;
  }
  function checkComeback() {
    if (D.relaunch || D.relaunchUsed) return;
    var lead = leader();
    if (!lead || lead.coins < 60) return;
    var trailers = [];
    eachCollector(function (c) { if (c.name !== lead.name && c.coins <= lead.coins - 60) trailers.push(c.name); });
    if (!trailers.length) return;
    D.relaunch = { by: {}, count: 0, names: trailers };
    feed.push({ viewer: null, text: '🪷 ' + trailers.join(', ') + ' trail' + (trailers.length > 1 ? '' : 's') +
      ' the leader by 60+ — chat: RELAUNCH x3 to float them a second krathong (+30 coins, lantern)!' });
  }
  function startGust(caller) {
    var now = Date.now();
    D.lastGustAt = now; D.gustUntil = now + 15000; D.gusts++;
    D.nextGustAt = now + 60000;
    D.shelter = { by: {}, count: 0 };
    if (caller) D.gustCallers[caller] = (D.gustCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '💨 A monsoon GUST sweeps the river' + (caller ? ' (called by ' + caller + ')' : '') +
      ' — krathongs race away, collectors slowed! Chat: SHELTER x3 to shield the candles!' });
    TikLive.audio.thud();
  }
  function resetDepthRound() {
    D.moon = 0; D.mistUntil = 0;
    D.lotusVotes = 0; D.marigoldVotes = 0; D.mode = null; D.voters = {};
    D.gustUntil = 0; D.shelter = null; D.calmUntil = 0;
    D.relaunch = null; D.relaunchUsed = false;
  }
  function resetDepthAll() {
    resetDepthRound();
    D.wishes = 0; D.mists = 0; D.gusts = 0; D.lastGustAt = 0; D.shelterWins = 0;
    D.nextGustAt = Date.now() + 50000;
    D.relaunchSaves = 0; D.bloomsPending = 0; D.bloomsClaimed = 0;
    D.crew = {}; D.gustCallers = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { moon: document.getElementById('d-moon'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.mistUntil) set(dEls.moon, '🌫️ MIST!', 'd-bad');
    else set(dEls.moon, D.moon >= 60 ? '🌕 WISH ' + D.moon + '!' : '🌕 moon ' + D.moon + '/60',
      D.moon >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🪷LOTUS ' + D.lotusVotes + '·🌼MARI ' + D.marigoldVotes +
      (D.mode === 'lotus' ? ' 🪷' : D.mode === 'marigold' ? ' 🌼' : ''), D.mode ? 'd-ready' : '');
    if (D.relaunch) set(dEls.context, '🪷 RELAUNCH ' + D.relaunch.count + '/3!', 'd-ready');
    else if (Date.now() < D.gustUntil) set(dEls.context,
      '💨 SHELTER ' + (D.shelter ? D.shelter.count : 0) + '/3', 'd-bad');
    else if (D.bloomsPending > 0) set(dEls.context, '🌸 BLOOM ×' + D.bloomsPending + '!', 'd-ready');
    else set(dEls.context, '🌸 bloom ' + (state.totalGifts % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 River Crew XP', '');
  }

  var canvas = document.getElementById('lk-canvas');
  var ctx = canvas.getContext('2d');
  var roundNumEl = document.getElementById('lk-round-num');
  var countdownEl = document.getElementById('lk-countdown');
  var kcountEl = document.getElementById('lk-kcount-num');
  var starNameEl = document.getElementById('lk-star-name');
  var starOverlayEl = document.getElementById('lk-star-overlay');
  document.getElementById('lk-top').appendChild(topBoard.root);
  document.getElementById('lk-feed').appendChild(feed.root);

  var nextId = 1;
  var lastTrickle = Date.now();
  var lastFrame = Date.now();
  var currentBoost = null; // {targetX, until}

  // ------------------------------------------------------------ helpers
  function fmtTime(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function collectorOf(name) {
    for (var i = 0; i < state.collectors.length; i++) if (state.collectors[i].name === name) return state.collectors[i];
    return null;
  }
  function randX() { return RIVER.x0 + 30 + Math.random() * (RIVER.x1 - RIVER.x0 - 60); }
  function spawnKrathong(gifter, coins, kind) {
    var k = {
      id: nextId++, x: randX(), y: RIVER.top,
      vy: kind === 'large' ? SETTINGS.goldenSpeed : SETTINGS.riverSpeed * (0.85 + Math.random() * 0.3),
      coins: coins, kind: kind, gifter: gifter,
      sway: Math.random() * Math.PI * 2, swaySpeed: 0.4 + Math.random() * 0.4,
      pulledBy: null
    };
    state.krathongs.push(k);
    state.totalSpawned++;
    return k;
  }
  function queueOrSpawn(gifter, coins, kind) {
    if (state.krathongs.length >= SETTINGS.riverCap) {
      state.queue.push({ gifter: gifter, coins: coins, kind: kind });
      feed.push({ viewer: null, text: '🪷 The river is full (' + SETTINGS.riverCap + ') — ' + gifter + '\'s krathong is queued!' });
      return false;
    }
    spawnKrathong(gifter, coins, kind);
    return true;
  }
  function spawnCollector(viewer, type) {
    var side = state.collectors.length % 2 === 0 ? 'left' : 'right';
    var c = {
      name: viewer.name, photoUrl: viewer.photoUrl || '', type: type,
      x: type === 'hook' ? (side === 'left' ? RIVER.x0 + 8 : RIVER.x1 - 8) : randX(),
      y: type === 'hook' ? 500 : 380 + Math.random() * 300,
      side: side, coins: 0, catches: 0, carried: 0,
      cooldownUntil: 0, lanternUntil: 0, pendingType: null,
      npc: false, firstCatchAt: 0, speedUntil: 0, speedMul: 1,
      color: TikLive.colorFor(viewer.name)
    };
    state.collectors.push(c);
    return c;
  }
  function spawnNPCs() {
    SETTINGS.npcCollectors.forEach(function (npc, i) {
      if (collectorOf(npc.name)) return;
      var c = spawnCollector({ name: npc.name, photoUrl: '' }, npc.type);
      c.npc = true;
      c.y = 300 + i * 250;
      c.x = npc.type === 'hook' ? RIVER.x0 + 8 : 400 + i * 200;
    });
  }
  function capacityOf(c) { return c.type === 'boat' ? SETTINGS.boatCapacity : 1; }
  function radiusOf(c) {
    var r = SETTINGS.collectorRadius[c.type];
    if (Date.now() < c.lanternUntil) r *= 2;
    return r;
  }
  function speedOf(c) {
    var s = SETTINGS.collectorSpeed[c.type];
    if (Date.now() < c.speedUntil) s *= c.speedMul;
    if (!c.npc && D.mode === 'marigold') s *= 1.25; // depth: MARIGOLD vote
    if (Date.now() < D.mistUntil) s *= 0.6;         // depth: river mist
    if (Date.now() < D.gustUntil) s *= 0.75;        // depth: monsoon gust
    return s;
  }
  function nearestKrathong(c) {
    var best = null, bestD = Infinity;
    state.krathongs.forEach(function (k) {
      var dx = k.x - c.x, dy = k.y - c.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) { bestD = d; best = k; }
    });
    return best;
  }
  function collect(c, k) {
    var ix = state.krathongs.indexOf(k);
    if (ix === -1) return;
    state.krathongs.splice(ix, 1);
    var lotusBonus = (!c.npc && D.mode === 'lotus') ? 5 : 0; // depth: LOTUS vote
    c.coins += k.coins + lotusBonus;
    c.catches++;
    c.carried++;
    if (!c.firstCatchAt) c.firstCatchAt = Date.now();
    state.totalCollected++;
    if (!c.npc) {
      feed.push({ viewer: { name: c.name, photoUrl: c.photoUrl }, text: 'collected a ' + k.coins + '-coin krathong from ' + k.gifter + '! Total: ' + c.coins + ' 🪙' });
      TikLive.audio.chaChing();
    }
    burst(k.x, k.y, '#facc15', k.kind === 'large' ? 18 : 10, 'coin');
    burst(k.x, k.y, '#f9a8d4', 8, 'petal');
    burst(k.x, k.y + 14, '#bae6fd', 8, 'spark');
    if (!c.npc) lkPop(k.x, k.y - 56, '+' + (k.coins + lotusBonus) + ' 🪙', k.kind === 'large' ? '#facc15' : '#bae6fd', 30);
    if (c.carried >= capacityOf(c)) {
      c.carried = 0;
      c.cooldownUntil = Date.now() + SETTINGS.catchCooldownMs;
    }
    checkComeback();
    renderHud();
  }
  function burst(x, y, color, n, kind) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 160;
      state.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 900, maxLife: 900, color: color, size: 3 + Math.random() * 4, kind: kind || 'spark' });
    }
  }
  function firework() {
    var x = 200 + Math.random() * 680, y = 120 + Math.random() * 280;
    var colors = ['#f87171', '#fbbf24', '#34d399', '#38bdf8', '#f472b6', '#facc15'];
    var color = colors[Math.floor(Math.random() * colors.length)];
    for (var i = 0; i < 26; i++) {
      var a = (i / 26) * Math.PI * 2, sp = 90 + Math.random() * 160;
      state.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1200, maxLife: 1200, color: color, size: 4 + Math.random() * 3, kind: 'spark' });
    }
    TikLive.audio.fanfare();
  }
  function leader() {
    var best = null;
    state.collectors.forEach(function (c) {
      if (c.npc) return;
      if (!best || c.coins > best.coins) best = c;
    });
    return best;
  }
  function endRound() {
    state.phase = 'intermission';
    state.phaseEndsAt = Date.now() + SETTINGS.intermissionMs;
    var ranked = state.collectors.filter(function (c) { return !c.npc; }).slice().sort(function (a, b) {
      return b.coins - a.coins || b.catches - a.catches || (a.firstCatchAt || Infinity) - (b.firstCatchAt || Infinity);
    });
    var star = ranked.length && ranked[0].coins > 0 ? ranked[0] : null;
    if (star) {
      state.riverStar = star.name;
      state.riverStarCoins = star.coins;
      document.getElementById('lk-star-sub').textContent =
        star.name + ' collected ' + star.coins + ' coins (' + star.catches + ' krathongs) — the river shines for them! ' +
        state.totalCollected + ' krathongs collected this round, ' + state.totalLost + ' drifted away.';
      feed.push({ viewer: null, text: '⭐ ' + star.name + ' is the RIVER STAR with ' + star.coins + ' coins!' });
    } else {
      state.riverStar = null;
      document.getElementById('lk-star-sub').textContent =
        'No coins were collected this round — the river keeps its secrets. ' +
        state.totalCollected + ' krathongs collected, ' + state.totalLost + ' drifted away.';
      feed.push({ viewer: null, text: '⭐ No River Star this round — nobody collected a coin!' });
    }
    starOverlayEl.classList.remove('hidden');
    firework();
    setTimeout(firework, 700);
    setTimeout(firework, 1400);
    save();
    renderHud();
  }
  function newRound() {
    state.round++;
    state.phase = 'river';
    SETTINGS.roundMs = TikLive.roundSeconds(45) * 1000; // pass13: host round length (0=config default 45s)
    state.roundEndsAt = Date.now() + SETTINGS.roundMs;
    state.krathongs = [];
    state.queue = [];
    state.likeCounts = {};
    state.collectors.forEach(function (c) { c.coins = 0; c.catches = 0; c.carried = 0; c.firstCatchAt = 0; });
    state.totalCollected = 0; state.totalLost = 0;
    resetDepthRound(); // depth: moon/vote/gust/relaunch reset; crew XP + blooms persist
    starOverlayEl.classList.add('hidden');
    feed.push({ viewer: null, text: '🪷 Round ' + state.round + ' begins — the river flows again! Comment SWIM / HOOK / BOAT!' });
    save();
    renderHud();
  }
  function save() {
    store.save({
      round: state.round, phase: state.phase,
      riverStar: state.riverStar, riverStarCoins: state.riverStarCoins,
      totalSpawned: state.totalSpawned, totalCollected: state.totalCollected, totalLost: state.totalLost,
      totalComments: state.totalComments, totalLikes: state.totalLikes, totalGifts: state.totalGifts,
      collectors: state.collectors.filter(function (c) { return !c.npc; }).map(function (c) { return { name: c.name, type: c.type, coins: c.coins }; })
    });
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    roundNumEl.textContent = String(state.round);
    var remain = state.phase === 'river' ? Math.max(0, state.roundEndsAt - Date.now()) : Math.max(0, state.phaseEndsAt - Date.now());
    countdownEl.textContent = fmtTime(remain);
    kcountEl.textContent = state.krathongs.length + (state.queue.length ? ' (+' + state.queue.length + ' queued)' : '');
    var l = leader();
    starNameEl.textContent = l && l.coins > 0 ? l.name + ' — ' + l.coins + ' 🪙' : '—';
    var rows = state.collectors.filter(function (c) { return !c.npc; }).slice()
      .sort(function (a, b) { return b.coins - a.coins; })
      .slice(0, SETTINGS.leaderboardRows)
      .map(function (c) {
        return { name: c.name + ' (' + c.type.toUpperCase() + ')', photoUrl: c.photoUrl, value: c.coins, color: c.color };
      });
    topBoard.render(rows);
    renderDepth();
  }
  // ------------------------------------------------------------ canvas art
  // Presentation only: temple-fair river scene drawn from live state.
  var lkPops = [];
  var lkFlip = {};
  function lkHash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function lkLook(name) {
    var h = lkHash(name || '?');
    var skins = ['#ffe0bd', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#6b4423'];
    var hairs = ['#2b2118', '#4a2f1d', '#7a4a21', '#b07d3c', '#d9b36c', '#9333ea', '#0ea5e9', '#e11d48'];
    var hue = h % 360;
    return {
      skin: skins[h % skins.length], hair: hairs[(h >>> 3) % hairs.length],
      hairStyle: (h >>> 5) % 6, hue: hue,
      main: 'hsl(' + hue + ',68%,50%)', dark: 'hsl(' + hue + ',68%,34%)',
      light: 'hsl(' + hue + ',85%,70%)', pants: 'hsl(' + ((hue + 210) % 360) + ',38%,26%)'
    };
  }
  function lrr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function lcirc(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function lell(x, y, rx, ry, fill) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function lline(x1, y1, x2, y2, w, color) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.stroke();
  }
  function lstar(x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = (rot || -Math.PI / 2) + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function lheart(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.3, y, x, y + s * 0.9);
    ctx.closePath();
  }
  function lpill(x, y, text, border, fontSize, avatarName) { // pass12: optional avatar disc
    ctx.font = '900 ' + (fontSize || 24) + 'px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 28 + (avatarName ? 58 : 0); // pass13
    x = Math.max(w / 2 + 6, Math.min(CANVAS_W - w / 2 - 6, x));
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 3;
    lrr(x - w / 2, y - 27, w, 54, 27); ctx.fillStyle = 'rgba(8,10,32,.88)'; ctx.fill();
    ctx.shadowBlur = 0; ctx.lineWidth = 3; ctx.strokeStyle = border; ctx.stroke();
    if (avatarName) TikLive.drawAvatar(ctx, { name: avatarName }, x - w / 2 + 29, y, 22); // pass13
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + (avatarName ? 29 : 0), y + 1);
    ctx.restore();
  }
  function lkPop(x, y, text, color, size) {
    for (var di = 0; di < lkPops.length; di++) if ((lkPops[di]._tlBase||lkPops[di].text) === text) { lkPops[di].life = lkPops[di].maxLife; window._tlBumpFloat(lkPops[di],text); return; } // pass8 dedupe
    lkPops.push({ x: x, y: y - (lkPops.length % 2) * 95, text: text, color: color || '#fde68a', size: size || 30, life: 1150, maxLife: 1150 }); // pass8 lane
    if(!window._tlClaimFloat(lkPops[lkPops.length-1],'#lk-canvas',1150,90)){lkPops.pop();return;}
    if (lkPops.length > 2) window._tlReleaseFloat(lkPops.shift()); // pass8 cap2
  }

  // Detailed head: face, expression, hair/hat, blink.
  function lkHead(x, y, r, name, o) {
    o = o || {};
    var now = Date.now(), look = lkLook(name), flip = o.flip || 1;
    if (look.hairStyle === 1 && !o.hat) { // long hair behind
      ctx.fillStyle = look.hair;
      lrr(x - r * 1.05, y - r * 0.6, r * 2.1, r * 2.6, r * 0.85); ctx.fill();
    }
    lcirc(x - r * 0.98, y + r * 0.08, r * 0.2, look.skin);
    lcirc(x + r * 0.98, y + r * 0.08, r * 0.2, look.skin);
    lcirc(x, y, r, look.skin);
    lell(x - r * 0.34, y - r * 0.42, r * 0.42, r * 0.24, 'rgba(255,255,255,.20)');
    var blink = ((now / 2700 + (lkHash(name) % 13) / 13) % 1) < 0.035;
    var eyeY = y - r * 0.05, eyeDX = r * 0.38;
    [-1, 1].forEach(function (s) {
      var ex = x + s * eyeDX;
      if (blink) lline(ex - r * 0.13, eyeY, ex + r * 0.13, eyeY, 4, '#26221f');
      else {
        lell(ex, eyeY, r * 0.17, r * 0.20, '#fff');
        var p2lx = flip * r * 0.04 + (window.__p2look ? window.__p2look.x * r * 0.05 : 0); // pass-2 eyes track krathongs
        lcirc(ex + p2lx, eyeY + 2, r * 0.095, '#3b2a1a');
        lcirc(ex + p2lx, eyeY + 2, r * 0.05, '#14100c');
        lcirc(ex + p2lx - 3, eyeY - 4, r * 0.032, '#fff');
        ctx.strokeStyle = '#26221f'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(ex, eyeY - 2, r * 0.17, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      }
      lline(ex - r * 0.16, eyeY - r * 0.34, ex + r * 0.16, eyeY - r * 0.38, Math.max(3.5, r * 0.07), look.hair);
    });
    lline(x, y + r * 0.10, x - r * 0.05, y + r * 0.30, 3.5, 'rgba(120,72,40,.55)');
    lell(x - r * 0.62, y + r * 0.34, r * 0.20, r * 0.12, 'rgba(244,114,182,.5)');
    lell(x + r * 0.62, y + r * 0.34, r * 0.20, r * 0.12, 'rgba(244,114,182,.5)');
    var mouthY = y + r * 0.52;
    if (o.expr === 'wow') {
      lell(x, mouthY + r * 0.05, r * 0.16, r * 0.21, '#7f1d2d');
      lell(x, mouthY + r * 0.15, r * 0.09, r * 0.07, '#f472b6');
    } else if (o.expr === 'grin') {
      ctx.fillStyle = '#7f1d2d';
      ctx.beginPath(); ctx.arc(x, mouthY - r * 0.06, r * 0.30, 0.08 * Math.PI, 0.92 * Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x - r * 0.24, mouthY - r * 0.055, r * 0.48, r * 0.10);
      lell(x, mouthY + r * 0.15, r * 0.15, r * 0.08, '#f472b6');
    } else {
      ctx.strokeStyle = '#7f1d2d'; ctx.lineWidth = Math.max(3.5, r * 0.06); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, mouthY - r * 0.14, r * 0.27, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    }
    if (o.hat === 'straw') {
      lell(x, y - r * 0.52, r * 1.45, r * 0.30, '#e7c46a');
      ctx.fillStyle = '#d9ae4a';
      ctx.beginPath(); ctx.arc(x, y - r * 0.52, r * 0.82, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = look.main; ctx.fillRect(x - r * 0.82, y - r * 0.66, r * 1.64, r * 0.20);
      ctx.strokeStyle = 'rgba(146,64,14,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.52, r * 1.45, r * 0.30, 0, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else if (o.hat === 'swimcap') {
      ctx.fillStyle = look.main;
      ctx.beginPath(); ctx.arc(x, y - r * 0.18, r * 1.02, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(x, y - r * 0.42, x - r * 1.02, y - r * 0.18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(x, y - r * 0.30, r * 0.92, Math.PI * 1.25, Math.PI * 1.75);
      ctx.lineTo(x + r * 0.55, y - r * 0.52); ctx.quadraticCurveTo(x, y - r * 0.78, x - r * 0.55, y - r * 0.52);
      ctx.closePath(); ctx.fill();
      // Goggles pushed up on the cap.
      ctx.strokeStyle = '#164e63'; ctx.lineWidth = 5;
      [-1, 1].forEach(function (s) {
        ctx.beginPath(); ctx.ellipse(x + s * eyeDX, y - r * 0.52, r * 0.24, r * 0.17, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(125,211,252,.75)'; ctx.fill(); ctx.stroke();
      });
      lline(x - eyeDX + r * 0.24, y - r * 0.52, x + eyeDX - r * 0.24, y - r * 0.52, 5, '#164e63');
    } else if (look.hairStyle === 0) {
      ctx.fillStyle = look.hair;
      ctx.beginPath(); ctx.arc(x, y - r * 0.30, r * 1.02, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(x + r * 0.4, y - r * 0.62, x, y - r * 0.52);
      ctx.quadraticCurveTo(x - r * 0.55, y - r * 0.70, x - r * 1.02, y - r * 0.30);
      ctx.closePath(); ctx.fill();
    } else if (look.hairStyle === 1) {
      ctx.fillStyle = look.hair;
      ctx.beginPath(); ctx.arc(x, y - r * 0.22, r * 1.05, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(x, y - r * 0.42, x - r * 1.05, y - r * 0.22); ctx.closePath(); ctx.fill();
      lcirc(x + r * 0.74, y - r * 0.74, r * 0.15, '#f472b6');
      lcirc(x + r * 0.74, y - r * 0.74, r * 0.06, '#fde68a');
    } else if (look.hairStyle === 2) {
      ctx.fillStyle = look.hair;
      ctx.beginPath(); ctx.arc(x, y - r * 0.28, r * 1.0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      lcirc(x, y - r * 1.16, r * 0.42, look.hair);
      lcirc(x - r * 0.14, y - r * 1.28, r * 0.16, 'rgba(255,255,255,.25)');
      lcirc(x + r * 0.34, y - r * 1.02, r * 0.13, '#fbbf24'); // marigold in bun
    } else if (look.hairStyle === 3) {
      for (var aI = 0; aI < 11; aI++) {
        var aa = Math.PI + aI * Math.PI / 10;
        lcirc(x + Math.cos(aa) * r * 0.82, y - r * 0.28 + Math.sin(aa) * r * 0.72, r * 0.40, look.hair);
      }
      lcirc(x, y - r * 0.95, r * 0.48, look.hair);
    } else if (look.hairStyle === 4) {
      ctx.fillStyle = look.hair;
      for (var mI = 0; mI < 5; mI++) {
        var mx = x - r * 0.55 + mI * r * 0.27;
        ctx.beginPath(); ctx.moveTo(mx - r * 0.15, y - r * 0.72);
        ctx.lineTo(mx + r * 0.05, y - r * (1.35 - Math.abs(mI - 2) * 0.14));
        ctx.lineTo(mx + r * 0.20, y - r * 0.72); ctx.closePath(); ctx.fill();
      }
    }
    // hairStyle 5 = bald, nothing on top.
  }
  function lkTorso(x, y, w, h, look, sash) {
    ctx.fillStyle = look.main;
    lrr(x - w / 2, y, w, h, w * 0.28); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fillRect(x - w / 2, y + h * 0.16, w, 4);
    if (sash) { // diagonal festival sash
      ctx.save(); lrr(x - w / 2, y, w, h, w * 0.28); ctx.clip();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = w * 0.20;
      ctx.beginPath(); ctx.moveTo(x - w * 0.55, y + h * 0.85); ctx.lineTo(x + w * 0.55, y + h * 0.05); ctx.stroke();
      ctx.restore();
    }
    lcirc(x, y + h * 0.42, 4, '#fde68a'); lcirc(x, y + h * 0.62, 4, '#fde68a');
  }
  function paperLantern(x, y, r, color, now, phase) {
    var sway = Math.sin(now / 900 + (phase || 0)) * 4;
    x += sway;
    var glow = ctx.createRadialGradient(x, y, 2, x, y, r * 2.6);
    glow.addColorStop(0, 'rgba(253,224,71,.5)'); glow.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
    lell(x, y, r * 0.82, r, color);
    ctx.strokeStyle = 'rgba(120,53,15,.45)'; ctx.lineWidth = 2;
    [-0.5, -0.25, 0, 0.25, 0.5].forEach(function (t) {
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.82 * Math.cos(t * 1.2), r, 0, 0, Math.PI * 2); ctx.stroke();
    });
    lell(x, y - r * 0.28, r * 0.34, r * 0.42, 'rgba(255,255,255,.4)');
    ctx.fillStyle = '#92400e'; ctx.fillRect(x - r * 0.3, y - r - 5, r * 0.6, 8);
    ctx.fillRect(x - r * 0.3, y + r - 3, r * 0.6, 8);
    lline(x, y + r + 5, x + sway * 0.5, y + r + 26, 4, '#e11d48');
    lcirc(x + sway * 0.5, y + r + 30, 5, '#facc15');
  }

  function drawKrathong(k, now) {
    var scale = k.kind === 'large' ? 1.45 : k.kind === 'medium' ? 1.22 : 1;
    var bob = Math.sin(now / 420 + k.sway * 3) * 4;
    var x = k.x, y = k.y + bob;
    var gold = k.kind === 'large';
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.sin(now / 700 + k.sway * 2) * 0.05); ctx.scale(scale, scale);
    // Glow + reflection + wake.
    var glow = ctx.createRadialGradient(0, -6, 4, 0, -6, 86);
    glow.addColorStop(0, gold ? 'rgba(250,204,21,.55)' : 'rgba(251,191,36,.34)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -6, 86, 0, Math.PI * 2); ctx.fill();
    lell(0, 30, 52, 11, 'rgba(253,224,71,.22)');
    ctx.strokeStyle = 'rgba(186,230,253,.4)'; ctx.lineWidth = 3;
    var rip = (now / 14 + k.id * 37) % 46;
    ctx.beginPath(); ctx.ellipse(0, 16, 40 + rip, 10 + rip * 0.24, 0, 0, Math.PI * 2);
    ctx.globalAlpha = Math.max(0, 0.5 - rip / 92); ctx.stroke(); ctx.globalAlpha = 1;
    // Banana-leaf base with folded points.
    ctx.fillStyle = gold ? '#a16207' : '#166534';
    lell(0, 12, 50, 17, gold ? '#a16207' : '#166534');
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * Math.PI * 2;
      var px = Math.cos(a) * 44, py = 10 + Math.sin(a) * 13;
      ctx.fillStyle = gold ? '#ca8a04' : (i % 2 ? '#15803d' : '#22c55e');
      ctx.beginPath();
      ctx.moveTo(px - 11, py + 4); ctx.lineTo(px, py - 17); ctx.lineTo(px + 11, py + 4);
      ctx.quadraticCurveTo(px, py + 10, px - 11, py + 4); ctx.closePath(); ctx.fill();
    }
    lell(0, 8, 40, 14, gold ? '#eab308' : '#14532d');
    // Lotus petals, two layers.
    for (var layer = 0; layer < 2; layer++) {
      var n = layer ? 6 : 8, rad = layer ? 17 : 29, pw = layer ? 13 : 16;
      for (var p = 0; p < n; p++) {
        var pa = (p / n) * Math.PI * 2 + layer * 0.4;
        var petalX = Math.cos(pa) * rad, petalY = 2 + Math.sin(pa) * rad * 0.42;
        ctx.fillStyle = gold ? (layer ? '#fde68a' : '#f59e0b') : (layer ? '#fbcfe8' : '#f472b6');
        ctx.beginPath();
        ctx.ellipse(petalX, petalY, pw, pw * 0.58, pa, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = gold ? 'rgba(146,64,14,.5)' : 'rgba(157,23,77,.45)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    // Marigolds + coin pile.
    [[-24, 6], [24, 6], [-13, 13], [14, 13]].forEach(function (m) {
      lcirc(m[0], m[1], 7, '#f59e0b'); lcirc(m[0], m[1], 3.5, '#fbbf24');
    });
    [[-8, 2], [7, 0], [0, -5]].forEach(function (cn) {
      lcirc(cn[0], cn[1], 8, '#facc15');
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cn[0], cn[1], 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#92400e'; ctx.font = '900 10px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', cn[0], cn[1] + 1);
    });
    if (Math.sin(now / 260 + k.id * 2) > 0.55) { lstar(18, -16, 9, now / 300); ctx.fillStyle = '#fef9c3'; ctx.fill(); }
    // Incense sticks + smoke.
    [-15, 15].forEach(function (ix) {
      lline(ix, 2, ix + (ix < 0 ? -4 : 4), -26, 3.5, '#b45309');
      lcirc(ix + (ix < 0 ? -4 : 4), -27, 3, '#f97316');
      ctx.strokeStyle = 'rgba(226,232,240,.5)'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ix + (ix < 0 ? -4 : 4), -30);
      ctx.quadraticCurveTo(ix + Math.sin(now / 500 + k.id) * 7, -44, ix + Math.cos(now / 620 + k.id) * 9, -58);
      ctx.stroke();
    });
    // Candle + flame.
    ctx.fillStyle = '#fff7ed'; lrr(-4, -24, 8, 22, 3); ctx.fill();
    ctx.fillStyle = '#fda4af'; ctx.fillRect(-4, -24, 8, 5);
    var flick = 1 + 0.28 * Math.sin(now / 120 + k.sway * 6);
    lell(0, -34, 7, 12 * flick, 'rgba(249,115,22,.85)');
    lell(0, -33, 4.5, 8.5 * flick, '#fbbf24');
    lell(0, -30, 2.2, 4.5 * flick, '#fffbeb');
    ctx.restore();
    var g = k.gifter.length > 10 ? k.gifter.slice(0, 9) + '…' : k.gifter;
    lpill(x, Math.max(36, y + 56 * scale), '🪙 ' + k.coins + ' · ' + g, gold ? '#facc15' : 'rgba(244,114,182,.8)', 23);
  }

  function drawCollector(c, now) {
    var x = c.x, y = c.y;
    var look = lkLook(c.name);
    var bob = Math.sin(now / 340 + (lkHash(c.name) % 10)) * (4 + (window.__p2look ? window.__p2look.excite * 5 : 0)); // pass-2 river bob swells on big gifts
    var prev = lkFlip[c.name];
    if (prev && Math.abs(x - prev.x) > 1.2) prev.flip = x > prev.x ? 1 : -1;
    if (!prev) lkFlip[c.name] = prev = { x: x, flip: c.side === 'left' ? 1 : -1 };
    prev.x = x;
    var flip = prev.flip;
    var lantern = Date.now() < c.lanternUntil;
    var lead = leader();
    var isLeader = lead && lead.name === c.name && c.coins > 0 && !c.npc;
    ctx.save();
    if (lantern) {
      var r = radiusOf(c);
      ctx.beginPath(); ctx.arc(x, y + bob, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250,204,21,.09)'; ctx.fill();
      ctx.strokeStyle = 'rgba(250,204,21,.55)'; ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]); ctx.lineDashOffset = -now / 40; ctx.stroke(); ctx.setLineDash([]);
    }
    if (Date.now() < c.speedUntil) { // like-boost motion lines
      ctx.strokeStyle = 'rgba(125,211,252,.7)'; ctx.lineWidth = 4;
      for (var ml = 0; ml < 3; ml++) lline(x - flip * (58 + ml * 16), y - 18 + ml * 20, x - flip * (92 + ml * 16), y - 18 + ml * 20, 4, 'rgba(125,211,252,.7)');
    }
    var labelY = y + 64;
    if (c.type === 'boat') {
      // Wake.
      ctx.strokeStyle = 'rgba(186,230,253,.45)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - flip * 70, y + 30 + bob); ctx.lineTo(x - flip * 138, y + 52 + bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - flip * 70, y + 30 + bob); ctx.lineTo(x - flip * 126, y + 12 + bob); ctx.stroke();
      lell(x, y + 38 + bob, 88, 15, 'rgba(0,0,0,.32)');
      // Paddle (rowing) behind hull.
      var rowA = Math.sin(now / 300 + (lkHash(c.name) % 7));
      var padX = x - flip * 34, padY = y - 6 + bob;
      lline(padX, padY, padX - flip * (34 + rowA * 12), padY + 52 + rowA * 8, 7, '#92400e');
      lell(padX - flip * (38 + rowA * 12), padY + 58 + rowA * 8, 13, 8, '#b45309');
      if (rowA > 0.72) { lcirc(padX - flip * 52, padY + 48, 4, '#bae6fd'); lcirc(padX - flip * 64, padY + 40, 3, '#e0f2fe'); }
      // Person seated.
      lkTorso(x - flip * 6, y - 42 + bob, 62, 58, look, true);
      lline(x - flip * 30, y - 26 + bob, padX, padY, 13, look.main);
      lcirc(padX, padY, 8, look.skin);
      lkHead(x - flip * 6, y - 74 + bob, 31, c.name, { hat: 'straw', expr: 'grin', flip: flip });
      // Hull: longtail boat.
      var hull = ctx.createLinearGradient(0, y + bob, 0, y + 46 + bob);
      hull.addColorStop(0, '#a16207'); hull.addColorStop(0.45, '#854d0e'); hull.addColorStop(1, '#5f3717');
      ctx.fillStyle = hull;
      ctx.beginPath();
      ctx.moveTo(x - flip * 88, y + 2 + bob);
      ctx.quadraticCurveTo(x - flip * 96, y + 34 + bob, x - flip * 52, y + 42 + bob);
      ctx.lineTo(x + flip * 58, y + 42 + bob);
      ctx.quadraticCurveTo(x + flip * 92, y + 36 + bob, x + flip * 98, y - 22 + bob);
      ctx.quadraticCurveTo(x + flip * 82, y - 6 + bob, x + flip * 70, y + 4 + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - flip * 88, y + 2 + bob);
      ctx.quadraticCurveTo(x, y + 16 + bob, x + flip * 72, y + 4 + bob); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3;
      [-0.55, -0.2, 0.15, 0.5].forEach(function (t) {
        ctx.beginPath(); ctx.moveTo(x + flip * t * 150, y + 10 + bob); ctx.lineTo(x + flip * t * 138, y + 40 + bob); ctx.stroke();
      });
      // Painted eye + garland on prow.
      lcirc(x + flip * 76, y + 12 + bob, 9, '#fff');
      lcirc(x + flip * 78, y + 12 + bob, 4.5, '#1e3a8a');
      for (var gi = 0; gi < 5; gi++) lcirc(x + flip * (88 - gi * 4), y - 12 + gi * 9 + bob, 5.5, gi % 2 ? '#f59e0b' : '#f472b6');
      // Carried krathongs in the hull.
      for (var ci = 0; ci < c.carried; ci++) {
        var cx2 = x + flip * (34 - ci * 30), cy2 = y + 8 + bob;
        lell(cx2, cy2, 17, 7, '#166534');
        lcirc(cx2 - 7, cy2 - 4, 6, '#f472b6'); lcirc(cx2 + 7, cy2 - 4, 6, '#fbcfe8');
        lell(cx2, cy2 - 13, 3.5, 6, '#fbbf24');
      }
      // Flag with initial + prow lantern.
      lline(x - flip * 78, y + 4 + bob, x - flip * 78, y - 62 + bob, 5, '#78350f');
      ctx.fillStyle = look.main;
      ctx.beginPath();
      ctx.moveTo(x - flip * 78, y - 62 + bob);
      ctx.quadraticCurveTo(x - flip * 52, y - 56 + bob + Math.sin(now / 240) * 3, x - flip * 30, y - 60 + bob);
      ctx.lineTo(x - flip * 30, y - 38 + bob);
      ctx.quadraticCurveTo(x - flip * 54, y - 34 + bob, x - flip * 78, y - 40 + bob);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 21px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.name.charAt(0).toUpperCase(), x - flip * 54, y - 49 + bob);
      if (lantern) paperLantern(x + flip * 96, y - 52 + bob, 17, '#fbbf24', now, lkHash(c.name) % 9);
      labelY = y + 72;
    } else if (c.type === 'hook') {
      var dir = c.side === 'left' ? 1 : -1;
      var groundY = y + 96;
      // Wooden platform on the bank.
      ctx.fillStyle = '#6d421e';
      lrr(x - 58, groundY - 8, 116, 18, 6); ctx.fill();
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x - 58, groundY - 8, 116, 6);
      ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 3;
      [-36, -12, 12, 36].forEach(function (px) { ctx.beginPath(); ctx.moveTo(x + px, groundY - 8); ctx.lineTo(x + px, groundY + 10); ctx.stroke(); });
      lell(x, groundY + 14, 62, 10, 'rgba(0,0,0,.35)');
      // Legs + shoes.
      [-1, 1].forEach(function (s) {
        ctx.fillStyle = look.pants;
        lrr(x + s * 17 - 11, y + 34 + bob * 0.3, 22, 58, 9); ctx.fill();
        lell(x + s * 17 + dir * 6, groundY - 10, 16, 8, '#1f2430');
      });
      lkTorso(x, y - 34 + bob * 0.3, 66, 76, look, true);
      lkHead(x, y - 68 + bob * 0.3, 32, c.name, { expr: 'grin', flip: dir });
      // Arms gripping the pole + long hook pole over the water.
      var grip1 = { x: x + dir * 34, y: y - 12 + bob * 0.3 };
      var grip2 = { x: x + dir * 58, y: y + 8 + bob * 0.3 };
      var tip = { x: x + dir * 128, y: y + 44 + Math.sin(now / 480 + (lkHash(c.name) % 6)) * 7 };
      lline(x - dir * 26, y - 18 + bob * 0.3, grip1.x, grip1.y, 14, look.main);
      lline(x + dir * 26, y - 18 + bob * 0.3, grip2.x, grip2.y, 14, look.main);
      lline(x - dir * 26, y + 2 + bob * 0.3, tip.x, tip.y, 8, '#a16207');
      lcirc(grip1.x, grip1.y, 9, look.skin); lcirc(grip2.x, grip2.y, 9, look.skin);
      // Line + golden hook ring.
      lline(tip.x, tip.y, tip.x, tip.y + 30, 3, 'rgba(254,249,195,.85)');
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(tip.x, tip.y + 44, 15, 0, Math.PI * 2); ctx.stroke();
      lcirc(tip.x, tip.y + 44, 4, '#fde68a');
      ctx.strokeStyle = 'rgba(186,230,253,.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(tip.x, tip.y + 62, 26 + Math.sin(now / 300) * 5, 7, 0, 0, Math.PI * 2); ctx.stroke();
      // Bucket of caught krathongs.
      var bx2 = x - dir * 52;
      ctx.fillStyle = '#0e7490';
      ctx.beginPath(); ctx.moveTo(bx2 - 24, groundY - 38); ctx.lineTo(bx2 + 24, groundY - 38);
      ctx.lineTo(bx2 + 18, groundY - 6); ctx.lineTo(bx2 - 18, groundY - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#155e75'; ctx.fillRect(bx2 - 24, groundY - 38, 48, 8);
      lell(bx2, groundY - 42, 18, 7, '#166534');
      lcirc(bx2 - 8, groundY - 47, 7, '#f472b6'); lcirc(bx2 + 8, groundY - 47, 7, '#fbcfe8');
      lell(bx2, groundY - 56, 3.5, 6, '#fbbf24');
      if (lantern) paperLantern(x - dir * 44, y - 108 + bob * 0.3, 16, '#fbbf24', now, lkHash(c.name) % 9);
      labelY = groundY + 42;
    } else {
      // Swimmer: freestyle arms, splashes, ripple rings.
      ctx.strokeStyle = 'rgba(186,230,253,.55)'; ctx.lineWidth = 4;
      [0, 1].forEach(function (ri) {
        var rr2 = 44 + ri * 24 + Math.sin(now / 320 + ri * 2 + (lkHash(c.name) % 8)) * 6;
        ctx.beginPath(); ctx.ellipse(x, y + 26 + bob, rr2, rr2 * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
      });
      lell(x, y + 30 + bob, 52, 14, 'rgba(0,0,0,.28)');
      var stroke = Math.sin(now / 270 + (lkHash(c.name) % 9));
      [-1, 1].forEach(function (s) {
        var phase = s > 0 ? stroke : -stroke;
        var handX = x + s * (44 + phase * 16), handY = y + 6 + bob - Math.max(0, phase) * 44;
        lline(x + s * 26, y + 2 + bob, handX, handY, 15, look.skin);
        lcirc(handX, handY, 9, look.skin);
        if (phase > 0.75) {
          lcirc(handX + s * 12, handY + 16, 4.5, '#bae6fd');
          lcirc(handX + s * 20, handY + 26, 3.5, '#e0f2fe');
          lcirc(handX - s * 4, handY + 22, 3, '#7dd3fc');
        }
      });
      // Shoulders / swimsuit top above water.
      ctx.fillStyle = look.main;
      ctx.beginPath(); ctx.ellipse(x, y + 18 + bob, 40, 30, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.ellipse(x, y + 10 + bob, 40, 26, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
      ctx.fillStyle = look.main;
      ctx.beginPath(); ctx.ellipse(x, y + 14 + bob, 34, 22, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      lstar(x, y + 2 + bob, 10); ctx.fillStyle = '#fde68a'; ctx.fill();
      lkHead(x, y - 30 + bob, 32, c.name, { hat: 'swimcap', expr: 'grin', flip: flip });
      // Water line over shoulders.
      ctx.fillStyle = 'rgba(21,94,134,.55)';
      ctx.beginPath(); ctx.ellipse(x, y + 30 + bob, 54, 13, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      if (lantern) paperLantern(x + 58, y - 64 + bob, 15, '#fbbf24', now, lkHash(c.name) % 9);
      labelY = y + 66;
    }
    if (isLeader) {
      var ly = (c.type === 'hook' ? y - 122 : y - 122) + Math.sin(now / 300) * 4;
      lstar(x, ly, 20, now / 900); ctx.fillStyle = '#facc15'; ctx.fill();
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3; ctx.stroke();
    }
    if (Date.now() < c.cooldownUntil) {
      ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('💤', x + 52, y - 84 + Math.sin(now / 400) * 4);
    }
    var icon = c.type === 'boat' ? '⛵' : c.type === 'hook' ? '🎣' : '🏊';
    var label = (c.name.length > 10 ? c.name.slice(0, 9) + '…' : c.name) + ' ' + icon + ' ' + c.coins + '🪙';
    lpill(x, labelY, label, isLeader ? '#facc15' : look.main, 22, c.name);
    ctx.restore();
  }

  function drawBank(side, now) {
    ctx.save();
    if (side > 0) { ctx.translate(CANVAS_W, 0); ctx.scale(-1, 1); }
    // Earth + grass.
    var gnd = ctx.createLinearGradient(0, 0, 150, 0);
    gnd.addColorStop(0, '#1c1440'); gnd.addColorStop(0.7, '#274435'); gnd.addColorStop(1, '#31543c');
    ctx.fillStyle = gnd; ctx.fillRect(0, 0, 150, CANVAS_H);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var gp = 0; gp < 26; gp++) ctx.fillRect((gp * 53) % 140, (gp * 197) % CANVAS_H, 22, 5);
    // Flowers / bushes.
    for (var fl = 0; fl < 16; fl++) {
      var fx = 14 + (fl * 37) % 118, fy = 90 + (fl * 173) % 1020;
      lcirc(fx, fy, 9, 'rgba(20,60,38,.9)');
      lcirc(fx - 4, fy - 4, 3.5, fl % 2 ? '#f472b6' : '#fbbf24');
      lcirc(fx + 5, fy + 2, 3, '#fde68a');
    }
    // Temple pavilion (tiered roofs, warm interior, silhouettes).
    (function pavilion(py, s) {
      ctx.fillStyle = 'rgba(251,191,36,.16)';
      ctx.beginPath(); ctx.arc(52, py + 110 * s, 96 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b1d12'; ctx.fillRect(-16, py + 66 * s, 136 * s, 118 * s);
      var inner = ctx.createLinearGradient(0, py + 66 * s, 0, py + 184 * s);
      inner.addColorStop(0, '#f59e0b'); inner.addColorStop(1, '#92400e');
      ctx.fillStyle = inner; ctx.fillRect(-4, py + 78 * s, 112 * s, 106 * s);
      ctx.fillStyle = 'rgba(60,24,6,.9)';
      [18, 52, 84].forEach(function (px, i) {
        lcirc(px * s, py + (128 + (i % 2) * 10) * s, 11 * s, 'rgba(60,24,6,.9)');
        ctx.fillRect(px * s - 10 * s, py + (138 + (i % 2) * 10) * s, 20 * s, 46 * s);
      });
      ctx.fillStyle = '#5f3717';
      [-2, 34, 70, 102].forEach(function (px) { ctx.fillRect(px * s, py + 66 * s, 9 * s, 122 * s); });
      for (var tier = 0; tier < 3; tier++) {
        var tw = (168 - tier * 38) * s, ty = py + (58 - tier * 34) * s;
        ctx.fillStyle = tier % 2 ? '#7f1d3a' : '#9f1239';
        ctx.beginPath();
        ctx.moveTo(52 * s - tw / 2 - 14 * s, ty);
        ctx.quadraticCurveTo(52 * s - tw / 2, ty - 20 * s, 52 * s - tw * 0.30, ty - 26 * s);
        ctx.lineTo(52 * s + tw * 0.30, ty - 26 * s);
        ctx.quadraticCurveTo(52 * s + tw / 2, ty - 20 * s, 52 * s + tw / 2 + 14 * s, ty);
        ctx.quadraticCurveTo(52 * s, ty + 12 * s, 52 * s - tw / 2 - 14 * s, ty);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3; ctx.stroke();
      }
      lline(52 * s, py - 44 * s, 52 * s, py - 74 * s, 5, '#facc15');
      lcirc(52 * s, py - 80 * s, 7 * s, '#fde68a');
      paperLantern(6, py + 92 * s, 13 * s, '#f472b6', now, py);
      paperLantern(104 * s, py + 92 * s, 13 * s, '#38bdf8', now, py + 3);
    })(210, 1);
    // Market stall.
    (function stall(sy) {
      ctx.fillStyle = '#4a2c14'; ctx.fillRect(2, sy + 62, 128, 54);
      ctx.fillStyle = '#6d421e'; ctx.fillRect(-2, sy + 54, 138, 14);
      for (var gi = 0; gi < 12; gi++) {
        lcirc(14 + (gi % 6) * 21, sy + 44 - Math.floor(gi / 6) * 13, 9,
          ['#f59e0b', '#f472b6', '#84cc16', '#fbbf24'][gi % 4]);
      }
      for (var aw = 0; aw < 6; aw++) {
        ctx.fillStyle = aw % 2 ? '#f8fafc' : '#e11d48';
        ctx.beginPath();
        ctx.moveTo(-8 + aw * 25, sy + 26); ctx.lineTo(6 + aw * 25, sy - 16);
        ctx.lineTo(31 + aw * 25, sy - 16); ctx.lineTo(17 + aw * 25, sy + 26);
        ctx.closePath(); ctx.fill();
      }
      lline(8, sy + 26, 8, sy + 66, 6, '#5f3717'); lline(122, sy + 26, 122, sy + 66, 6, '#5f3717');
      paperLantern(66, sy + 38, 12, '#fbbf24', now, sy);
    })(560);
    // Tree with hanging lanterns.
    (function tree(ty) {
      ctx.strokeStyle = '#3f2812'; ctx.lineWidth = 17; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(38, ty + 190); ctx.quadraticCurveTo(48, ty + 110, 34, ty + 60); ctx.stroke();
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(40, ty + 96); ctx.quadraticCurveTo(84, ty + 70, 112, ty + 44); ctx.stroke();
      [[30, 30, 52], [78, 16, 46], [112, 48, 38], [52, 62, 44]].forEach(function (cn) {
        lcirc(cn[0], ty + cn[1], cn[2], '#14532d');
        lcirc(cn[0] - 12, ty + cn[1] - 12, cn[2] * 0.55, '#1c6b3c');
      });
      for (var bl = 0; bl < 10; bl++) lcirc(6 + (bl * 29) % 126, ty + (bl * 23) % 92, 4, bl % 2 ? '#f9a8d4' : '#fde68a');
      paperLantern(108, ty + 96, 14, '#fb7185', now, ty);
      paperLantern(30, ty + 122, 12, '#fbbf24', now, ty + 5);
    })(800);
    // Steps down to the water + candles.
    ctx.fillStyle = '#475569';
    ctx.fillRect(96, 1010, 54, 16); ctx.fillRect(110, 1026, 40, 16); ctx.fillRect(124, 1042, 26, 16);
    [104, 122].forEach(function (cx2, i) {
      lell(cx2, 1002 - i * 2, 12, 5, '#166534');
      lell(cx2, 990 - i * 2, 4, 8 * (1 + 0.25 * Math.sin(now / 130 + i * 2)), '#fbbf24');
    });
    // Stone retaining edge.
    ctx.fillStyle = '#334155'; ctx.fillRect(138, 0, 12, CANVAS_H);
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    for (var st = 0; st < 24; st++) ctx.fillRect(138, st * 50 + (st % 2) * 8, 12, 4);
    // Lantern poles along the edge.
    for (var lp = 0; lp < 6; lp++) {
      var ly = 120 + lp * 190;
      lline(126, ly + 58, 126, ly - 34, 6, '#3f2812');
      lline(126, ly - 34, 144, ly - 34, 5, '#3f2812');
      paperLantern(144, ly - 6, 15, ['#fbbf24', '#f472b6', '#38bdf8'][lp % 3], now, lp * 2 + side);
    }
    // Festival flag string.
    ctx.strokeStyle = 'rgba(254,249,195,.6)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, 452); ctx.quadraticCurveTo(75, 500, 150, 452); ctx.stroke();
    for (var fg = 0; fg < 7; fg++) {
      var fx2 = 12 + fg * 21, fy2 = 462 + Math.sin(fg / 6 * Math.PI) * 20;
      ctx.fillStyle = ['#f472b6', '#fbbf24', '#38bdf8', '#34d399'][fg % 4];
      ctx.beginPath(); ctx.moveTo(fx2 - 9, fy2); ctx.lineTo(fx2 + 9, fy2); ctx.lineTo(fx2, fy2 + 22); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function draw(now) {
    var W = CANVAS_W, H = CANVAS_H;
    // Night sky.
    var sky = ctx.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, '#070b26'); sky.addColorStop(0.6, '#1e1b4b'); sky.addColorStop(1, '#2b2a63');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (var s = 0; s < 110; s++) {
      var sx = (s * 211) % W, sy = (s * 149) % 300;
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(now / 800 + s * 1.7));
      lcirc(sx, sy, s % 9 === 0 ? 3 : 1.8, '#fff');
    }
    ctx.globalAlpha = 1;
    // Full moon + halo (Loy Krathong is a full-moon festival).
    var moonGlow = ctx.createRadialGradient(352, 74, 10, 352, 74, 150);
    moonGlow.addColorStop(0, 'rgba(254,249,195,.5)'); moonGlow.addColorStop(1, 'rgba(254,249,195,0)');
    ctx.fillStyle = moonGlow; ctx.beginPath(); ctx.arc(352, 74, 150, 0, Math.PI * 2); ctx.fill();
    lcirc(352, 74, 54, '#fef9c3');
    lcirc(336, 60, 10, 'rgba(217,180,90,.45)'); lcirc(366, 90, 7, 'rgba(217,180,90,.4)');
    lcirc(358, 50, 5, 'rgba(217,180,90,.35)');
    lell(338, 54, 22, 13, 'rgba(255,255,255,.5)');
    // Distant temple skyline silhouette.
    ctx.fillStyle = '#171238';
    [[210, 150, 1], [400, 118, 1.25], [560, 142, 0.9], [700, 108, 1.35], [150, 178, 0.8], [790, 168, 0.85]].forEach(function (t) {
      var tx = t[0], ty = t[1], ts = t[2];
      ctx.fillRect(tx - 34 * ts, ty, 68 * ts, 90 * ts);
      for (var tier = 0; tier < 3; tier++) {
        var tw = (96 - tier * 26) * ts, tyy = ty - tier * 26 * ts;
        ctx.beginPath();
        ctx.moveTo(tx - tw / 2 - 10 * ts, tyy);
        ctx.quadraticCurveTo(tx, tyy - 30 * ts, tx + tw / 2 + 10 * ts, tyy);
        ctx.quadraticCurveTo(tx, tyy + 9 * ts, tx - tw / 2 - 10 * ts, tyy);
        ctx.closePath(); ctx.fill();
      }
      lline(tx, ty - 78 * ts, tx, ty - 112 * ts, 4, '#171238');
      lcirc(tx, ty - 116 * ts, 4 * ts, '#fde68a');
      ctx.fillStyle = 'rgba(253,224,71,.85)';
      ctx.fillRect(tx - 18 * ts, ty + 26 * ts, 9 * ts, 13 * ts);
      ctx.fillRect(tx + 10 * ts, ty + 26 * ts, 9 * ts, 13 * ts);
      ctx.fillRect(tx - 4 * ts, ty + 52 * ts, 9 * ts, 13 * ts);
      ctx.fillStyle = '#171238';
    });
    // Banks.
    drawBank(-1, now);
    drawBank(1, now);
    // River water.
    var water = ctx.createLinearGradient(RIVER.x0, 0, RIVER.x1, 0);
    water.addColorStop(0, '#0a2f52'); water.addColorStop(0.28, '#11507e');
    water.addColorStop(0.55, '#17648f'); water.addColorStop(0.8, '#11507e'); water.addColorStop(1, '#0a2f52');
    ctx.fillStyle = water;
    ctx.fillRect(RIVER.x0, 0, RIVER.x1 - RIVER.x0, H);
    // Moon reflection column.
    for (var mr = 0; mr < 26; mr++) {
      var my = 30 + mr * 44, mw = 26 + (mr % 5) * 13 + Math.sin(now / 420 + mr) * 9;
      ctx.fillStyle = 'rgba(254,249,195,' + (0.20 - mr * 0.005).toFixed(3) + ')';
      lrr(352 - mw / 2 + Math.sin(now / 600 + mr * 1.4) * 12, my, mw, 7, 4); ctx.fill();
    }
    // Lantern reflections at both edges.
    for (var lr = 0; lr < 6; lr++) {
      var ly2 = 150 + lr * 190;
      [RIVER.x0 + 26, RIVER.x1 - 26].forEach(function (lx, sideI) {
        var col = ['251,191,36', '244,114,182', '56,189,248'][(lr + sideI) % 3];
        for (var seg = 0; seg < 5; seg++) {
          ctx.fillStyle = 'rgba(' + col + ',' + (0.30 - seg * 0.05).toFixed(2) + ')';
          var segW = 34 - seg * 4 + Math.sin(now / 380 + lr + seg) * 6;
          lrr(lx - segW / 2, ly2 + seg * 17, segW, 6, 3); ctx.fill();
        }
      });
    }
    // Current flow lines drifting downstream.
    ctx.strokeStyle = 'rgba(186,230,253,.28)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (var w = 0; w < 22; w++) {
      var wy = (w * 97 + (now / 26) % 97) % (H + 60) - 30;
      var wx = RIVER.x0 + 46 + ((w * 173) % (RIVER.x1 - RIVER.x0 - 92));
      var wl = 42 + (w % 4) * 16;
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + wl / 2, wy + 7, wx + wl, wy); ctx.stroke();
    }
    // Lily pads + lotus flowers near the margins.
    for (var lp2 = 0; lp2 < 12; lp2++) {
      var padX = lp2 % 2 ? RIVER.x1 - 44 - (lp2 * 29) % 70 : RIVER.x0 + 44 + (lp2 * 31) % 70;
      var padY = 190 + lp2 * 82 + Math.sin(now / 700 + lp2 * 2) * 4;
      ctx.fillStyle = lp2 % 3 ? '#166534' : '#15803d';
      var padR = 19 + (lp2 % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(padX, padY);
      ctx.arc(padX, padY, padR, 0.16, Math.PI * 2 - 0.16);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(187,247,208,.5)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(187,247,208,.35)'; ctx.lineWidth = 2;
      for (var vein = 0; vein < 4; vein++) {
        var va = 0.7 + vein * 1.35 + lp2;
        ctx.beginPath(); ctx.moveTo(padX, padY);
        ctx.lineTo(padX + Math.cos(va) * padR * 0.85, padY + Math.sin(va) * padR * 0.85); ctx.stroke();
      }
      lcirc(padX - padR * 0.35, padY - padR * 0.4, 3, 'rgba(186,230,253,.8)');
      if (lp2 % 3 === 0) {
        for (var pt = 0; pt < 5; pt++) {
          var pa2 = (pt / 5) * Math.PI * 2;
          lell(padX + Math.cos(pa2) * 9, padY - 5 + Math.sin(pa2) * 5, 9, 6, '#f9a8d4');
        }
        lcirc(padX, padY - 6, 5, '#fde68a');
      }
    }
    // Diagonal light bands + sparkle glints.
    ctx.save();
    ctx.beginPath(); ctx.rect(RIVER.x0, 0, RIVER.x1 - RIVER.x0, H); ctx.clip();
    ctx.fillStyle = 'rgba(125,211,252,.055)';
    for (var band = 0; band < 4; band++) {
      ctx.beginPath();
      var bx3 = RIVER.x0 - 220 + band * 300 + Math.sin(now / 2400 + band) * 26;
      ctx.moveTo(bx3, H); ctx.lineTo(bx3 + 190, 0); ctx.lineTo(bx3 + 330, 0); ctx.lineTo(bx3 + 140, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    for (var gl = 0; gl < 42; gl++) {
      var glX = RIVER.x0 + 34 + ((gl * 167) % (RIVER.x1 - RIVER.x0 - 68));
      var glY = (gl * 131 + (now / 40) % 131) % (H + 30) - 15;
      ctx.globalAlpha = 0.18 + 0.5 * Math.abs(Math.sin(now / 560 + gl * 2.3));
      lstar(glX, glY, 6, now / 700 + gl); ctx.fillStyle = '#e0f2fe'; ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Drifting petals, caustic arcs, glow pools, edge candle floats.
    for (var pet = 0; pet < 30; pet++) {
      var petX = RIVER.x0 + 36 + ((pet * 149) % (RIVER.x1 - RIVER.x0 - 72));
      var petY = (pet * 113 + (now / 34) % 113) % (H + 40) - 20;
      ctx.save(); ctx.translate(petX + Math.sin(now / 700 + pet * 2) * 9, petY);
      ctx.rotate(now / 900 + pet);
      lell(0, 0, 9, 5, pet % 3 ? 'rgba(249,168,212,.55)' : 'rgba(253,224,71,.5)');
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(125,211,252,.16)'; ctx.lineWidth = 5;
    for (var ca = 0; ca < 16; ca++) {
      var caX = RIVER.x0 + 70 + ((ca * 197) % (RIVER.x1 - RIVER.x0 - 140));
      var caY = 120 + ((ca * 167 + (now / 48) % 167) % 980);
      ctx.beginPath(); ctx.ellipse(caX, caY, 46 + (ca % 3) * 18, 13, 0, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
    }
    [[330, 620, 'rgba(56,189,248,.13)'], [730, 840, 'rgba(244,114,182,.11)'], [540, 1020, 'rgba(251,191,36,.12)']].forEach(function (pool) {
      var pg2 = ctx.createRadialGradient(pool[0], pool[1], 8, pool[0], pool[1], 230);
      pg2.addColorStop(0, pool[2]); pg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg2; ctx.beginPath(); ctx.arc(pool[0], pool[1], 230, 0, Math.PI * 2); ctx.fill();
    });
    for (var cf = 0; cf < 10; cf++) {
      [RIVER.x0 + 30, RIVER.x1 - 30].forEach(function (cfx, cfSide) {
        var cfy = 260 + cf * 96 + Math.sin(now / 520 + cf * 1.8 + cfSide * 3) * 5;
        lell(cfx, cfy + 7, 17, 5, 'rgba(253,224,71,.20)');
        lell(cfx, cfy, 13, 6, '#166534');
        lell(cfx, cfy - 8, 3.6, 7 * (1 + 0.25 * Math.sin(now / 140 + cf)), '#fbbf24');
        lcirc(cfx, cfy - 8, 9, 'rgba(251,191,36,.16)');
      });
    }
    // Current-boost chevrons.
    if (currentBoost && now < currentBoost.until) {
      ctx.strokeStyle = 'rgba(125,211,252,.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      var dirB = currentBoost.targetX > 540 ? 1 : -1;
      for (var ch = 0; ch < 5; ch++) {
        var chx = 540 + dirB * (((now / 3 + ch * 130) % 360) - 60);
        var chy = 330 + ch * 150;
        [0, 30].forEach(function (off) {
          ctx.globalAlpha = off ? 0.45 : 0.9;
          ctx.beginPath();
          ctx.moveTo(chx - dirB * (22 + off), chy - 24); ctx.lineTo(chx + dirB * (14 - off * 0.4), chy); ctx.lineTo(chx - dirB * (22 + off), chy + 24);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }
    }
    // Krathongs (sorted so nearer ones overlap), then bridge over the top.
    state.krathongs.slice().sort(function (a, b) { return a.y - b.y; })
      .forEach(function (k) { drawKrathong(k, now); });
    // Arched festival bridge across the river head.
    (function bridge() {
      ctx.fillStyle = '#2a1748';
      ctx.beginPath();
      ctx.moveTo(96, 168); ctx.quadraticCurveTo(540, 48, 984, 168);
      ctx.lineTo(984, 198); ctx.quadraticCurveTo(540, 84, 96, 198);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(96, 168); ctx.quadraticCurveTo(540, 48, 984, 168); ctx.stroke();
      // Rail posts + people silhouettes on the bridge.
      for (var rp = 0; rp <= 12; rp++) {
        var t = rp / 12, px = 116 + t * 848;
        var py = 162 - Math.sin(t * Math.PI) * 100;
        lline(px, py, px, py - 34, 6, '#3b2158');
        if (rp % 2 === 0 && rp > 0 && rp < 12) {
          var bobP = Math.sin(now / 460 + rp * 2) * 2.5;
          lcirc(px + 26, py - 52 + bobP, 11, '#120c2e');
          ctx.fillStyle = '#120c2e';
          lrr(px + 15, py - 42 + bobP, 22, 34, 9); ctx.fill();
          lline(px + 36, py - 34 + bobP, px + 50, py - 52 + bobP, 7, '#120c2e');
        }
      }
      ctx.strokeStyle = '#3b2158'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(110, 130); ctx.quadraticCurveTo(540, 18, 970, 130); ctx.stroke();
      // Hanging lanterns under the arch.
      for (var hl = 0; hl < 7; hl++) {
        var hx = 220 + hl * 107;
        var hy = 172 - Math.sin((hx - 96) / 888 * Math.PI) * 92;
        lline(hx, hy + 22, hx, hy + 52, 3, 'rgba(254,249,195,.7)');
        paperLantern(hx, hy + 76, 16, ['#fbbf24', '#f472b6', '#38bdf8', '#34d399'][hl % 4], now, hl * 1.6);
      }
      // pass6: bridge title sign removed — DOM header is the title
    })();
    // Collectors (sorted by depth).
    state.collectors.slice().sort(function (a, b) { return a.y - b.y; })
      .forEach(function (c) { drawCollector(c, now); });
    // Particles by kind.
    state.particles.forEach(function (p) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 450));
      ctx.translate(p.x, p.y);
      ctx.fillStyle = p.color;
      if (p.kind === 'coin') {
        lcirc(0, 0, p.size + 3, '#facc15');
        ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, p.size + 3, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#92400e'; ctx.font = '900 ' + Math.round(p.size + 2) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 1);
      } else if (p.kind === 'heart') { lheart(0, 0, p.size + 3); ctx.fill(); }
      else if (p.kind === 'petal') {
        ctx.rotate(p.x * 0.02 + now / 500);
        lell(0, 0, p.size + 4, (p.size + 4) * 0.55, p.color);
      } else if (p.kind === 'star') { lstar(0, 0, p.size + 5, now / 400); ctx.fill(); }
      else lcirc(0, 0, p.size, p.color);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    // Popups.
    for (var j = lkPops.length - 1; j >= 0; j--) {
      var pop = lkPops[j];
      pop.life -= 16; pop.y -= 0.85;
      if (pop.life <= 0) { lkPops.splice(j, 1); continue; }
      ctx.save();
      ctx.globalAlpha = (Math.max(0, Math.min(1, pop.life / 450)))*window._tlFade();
      ctx.font = '900 ' + pop.size + 'px system-ui, sans-serif';
      var pw = ctx.measureText(pop.text).width + 44;
      var px2 = Math.max(pw / 2 + 8, Math.min(W - pw / 2 - 8, pop.x));
      lrr(px2 - pw / 2, pop.y - 27, pw, 54, 18);
      ctx.fillStyle = 'rgba(8,10,32,.9)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = pop.color; ctx.stroke();
      ctx.fillStyle = pop.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pop.text, px2, pop.y + 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Foreground: reeds + lotus leaves at the bottom corners.
    [-1, 1].forEach(function (side) {
      var baseX = side < 0 ? 30 : W - 30;
      for (var rd = 0; rd < 9; rd++) {
        var rx = baseX + side * rd * 17;
        var swayR = Math.sin(now / 800 + rd * 1.3 + side) * 9;
        ctx.strokeStyle = rd % 2 ? '#14532d' : '#1c6b3c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(rx, H + 6);
        ctx.quadraticCurveTo(rx + swayR * 0.4, H - 110, rx + swayR + side * rd * 3, H - 190 - (rd % 4) * 34);
        ctx.stroke();
        if (rd % 3 === 0) lell(rx + swayR + side * rd * 3, H - 196 - (rd % 4) * 34, 8, 20, '#92400e');
      }
      lell(baseX + side * 96, H - 26, 86, 30, '#14532d');
      lell(baseX + side * 160, H - 8, 70, 24, '#166534');
      ctx.strokeStyle = 'rgba(187,247,208,.45)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(baseX + side * 96, H - 26, 86, 30, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      for (var pt2 = 0; pt2 < 5; pt2++) {
        var pa3 = (pt2 / 5) * Math.PI * 2;
        lell(baseX + side * 118 + Math.cos(pa3) * 13, H - 52 + Math.sin(pa3) * 7, 13, 9, '#f9a8d4');
      }
      lcirc(baseX + side * 118, H - 54, 7, '#fde68a');
    });
    // Foreground hanging lanterns, top corners.
    lline(64, 0, 64, 66, 4, 'rgba(254,249,195,.6)');
    paperLantern(64, 104, 34, '#e11d48', now, 1);
    lline(W - 64, 0, W - 64, 66, 4, 'rgba(254,249,195,.6)');
    paperLantern(W - 64, 104, 34, '#f59e0b', now, 4);
    // Fireflies.
    for (var f = 0; f < 18; f++) {
      var fx3 = 90 + ((f * 83 + now / 55) % 900);
      var fy3 = 150 + ((f * 151) % 900) + Math.sin(now / 500 + f) * 22;
      ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(now / 640 + f * 2.1));
      var fg2 = ctx.createRadialGradient(fx3, fy3, 1, fx3, fy3, 10);
      fg2.addColorStop(0, 'rgba(253,224,71,.95)'); fg2.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = fg2; ctx.beginPath(); ctx.arc(fx3, fy3, 10, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Vignette.
    var vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(2,4,18,.42)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    requestAnimationFrame(function () { draw(Date.now()); });
  }

  // ------------------------------------------------------------ update loop
  function update(dt) {
    var nowMs = Date.now();
    // Particles (fireworks, coin pops) always animate, even between rounds.
    for (var p = state.particles.length - 1; p >= 0; p--) {
      var pt = state.particles[p];
      pt.life -= dt * 1000;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 120 * dt;
      if (pt.life <= 0) state.particles.splice(p, 1);
    }
    if (!TikLive.isConnected() || state.phase !== 'river') return;
    // Ambient trickle.
    if (nowMs - lastTrickle >= SETTINGS.trickleMs) {
      lastTrickle = nowMs;
      if (state.krathongs.length < SETTINGS.riverCap) spawnKrathong('River Spirit', SETTINGS.ambientCoins, 'ambient');
    }
    // Drain the gift queue when a river slot frees up.
    while (state.queue.length && state.krathongs.length < SETTINGS.riverCap) {
      var q = state.queue.shift();
      spawnKrathong(q.gifter, q.coins, q.kind);
    }
    // Krathong drift.
    for (var i = state.krathongs.length - 1; i >= 0; i--) {
      var k = state.krathongs[i];
      k.sway += k.swaySpeed * dt;
      var driftMul = (nowMs < D.gustUntil ? 1.6 : nowMs < D.calmUntil ? 0.6 : 1) *
        (nowMs < D.mistUntil ? 1.3 : 1); // depth: gust races / shelter calms / mist hurries
      k.y += k.vy * driftMul * dt;
      if (nowMs < D.gustUntil) k.x += Math.sin(k.sway * 2) * 26 * dt;
      k.x += Math.sin(k.sway) * 12 * dt;
      if (currentBoost && nowMs < currentBoost.until) {
        k.x += (currentBoost.targetX - k.x) * 0.6 * dt;
      }
      if (k.pulledBy) {
        var hook = k.pulledBy;
        k.x += (hook.x + (hook.side === 'left' ? 60 : -60) - k.x) * 2.2 * dt;
        k.y += (hook.y + 26 - k.y) * 2.2 * dt;
      }
      if (k.y > RIVER.bottom) {
        state.krathongs.splice(i, 1);
        state.totalLost++;
      }
    }
    if (currentBoost && nowMs >= currentBoost.until) currentBoost = null;
    // Collectors.
    state.collectors.forEach(function (c) {
      if (nowMs < c.cooldownUntil) return;
      if (c.pendingType && c.carried === 0) {
        c.type = c.pendingType;
        c.pendingType = null;
        if (c.type === 'hook') c.x = c.side === 'left' ? RIVER.x0 + 8 : RIVER.x1 - 8;
        feed.push({ viewer: null, text: c.name + ' switched to ' + c.type.toUpperCase() + '!' });
      }
      var target = nearestKrathong(c);
      if (!target) return;
      var dx = target.x - c.x, dy = target.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var r = radiusOf(c);
      if (c.type === 'hook') {
        // Hook stays on the bank, slides along it, pulls krathongs in reach.
        var step = speedOf(c) * dt;
        if (Math.abs(dy) > 4) c.y += Math.max(-step, Math.min(step, dy));
        c.y = Math.max(60, Math.min(CANVAS_H - 60, c.y));
        if (dist < r) target.pulledBy = c;
        if (dist < 46) collect(c, target);
      } else {
        if (dist < r) { collect(c, target); return; }
        var sp = speedOf(c) * dt;
        c.x += Math.max(-sp, Math.min(sp, dx));
        c.y += Math.max(-sp, Math.min(sp, dy));
        c.x = Math.max(RIVER.x0 + 10, Math.min(RIVER.x1 - 10, c.x));
        c.y = Math.max(40, Math.min(CANVAS_H - 40, c.y));
      }
    });
  }

  // ------------------------------------------------------------ events
  // Depth words are exact-match only ("wish please" stays a normal comment)
  // and bypass the collector-command cooldown; each has its own dedupe.
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    var c = collectorOf(name);
    if (!c) { c = spawnCollector(ev.viewer, 'swim'); burst(c.x, c.y, '#7dd3fc', 16, 'spark'); }
    if (word === 'WISH') {
      if (D.moon < 60) feed.push({ viewer: ev.viewer, text: '🌕 moonlight at ' + D.moon + '/60 — comments, likes and gifts charge the full moon!' });
      else {
        D.moon = 0; D.wishes++; awardXP(ev.viewer, 10);
        eachCollector(function (cc) { cc.coins += 20;
          cc.lanternUntil = Math.max(cc.lanternUntil, Date.now() + 15000); });
        feed.push({ viewer: null, text: '🌕 FULL-MOON WISH! ' + name + ' made the wish — every collector +20 coins and a lantern for 15s. Thank you, river!' });
        TikLive.audio.fanfare();
      }
    } else if (word === 'LOTUS' || word === 'MARIGOLD') {
      var side = word === 'LOTUS' ? 'lotus' : 'marigold';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'lotus') D.lotusVotes--; else if (prev === 'marigold') D.marigoldVotes--;
        D.voters[name] = side;
        if (side === 'lotus') D.lotusVotes++; else D.marigoldVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        D.mode = D.lotusVotes > D.marigoldVotes ? 'lotus' : D.marigoldVotes > D.lotusVotes ? 'marigold' : null;
        feed.push({ viewer: ev.viewer, text: (side === 'lotus' ? '🪷 LOTUS' : '🌼 MARIGOLD') +
          ' krathongs — LOTUS ' + D.lotusVotes + ' · MARIGOLD ' + D.marigoldVotes +
          (D.mode === 'lotus' ? ' (every catch +5 coins!)' : D.mode === 'marigold' ? ' (collectors +25% speed!)' : ' (tied — plain banana leaf)') });
      }
    } else if (word === 'GUST') {
      if (Date.now() < D.gustUntil || Date.now() - D.lastGustAt < 20000) {
        feed.push({ viewer: ev.viewer, text: '💨 the wind needs a breather — gusts recharging!' });
      } else startGust(name);
    } else if (word === 'SHELTER') {
      if (Date.now() < D.gustUntil && D.shelter && !D.shelter.by[name]) {
        D.shelter.by[name] = 1; D.shelter.count++;
        awardXP(ev.viewer, 5);
        if (D.shelter.count >= 3) {
          D.gustUntil = 0; D.shelter = null; D.shelterWins++;
          D.calmUntil = Date.now() + 8000;
          feed.push({ viewer: null, text: '🕯️ SHELTERED! Three pairs of hands shield the candles — the gust dies and the river calms!' });
          TikLive.audio.pop();
        } else feed.push({ viewer: ev.viewer, text: '🕯️ SHELTER ' + D.shelter.count + '/3 — shield the candles!' });
      }
    } else if (word === 'RELAUNCH') {
      if (D.relaunch && !D.relaunch.by[name]) {
        D.relaunch.by[name] = 1; D.relaunch.count++;
        awardXP(ev.viewer, 10);
        if (D.relaunch.count >= 3) {
          var names = D.relaunch.names;
          D.relaunch = null; D.relaunchSaves++; D.relaunchUsed = true;
          names.forEach(function (n) {
            var cc = collectorOf(n); if (!cc) return;
            cc.coins += 30;
            cc.lanternUntil = Math.max(cc.lanternUntil, Date.now() + 20000);
            cc.speedMul = 1.5; cc.speedUntil = Date.now() + 8000;
            if (cc.type !== 'hook') { cc.x = 440 + Math.random() * 200; cc.y = 520; }
          });
          feed.push({ viewer: null, text: '🪷 RELAUNCHED! ' + names.join(', ') + ' float a second krathong — +30 coins, lantern and a fair current!' });
          TikLive.audio.fanfare();
        } else feed.push({ viewer: ev.viewer, text: '🪷 RELAUNCH ' + D.relaunch.count + '/3 — one more pair of hands!' });
      }
    } else if (word === 'BLOOM') {
      if (D.bloomsPending > 0) {
        D.bloomsPending--; D.bloomsClaimed++;
        c.coins += 60;
        c.lanternUntil = Math.max(c.lanternUntil, Date.now() + 30000);
        awardXP(ev.viewer, 15);
        feed.push({ viewer: null, text: '🌸 ' + name + ' claimed the GOLDEN BLOOM — +60 coins and a lantern! The river provides.' });
        TikLive.audio.chaChing();
      }
    }
    checkComeback();
    renderHud(); save();
  }
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (depthWord === 'WISH' || depthWord === 'LOTUS' || depthWord === 'MARIGOLD' ||
        depthWord === 'GUST' || depthWord === 'SHELTER' || depthWord === 'RELAUNCH' || depthWord === 'BLOOM') {
      handleDepthWord(ev, depthWord);
      return;
    }
    if (cooldowns.check('moon:' + ev.viewer.name, 5000)) { awardXP(ev.viewer, 1); addMoon(3); }
    var text = (ev.text || '').trim().toUpperCase();
    var type = null;
    if (/\bSWIM\b/.test(text)) type = 'swim';
    else if (/\bHOOK\b/.test(text)) type = 'hook';
    else if (/\bBOAT\b/.test(text)) type = 'boat';
    if (!cooldowns.check('cmd:' + ev.viewer.name, SETTINGS.commentCooldownMs)) return;
    var c = collectorOf(ev.viewer.name);
    if (!c) {
      c = spawnCollector(ev.viewer, type || 'swim');
      burst(c.x, c.y, '#7dd3fc', 16, 'spark');
      lkPop(c.x, c.y - 110, (c.type === 'boat' ? '⛵ ' : c.type === 'hook' ? '🎣 ' : '🏊 ') + c.name + '!', '#bae6fd');
      feed.push({ viewer: ev.viewer, text: 'launched a ' + c.type.toUpperCase() + ' collector! ' + (type ? '' : '(default swimmer — try SWIM, HOOK or BOAT)') });
      TikLive.audio.pop();
      checkComeback();
      renderHud(); save();
      return;
    }
    if (type && type !== c.type) {
      if (c.carried > 0) {
        c.pendingType = type;
        feed.push({ viewer: ev.viewer, text: 'will switch to ' + type.toUpperCase() + ' after the current catch!' });
      } else {
        c.type = type;
        if (type === 'hook') c.x = c.side === 'left' ? RIVER.x0 + 8 : RIVER.x1 - 8;
        feed.push({ viewer: ev.viewer, text: 'switched to ' + type.toUpperCase() + '!' });
      }
      renderHud(); save();
    }
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    if (ev.tier === 'large') { awardXP(ev.viewer, 20); addMoon(18); }
    else if (ev.tier === 'medium') { awardXP(ev.viewer, 8); addMoon(12); }
    else { awardXP(ev.viewer, 5); addMoon(8); }
    if (state.totalGifts % 5 === 0 && D.bloomsPending < 3) {
      D.bloomsPending++;
      feed.push({ viewer: null, text: '🌸 Every 5th gift blooms a GOLDEN LOTUS on the river — first BLOOM claims +60 coins!' });
    }
    renderDepth();
    var coins = SETTINGS.giftCoins[ev.tier] || SETTINGS.giftCoins.small;
    queueFx.push({
      run: function () {
        var ok = queueOrSpawn(ev.viewer.name, coins, ev.tier);
        lkPop(540, 372, ev.tier === 'large' ? '👑 GOLDEN KRATHONG 200🪙!' : '🪷 +' + coins + '🪙 krathong!', ev.tier === 'large' ? '#facc15' : '#f9a8d4', 30);
        burst(540, 240, ev.tier === 'large' ? '#facc15' : '#f472b6', ev.tier === 'large' ? 26 : 14, ev.tier === 'large' ? 'coin' : 'petal');
        feed.push({ viewer: ev.viewer, text: '🎁 launched a ' + (ev.tier === 'large' ? 'GOLDEN ' : '') + 'krathong with ' + coins + ' coins!' + (ok ? '' : ' (queued — river full)') });
        TikLive.audio.chaChing();
        renderHud(); save();
      }
    });
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    addMoon(Math.min(25, Math.floor(n / 10))); // likes charge the moonlight
    renderDepth();
    var c = collectorOf(ev.viewer.name);
    if (!c) return;
    // Each like nudges the liker's collector speed briefly.
    c.speedMul = SETTINGS.likeSpeedNudge;
    c.speedUntil = Date.now() + 1500;
    var prev = state.likeCounts[ev.viewer.name] || 0;
    var total = prev + n;
    var crossed = Math.floor(total / SETTINGS.likesPerBoost) - Math.floor(prev / SETTINGS.likesPerBoost);
    state.likeCounts[ev.viewer.name] = total;
    if (crossed > 0) {
      currentBoost = { targetX: c.x, until: Date.now() + SETTINGS.boostMs };
      lkPop(540, 570, '❤️ CURRENT BOOST → ' + ev.viewer.name + '!', '#7dd3fc', 30);
      feed.push({ viewer: ev.viewer, text: '❤️ ' + SETTINGS.likesPerBoost + ' likes — the current surges toward ' + ev.viewer.name + '\'s side!' });
      renderHud();
    }
  });
  TikLive.on('share', function (ev) {
    awardXP(ev.viewer, 3); addMoon(5); renderDepth();
    queueFx.push({
      run: function () {
        queueOrSpawn(ev.viewer.name, SETTINGS.giftCoins.small, 'small');
        lkPop(540, 372, '🔁 free krathong for ' + ev.viewer.name + '!', '#bae6fd', 28);
        feed.push({ viewer: ev.viewer, text: '🔁 shared — a free krathong floats in ' + ev.viewer.name + '\'s name!' });
        renderHud(); save();
      }
    });
  });
  TikLive.on('follow', function (ev) {
    awardXP(ev.viewer, 5); addMoon(8); renderDepth();
    var c = collectorOf(ev.viewer.name);
    if (!c) c = spawnCollector(ev.viewer, 'swim');
    c.lanternUntil = Date.now() + SETTINGS.lanternMs;
    burst(c.x, c.y - 40, '#fbbf24', 16, 'star');
    lkPop(c.x, c.y - 118, '🏮 LANTERN ×2!', '#fde68a');
    feed.push({ viewer: ev.viewer, text: '➕ followed — 🏮 lantern! Collection radius doubled for ' + Math.round(SETTINGS.lanternMs / 1000) + 's!' });
    TikLive.audio.pop();
    renderHud(); save();
  });
  TikLive.on('join', function (ev) {
    // Firefly effect only — no game effect.
    for (var i = 0; i < 5; i++) {
      state.particles.push({ x: 200 + Math.random() * 680, y: 200 + Math.random() * 600, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30, life: 1500, maxLife: 1500, color: '#facc15', size: 3, kind: 'spark' });
    }
    feed.push({ viewer: ev.viewer, text: 'joined the riverside — fireflies dance! ✨' });
  });

  // ------------------------------------------------------------ loop
  setInterval(function () {
    if (!TikLive.isConnected()) return; // disconnect freezes drift + timer
    // depth: periodic monsoon gust + gust expiry
    if (state.phase === 'river' && Date.now() >= D.nextGustAt && Date.now() >= D.gustUntil &&
        Date.now() - D.lastGustAt >= 20000) startGust(null);
    if (D.shelter && Date.now() >= D.gustUntil) {
      D.shelter = null;
      feed.push({ viewer: null, text: '💨 The gust blows itself out — candles relit, river steady again.' });
    }
    if (state.phase === 'river' && Date.now() >= state.roundEndsAt) { endRound(); return; }
    if (state.phase === 'intermission' && Date.now() >= state.phaseEndsAt) { newRound(); return; }
    renderHud();
  }, 250);
  setInterval(function () {
    var t = Date.now();
    var dt = Math.min(0.1, (t - lastFrame) / 1000);
    lastFrame = t;
    update(dt);
  }, 50);

  // ------------------------------------------------------------ boot
  spawnNPCs();
  renderHud();
  requestAnimationFrame(function () { draw(Date.now()); });

  window.__tikliveDemoSequence = [
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'SWIM' }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'BOAT' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: 'HOOK' }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 1000 },
    { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 199 }, delayMs: 1000 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 999 }, delayMs: 1000 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 25 }, delayMs: 1000 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'hello everyone!' }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ruby', photoUrl: '' }, coins: 10 }, delayMs: 1000 },
    { event: { type: 'gift', viewer: { name: 'Kai', photoUrl: '' }, coins: 199 }, delayMs: 1000 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'BOAT' }, delayMs: 1000 },
    { event: { type: 'like', viewer: { name: 'Liam', photoUrl: '' }, count: 25 }, delayMs: 1000 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        round: state.round, phase: state.phase,
        remainingMs: state.phase === 'river' ? Math.max(0, state.roundEndsAt - Date.now()) : Math.max(0, state.phaseEndsAt - Date.now()),
        krathongs: state.krathongs.length,
        queued: state.queue.length,
        collectors: state.collectors.length,
        coins: state.collectors.filter(function (c) { return !c.npc; }).map(function (c) { return { name: c.name, type: c.type, coins: c.coins, catches: c.catches, speed: Math.round(speedOf(c)) }; }),
        riverStar: state.riverStar, riverStarCoins: state.riverStarCoins,
        totalSpawned: state.totalSpawned, totalCollected: state.totalCollected, totalLost: state.totalLost,
        totalComments: state.totalComments, totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        moon: D.moon, wishes: D.wishes, mists: D.mists, mistActive: Date.now() < D.mistUntil,
        lotusVotes: D.lotusVotes, marigoldVotes: D.marigoldVotes, mode: D.mode,
        gusts: D.gusts, gustActive: Date.now() < D.gustUntil,
        gustInMs: Math.max(0, D.nextGustAt - Date.now()),
        shelter: D.shelter ? D.shelter.count : 0, shelterWins: D.shelterWins,
        relaunch: D.relaunch ? D.relaunch.count : null,
        relaunchNames: D.relaunch ? D.relaunch.names.slice() : null, relaunchSaves: D.relaunchSaves,
        bloomsPending: D.bloomsPending, bloomsClaimed: D.bloomsClaimed,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topGustCaller: (function () { var t = topOf(D.gustCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps,
        coinsByName: (function () { var m = {}; eachCollector(function (cc) { m[cc.name] = cc.coins; }); return m; })()
      };
    },
    reset: function () {
      state = freshState();
      spawnNPCs();
      resetDepthAll();
      cooldowns.reset();
      starOverlayEl.classList.add('hidden');
      store.clear();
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
  wrap: '#lk-canvas-wrap', cta: '#lk-cta', accent: '#0ea5e9', accent2: '#fbbf24',
  shape: 'petal', colors: ['#fbbf24','#f472b6','#fde68a','#7dd3fc','#ffffff'],
  grav: 0.07, drift: 1.1, rise: 0.55, heroLabel: '🪙 RIVER LEADER', prefix: '', suffix: ' coins',
  combo: '🏮 LANTERN WAVE', scale: [523,587,659,784,880,1047,1175,1319], leaderVerb: 'leads the river',
  labels: { like: 'CURRENT BOOST', share: '🔁 FREE KRATHONG', follow: '🏮 LANTERN +RADIUS',
    giftSmall: '🪷 KRATHONG 10🪙', giftMedium: '🕯️ KRATHONG 50🪙', giftLarge: '✨ GOLDEN 200🪙' },
  prompts: ['🌕 WISH 60+ · 💨 SHELTER ×3 · LOTUS/MARIGOLD vote',
    '💬 SWIM · HOOK · BOAT · 🌕 WISH 60+ · 💨 SHELTER ×3', '🎁 Gift floats a krathong full of coins!',
    '🪷 RELAUNCH ×3 saves trailers · 🌸 BLOOM claims the golden lotus'],
  attract: ['💬 Type SWIM, HOOK or BOAT to join the river', '🎁 Gifts float krathongs — catch them for coins',
    '🚤 Boats carry 3, swimmers 1, hooks pull from the bank', '👑 Most coins at round end is crowned River Star',
    '🌕 Charge the moon, then WISH at 60+ — 100 brings river mist!'],
  focal: function (ev) { var t = (ev.text || '').toUpperCase();
    if (t.indexOf('BOAT') !== -1) return [0.5, 0.62]; if (t.indexOf('HOOK') !== -1) return [0.14, 0.5];
    return [0.5, 0.4]; },
  commentLabel: function (ev) { var t = (ev.text || '').toUpperCase();
    if (t.indexOf('BOAT') !== -1) return '🚤 BOAT!';
    if (t.indexOf('HOOK') !== -1) return '🪝 HOOK!';
    if (t.indexOf('SWIM') !== -1) return '🏊 SWIMMER!';
    return null; },
  hero: function (s) { var sorted = s.coins.slice().sort(function (a, b) { return b.coins - a.coins; });
    var top = sorted[0];
    return { v: top ? top.coins : 0, danger: false,
      sub: top && top.coins > 0 ? '@' + top.name + ' leads the river' :
        s.krathongs + ' krathongs afloat — go catch one!' }; },
  leader: function (s) { var sorted = s.coins.slice().sort(function (a, b) { return b.coins - a.coins; });
    return sorted[0] && sorted[0].coins > 0 ? '@' + sorted[0].name : null; },
  tension: function (s) { var sorted = s.coins.slice().sort(function (a, b) { return b.coins - a.coins; });
    if (sorted.length >= 2 && sorted[0].coins > 0 && sorted[0].coins - sorted[1].coins <= 20)
      return '😱 @' + sorted[1].name + ' is ' + (sorted[0].coins - sorted[1].coins) + ' coins behind!';
    if (s.phase === 'river' && s.remainingMs < 15000 && s.remainingMs > 0) return '⏰ Final seconds on the river!';
    if (s.krathongs >= 8) return '🪷 The river is FULL of krathongs!';
    return null; },
  ended: function (p, s) { return p.phase === 'river' && s.phase === 'intermission'; },
  recap: function (s) { return { title: '👑 @' + (s.riverStar || '—') + ' IS RIVER STAR!',
    lines: ['🪙 Winning haul: ' + s.riverStarCoins + ' coins',
      '🪷 Collected: ' + s.totalCollected + ' · drifted away: ' + s.totalLost,
      'Collectors on the river: ' + s.collectors] }; }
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

