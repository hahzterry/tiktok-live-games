/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Escort Caravan — guards protect 3 treasure carts on the road to the town
   gate; bandits ambush them. At least one cart through = guards win.
   All carts looted = bandits win. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '051-escort-caravan',
    guardWords: ['GUARD', '1'],      // comment to join the guards
    banditWords: ['BANDIT', '2'],    // comment to join the bandits
    cartsPerRun: 3,
    cartHp: 100,
    // TEST-FRIENDLY pace so the harness sees real progress; real stream:
    // 0.45 (%/s) ≈ a 3–5 minute run.
    caravanSpeedPctPerSec: 6,
    runCapMs: 60000,                 // soft cap; real stream: 300000 (5 min)
    resultsMs: 8000,                 // results screen before the next caravan
    autoStartNextRun: true,
    commentPoints: 1,                // side points per side comment
    joinPoints: 5,                   // side points for first picking a side
    commentCooldownMs: 2000,         // per-viewer cooldown (spam guard)
    likesPerTenPoints: 50,           // 50 likes = 10 side points
    sharePoints: 20,
    followDoubleFirstPick: true,     // follower's first side pick counts double
    followPointsIfJoined: 10,
    meterThreshold: 30,              // side points per shield/repair or ambush
    shieldRepair: 15,                // guard threshold: repair + a shield
    ambushDamage: 18,                // bandit threshold: ambush damage
    ambushDamagePerRun: 2,           // difficulty: later runs hit harder
    // Gift job depends on the gifter's side: guards repair, bandits damage.
    // Flip to 'opposite' to make gifts sabotage the other side instead.
    giftAppliesTo: 'own',            // 'own' | 'opposite'
    giftNoSideJoinsSmaller: true,    // a gift with no side joins the smaller side
    giftRepair: { small: 12, medium: 25, large: 20 },  // large repairs ALL carts
    giftDamage: { small: 12, medium: 22, large: 40 },
    roadblockSlowMs: 6000,           // medium bandit gift slows the caravan
    roadblockSlowFactor: 0.35,
    guardsWinTies: true,             // arrival + fatal ambush same tick = arrived
    fighterCapPerSide: 8,            // on-screen fighters per side
    aiGuards: ['Bramble 🤖', 'Wren 🤖'],   // house NPCs keep the road alive
    aiBandits: ['Thistle 🤖', 'Rook 🤖'],
    leaderboardRows: 4
  };
  // Pass-13: host round-length knob (config roundSeconds, 0 = game
  // default). Captured at round start/reset; sub-timers unchanged.
  var effRoundMs = TikLive.roundSeconds(SETTINGS.runCapMs / 1000) * 1000;
  function armRoundMs() {
    effRoundMs = TikLive.roundSeconds(SETTINGS.runCapMs / 1000) * 1000;
    return effRoundMs;
  }

  // ------------------------------------------------------------ state
  var state;
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(4);
  var queueFx = TikLive.createQueue({ minGapMs: 250 });
  var cooldowns = TikLive.createCooldowns();
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var bannerTimer = null;

  var els = {};
  ['run', 'distance', 'carts-alive', 'phase', 'cart-bars', 'guards', 'bandits',
   'caravan', 'banner', 'results', 'results-emoji', 'results-title',
   'results-sub', 'fx', 'guard-fill', 'bandit-fill', 'guard-score',
   'bandit-score', 'top-guard', 'top-bandit', 'trees'].forEach(function (id) {
    els[id] = document.getElementById('ec-' + id);
  });
  document.getElementById('ec-feed').appendChild(feed.root);
  document.getElementById('ec-leaderboard').appendChild(board.root);

  /* ---- DEPTH PASS (bespoke caravan road): MOMENTUM charged by comments/
     likes/gifts — GALLOP at 60-99 surges +8% of the road and patches the
     weakest cart +10, 100 unspent is a STAMPEDE (spooked horses: front
     cart 10 dmg + roadblock-slow 5s); SHORTCUT vs HIGHROAD route vote,
     first to 3, switchable, 45s (shortcut: speed x1.6 but cart damage
     x1.5; highroad: speed x0.75 but cart damage halved); periodic
     ROCKSLIDE (also chat-summoned ROCKSLIDE) vs CLEAR x3 distinct in
     12s or the front cart takes 20 and the road slows; RALLY x3
     comeback (+25 HP all alive carts, shield, +5% road) once per run
     when a cart is looted or alive HP drops to 40%; a GOLDEN HORSESHOE
     to claim (HORSESHOE, +15 HP all alive carts, shield, +4% road)
     every 5 gifts; Road Crew XP ranks persisted in localStorage. All
     depth words exact-match, guarded to the rolling phase. ---- */
  var CREW_KEY = TikLive.roomKey('051-escort-caravan-road-crew');
  var D = { momentum: 0, gallops: 0, stampedes: 0, stampedeUntil: 0,
    shortcutVotes: 0, highroadVotes: 0, mode: null, modeUntil: 0, voters: {},
    rockslides: 0, lastRockslideAt: 0, hazardUntil: 0, clear: null,
    clearWins: 0, rockslideHits: 0, nextRockslideAt: Date.now() + 50000,
    rockslideCallers: {},
    rally: null, rallySaves: 0, rallyUsed: false,
    giftsThisRun: 0, horseshoesPending: 0, horseshoesClaimed: 0,
    crew: {}, rankUps: 0, chargeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Trailhand', 'Outrider', 'Road Warden', 'Caravan Captain', 'Gate Legend'];
  var RANK_SHORT = ['Trail', 'Outrider', 'Warden', 'Captain', 'Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' is now a ' + RANK_NAMES[b.rank] + ' of the Road Crew!' }); }
    saveCrew();
  }
  function dTopOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null,
        rankShort: withRank ? RANK_SHORT[map[n].rank] : null }; }
    return best;
  }
  function surgeDistance(pct) {
    state.distancePct = Math.min(100, state.distancePct + pct);
    if (state.distancePct >= 100 && aliveCarts().length && state.phase === 'rolling') endRun('guards');
  }
  function checkRally() {
    if (D.rally || D.rallyUsed || state.phase !== 'rolling') return;
    var alive = aliveCarts();
    if (!alive.length) return;
    var hp = alive.reduce(function (s, c) { return s + c.hp; }, 0);
    var max = alive.reduce(function (s, c) { return s + c.maxHp; }, 0);
    if (state.cartsLost < 1 && hp > max * 0.4) return;
    D.rally = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '📯 The caravan is reeling (' + alive.length +
      ' cart(s) left, ' + hp + ' HP) — chat: RALLY x3 to regroup (+25 HP, shield, +5% road)!' });
  }
  function addCharge(n) {
    if (state.phase !== 'rolling' || n <= 0) return;
    if (D.momentum + n >= 100) {
      D.momentum = 0; D.stampedes++; D.stampedeUntil = Date.now() + 8000;
      state.slowedUntil = Date.now() + 5000;
      feed.push({ viewer: null, text: '🐎💨 STAMPEDE! Momentum hit 100 unspent — spooked horses bolt, front cart takes 10 and the caravan crawls!' });
      TikLive.audio.thud();
      damageCart(frontCart(), 10, '🐎 STAMPEDE! Spooked horses smash a cart for 10!');
    } else D.momentum += n;
  }
  function startRockslide(caller) {
    var now = Date.now();
    D.lastRockslideAt = now; D.hazardUntil = now + 12000; D.rockslides++;
    D.nextRockslideAt = now + 60000;
    D.clear = { by: {}, count: 0 };
    if (caller) D.rockslideCallers[caller] = (D.rockslideCallers[caller] || 0) + 1;
    banner('🪨 ROCKSLIDE! CLEAR x3 or the front cart takes 20!');
    feed.push({ viewer: null, text: '🪨 ROCKSLIDE' + (caller ? ' (called down by ' + caller + ')' : '') +
      ' — boulders block the road! Chat: CLEAR x3 within 12s or the front cart takes 20 and the road slows!' });
    burst('🪨', 5);
    TikLive.audio.thud();
  }
  function resetRunDepth() {
    D.momentum = 0; D.stampedeUntil = 0;
    D.shortcutVotes = 0; D.highroadVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazardUntil = 0; D.clear = null; D.nextRockslideAt = Date.now() + 50000;
    D.rally = null; D.rallyUsed = false;
    D.giftsThisRun = 0; D.horseshoesPending = 0; D.chargeAt = {};
  }
  function resetDepthAll() {
    resetRunDepth();
    D.gallops = 0; D.stampedes = 0;
    D.rockslides = 0; D.lastRockslideAt = 0; D.clearWins = 0; D.rockslideHits = 0;
    D.rockslideCallers = {};
    D.rallySaves = 0; D.horseshoesClaimed = 0;
    D.crew = {}; D.rankUps = 0;
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { charge: document.getElementById('d-charge'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.stampedeUntil) set(dEls.charge, '🐎 STAMPEDE!', 'd-bad');
    else set(dEls.charge, D.momentum >= 60 ? '🐴 GALLOP ' + D.momentum + '!' :
      '🐴 momentum ' + D.momentum + '/60', D.momentum >= 60 ? 'd-ready' : '');
    set(dEls.vote, '⚡SHORTCUT ' + D.shortcutVotes + '·🏔️HIGHROAD ' + D.highroadVotes +
      (D.mode === 'shortcut' ? ' ⚡' : D.mode === 'highroad' ? ' 🏔️' : ''), D.mode ? 'd-ready' : '');
    if (D.rally) set(dEls.context, '📯 RALLY ' + D.rally.count + '/3!', 'd-ready');
    else if (Date.now() < D.hazardUntil) set(dEls.context,
      '🪨 CLEAR ' + (D.clear ? D.clear.count : 0) + '/3', 'd-bad');
    else if (D.horseshoesPending > 0) set(dEls.context, '🧲 HORSESHOE ×' + D.horseshoesPending + '!', 'd-ready');
    else if (state.shield) set(dEls.context, '🛡️ shield ready', 'd-ready');
    else set(dEls.context, '🧲 horseshoe ' + (D.giftsThisRun % 5) + '/5 gifts', '');
    var top = dTopOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 Road Crew XP', '');
  }
  // Depth words are exact-match only ("gallop please" stays a normal comment).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (state.phase !== 'rolling') {
      feed.push({ viewer: ev.viewer, text: '🐴 the caravan is not rolling yet — pick GUARD or BANDIT first!' });
      return;
    }
    if (word === 'GALLOP') {
      if (D.momentum < 60) feed.push({ viewer: ev.viewer, text: '🐴 momentum at ' + D.momentum + '/60 — comments, likes and gifts build it!' });
      else {
        D.momentum = 0; D.gallops++; awardXP(ev.viewer, 10);
        var wc = weakestCart();
        if (wc) wc.hp = Math.min(wc.maxHp, wc.hp + 10);
        banner('🐴 GALLOP! ' + name + ' spurs the caravan +8% road!');
        feed.push({ viewer: null, text: '🐴 GALLOP! ' + name + ' spurs the horses — caravan surges +8% of the road, weakest cart patched +10 HP!' });
        burst('🐴', 6);
        TikLive.audio.fanfare();
        surgeDistance(8);
      }
    } else if (word === 'SHORTCUT' || word === 'HIGHROAD') {
      var route = word === 'SHORTCUT' ? 'shortcut' : 'highroad';
      var prev = D.voters[name];
      if (prev !== route) {
        if (prev === 'shortcut') D.shortcutVotes--; else if (prev === 'highroad') D.highroadVotes--;
        D.voters[name] = route;
        if (route === 'shortcut') D.shortcutVotes++; else D.highroadVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (route === 'shortcut' ? '⚡ SHORTCUT' : '🏔️ HIGHROAD') +
          ' — SHORTCUT ' + D.shortcutVotes + ' · HIGHROAD ' + D.highroadVotes + ' (first to 3 sets the route!)' });
        if (D.shortcutVotes >= 3 || D.highroadVotes >= 3) {
          D.mode = D.shortcutVotes >= 3 ? 'shortcut' : 'highroad';
          D.modeUntil = Date.now() + 45000;
          D.shortcutVotes = 0; D.highroadVotes = 0; D.voters = {};
          banner(D.mode === 'shortcut' ? '⚡ SHORTCUT! Fast road, harder hits!' : '🏔️ HIGHROAD! Slow and safe!');
          feed.push({ viewer: null, text: D.mode === 'shortcut'
            ? '⚡ SHORTCUT for 45s — caravan speed x1.6, but cart damage x1.5!'
            : '🏔️ HIGHROAD for 45s — caravan speed x0.75, but cart damage halved!' });
          TikLive.audio.pop();
        }
      }
    } else if (word === 'ROCKSLIDE') {
      if (state.distancePct < 5)
        feed.push({ viewer: ev.viewer, text: '🪨 the caravan just departed — no cliffs to shake loose yet!' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastRockslideAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🪨 the cliffs need a breather — rockslide recharging!' });
      else startRockslide(name);
    } else if (word === 'CLEAR') {
      if (Date.now() < D.hazardUntil && D.clear && !D.clear.by[name]) {
        D.clear.by[name] = 1; D.clear.count++;
        awardXP(ev.viewer, 5);
        if (D.clear.count >= 3) {
          D.hazardUntil = 0; D.clear = null; D.clearWins++;
          var wc2 = weakestCart();
          if (wc2) wc2.hp = Math.min(wc2.maxHp, wc2.hp + 10);
          banner('🪨 Road cleared! Caravan surges +3%!');
          feed.push({ viewer: null, text: '🪨 CLEARED! The crew shifts the boulders — caravan surges +3% of the road, weakest cart patched +10 HP!' });
          burst('✨', 5);
          TikLive.audio.pop();
          surgeDistance(3);
        } else feed.push({ viewer: ev.viewer, text: '🪨 CLEAR ' + D.clear.count + '/3 — heave those boulders!' });
      }
    } else if (word === 'RALLY') {
      if (D.rally && !D.rally.by[name]) {
        D.rally.by[name] = 1; D.rally.count++;
        awardXP(ev.viewer, 10);
        if (D.rally.count >= 3) {
          D.rally = null; D.rallySaves++; D.rallyUsed = true;
          aliveCarts().forEach(function (c) { c.hp = Math.min(c.maxHp, c.hp + 25); });
          state.shield = true;
          banner('📯 RALLY! Caravan regroups — +25 HP, shield up!');
          feed.push({ viewer: null, text: '📯 RALLY! The road crew regroups the caravan — every cart +25 HP, shield raised, +5% of the road!' });
          burst('📯', 6);
          TikLive.audio.fanfare();
          surgeDistance(5);
        } else feed.push({ viewer: ev.viewer, text: '📯 RALLY ' + D.rally.count + '/3 — sound the horn again!' });
      }
    } else if (word === 'HORSESHOE') {
      if (D.horseshoesPending > 0) {
        D.horseshoesPending--; D.horseshoesClaimed++;
        awardXP(ev.viewer, 15);
        aliveCarts().forEach(function (c) { c.hp = Math.min(c.maxHp, c.hp + 15); });
        state.shield = true;
        banner('🧲 ' + name + ' claims the GOLDEN HORSESHOE!');
        feed.push({ viewer: null, text: '🧲 ' + name + ' claimed the GOLDEN HORSESHOE — every cart +15 HP, shield raised, +4% of the road!' });
        burst('🧲', 6);
        TikLive.audio.chaChing();
        surgeDistance(4);
      }
    }
    renderDepth(); renderAll(); save();
  }

  function freshCarts() {
    var carts = [];
    for (var i = 0; i < SETTINGS.cartsPerRun; i++) {
      carts.push({ id: i + 1, hp: SETTINGS.cartHp, maxHp: SETTINGS.cartHp, status: 'rolling' });
    }
    return carts;
  }
  function freshState() {
    return {
      phase: 'waiting',            // waiting | rolling | results
      runNumber: 1,
      distancePct: 0,              // 0 = departed, 100 = at the gate
      carts: freshCarts(),
      shield: false,
      slowedUntil: 0,
      runStartedAt: 0,
      resultsEndsAt: 0,
      winner: null,                // 'guards' | 'bandits'
      cartsSaved: 0, cartsLost: 0,
      players: {},                 // name -> {viewer, side, points, lastPointAt, ai}
      playerOrder: [],
      sideScore: { guard: 0, bandit: 0 },     // lifetime-of-run side points
      sideMeter: { guard: 0, bandit: 0 },     // progress to next threshold
      thresholdsFired: { guard: 0, bandit: 0 },
      likeRemainder: { guard: 0, bandit: 0 },
      pendingDouble: {},           // followers whose first pick counts double
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, travellers: 0
    };
  }
  state = freshState();

  // ------------------------------------------------------------ helpers
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function realPlayers() {
    return state.playerOrder.filter(function (n) { return state.players[n] && !state.players[n].ai; });
  }
  function sideCount(side) {
    return realPlayers().filter(function (n) { return state.players[n].side === side; }).length;
  }
  function aliveCarts() { return state.carts.filter(function (c) { return c.status === 'rolling'; }); }
  function weakestCart() {
    var alive = aliveCarts();
    if (!alive.length) return null;
    return alive.slice().sort(function (a, b) { return a.hp - b.hp; })[0];
  }
  function frontCart() { return aliveCarts()[0] || null; }
  function topOf(side) {
    var names = realPlayers().filter(function (n) { return state.players[n].side === side; });
    if (!names.length) return null;
    names.sort(function (a, b) {
      var pa = state.players[a], pb = state.players[b];
      if (pb.points !== pa.points) return pb.points - pa.points;
      return pa.lastPointAt - pb.lastPointAt;
    });
    return { name: names[0], points: state.players[names[0]].points };
  }
  function banner(text) {
    els.banner.textContent = text;
    els.banner.classList.remove('hidden');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { els.banner.classList.add('hidden'); }, 2600);
  }
  function burst(emoji, n) { spawnBurst(emoji, n); }
  function save() {
    store.save({ runNumber: state.runNumber, sideScore: state.sideScore,
      winner: state.winner, cartsSaved: state.cartsSaved, cartsLost: state.cartsLost });
  }

  function ensurePlayer(ev, side, opts) {
    opts = opts || {};
    var name = ev.viewer.name;
    var p = state.players[name];
    if (!p) {
      p = { viewer: viewerObj(ev), side: side, points: 0,
            lastPointAt: Date.now(), ai: !!opts.ai };
      state.players[name] = p;
      state.playerOrder.push(name);
      return { player: p, isNew: true, switched: false };
    }
    if (side && p.side !== side && !p.ai) {
      p.side = side;
      return { player: p, isNew: false, switched: true };
    }
    return { player: p, isNew: false, switched: false };
  }

  function maybeStartRun() {
    if (state.phase === 'waiting' && realPlayers().length >= 1) {
      state.phase = 'rolling';
      state.runStartedAt = Date.now(); armRoundMs();
      D.nextRockslideAt = Date.now() + 50000; // depth: periodic rockslide armed from departure
      banner('🐴 The caravan rolls out! Guard it to the gate!');
      feed.push({ viewer: null, text: '🐴 Run #' + state.runNumber + ' departs — ' +
        SETTINGS.cartsPerRun + ' treasure carts on the road!' });
      TikLive.audio.beep(523, 160);
    }
  }

  function addSidePoints(name, side, n, reason) {
    if (n <= 0 || state.phase === 'results') return;
    var p = state.players[name];
    if (p && !p.ai) { p.points += n; p.lastPointAt = Date.now(); }
    state.sideScore[side] += n;
    state.sideMeter[side] += n;
    while (state.sideMeter[side] >= SETTINGS.meterThreshold) {
      state.sideMeter[side] -= SETTINGS.meterThreshold;
      state.thresholdsFired[side]++;
      if (side === 'guard') fireGuardThreshold(name);
      else fireBanditThreshold(name);
      if (state.phase === 'results') break;
    }
    renderAll();
  }
  function fireGuardThreshold(name) {
    state.shield = true;
    var cart = weakestCart();
    if (cart) cart.hp = Math.min(cart.maxHp, cart.hp + SETTINGS.shieldRepair);
    banner('🛡️ Guard shield up! Cart repaired +' + SETTINGS.shieldRepair);
    feed.push({ viewer: null, text: '🛡️ Guard meter full — shield raised, weakest cart repaired +' +
      SETTINGS.shieldRepair + ' HP!' });
    burst('🛡️', 4);
    TikLive.audio.pop();
  }
  function fireBanditThreshold(name) {
    var dmg = SETTINGS.ambushDamage + (state.runNumber - 1) * SETTINGS.ambushDamagePerRun;
    damageCart(frontCart(), dmg, '🏹 AMBUSH! Bandits strike for ' + dmg + '!');
  }
  function damageCart(cart, dmg, label) {
    if (!cart || state.phase === 'results') return;
    // depth: route vote bends incoming damage (shortcut x1.5, highroad halved)
    if (D.mode === 'shortcut') dmg = Math.ceil(dmg * 1.5);
    else if (D.mode === 'highroad') dmg = Math.ceil(dmg / 2);
    if (state.shield) {
      state.shield = false;
      banner('🛡️ Shield blocks the attack!');
      feed.push({ viewer: null, text: '🛡️ The guard shield absorbs the hit — no damage!' });
      burst('✨', 5);
      TikLive.audio.beep(880, 140);
      renderAll();
      return;
    }
    cart.hp = Math.max(0, cart.hp - dmg);
    banner(label);
    burst('💥', 5);
    TikLive.audio.thud();
    if (cart.hp <= 0) {
      cart.status = 'destroyed';
      state.cartsLost++;
      feed.push({ viewer: null, text: '🔥 Cart #' + cart.id + ' is looted and burning! ' +
        aliveCarts().length + ' cart(s) left!' });
      TikLive.audio.sad();
      if (!aliveCarts().length) endRun('bandits');
    } else {
      feed.push({ viewer: null, text: '💥 Cart #' + cart.id + ' takes ' + dmg +
        ' damage (' + cart.hp + '/' + cart.maxHp + ' HP)!' });
    }
    checkRally(); // depth: a looted cart / battered caravan opens RALLY
    renderAll();
  }
  function repairCart(cart, amount, label) {
    if (!cart) return;
    cart.hp = Math.min(cart.maxHp, cart.hp + amount);
    banner(label);
    burst('🔨', 4);
    TikLive.audio.pop();
    renderAll();
  }

  function endRun(winner) {
    if (state.phase === 'results') return;
    D.hazardUntil = 0; D.clear = null; D.rally = null; // depth: no hazard/comeback into intermission
    D.mode = null; D.modeUntil = 0; D.shortcutVotes = 0; D.highroadVotes = 0; D.voters = {};
    state.phase = 'results';
    state.winner = winner;
    state.resultsEndsAt = Date.now() + SETTINGS.resultsMs;
    if (winner === 'guards') {
      state.cartsSaved = aliveCarts().length;
      state.carts.forEach(function (c) { if (c.status === 'rolling') c.status = 'arrived'; });
      els['results-emoji'].textContent = '🏰🎉';
      els['results-title'].textContent = 'GUARDS WIN!';
      TikLive.audio.fanfare();
      burst('🎉', 8);
    } else {
      els['results-emoji'].textContent = '🏹💰';
      els['results-title'].textContent = 'BANDITS WIN!';
      TikLive.audio.sad();
      burst('💰', 6);
    }
    var tg = topOf('guard'), tb = topOf('bandit');
    els['results-sub'].textContent =
      'Run #' + state.runNumber + ' — carts saved: ' + state.cartsSaved +
      ' · carts lost: ' + state.cartsLost +
      ' · 🛡️ Top guard: ' + (tg ? tg.name + ' (' + tg.points + ' pts)' : '—') +
      ' · 🏹 Top bandit: ' + (tb ? tb.name + ' (' + tb.points + ' pts)' : '—') +
      (SETTINGS.autoStartNextRun ? ' · Next caravan setting out…' : '');
    els.results.classList.remove('hidden');
    feed.push({ viewer: null, text: (winner === 'guards' ? '🏰 GUARDS WIN run #' : '🏹 BANDITS WIN run #') +
      state.runNumber + '! Saved ' + state.cartsSaved + ', lost ' + state.cartsLost + '.' });
    renderAll(); save();
  }
  function nextRun() {
    var keepPlayers = state.players, keepOrder = state.playerOrder;
    var run = state.runNumber + 1;
    var totals = { totalLikes: state.totalLikes, totalGifts: state.totalGifts,
      totalComments: state.totalComments, totalShares: state.totalShares,
      totalFollows: state.totalFollows, travellers: state.travellers };
    state = freshState();
    state.runNumber = run;
    state.players = keepPlayers;
    state.playerOrder = keepOrder;
    Object.keys(totals).forEach(function (k) { state[k] = totals[k]; });
    resetRunDepth(); // depth: fresh momentum/vote/hazard/rally/horseshoe each run (crew persists)
    els.results.classList.add('hidden');
    feed.push({ viewer: null, text: '🐴 A new caravan loads up for run #' + run +
      ' — ambushes hit harder now!' });
    maybeStartRun();
    renderAll(); save();
  }

  // ------------------------------------------------------------ rendering
  function renderHud() {
    els.run.textContent = String(state.runNumber);
    els.distance.textContent = Math.max(0, Math.round(100 - state.distancePct)) + '%';
    els['carts-alive'].textContent = aliveCarts().length + ' / ' + SETTINGS.cartsPerRun;
    els.phase.textContent = state.phase === 'waiting' ? 'Waiting'
      : state.phase === 'rolling' ? (Date.now() < state.slowedUntil ? 'Roadblocked!' : 'Rolling')
      : 'Results';
    els['cart-bars'].innerHTML = state.carts.map(function (c) {
      var pct = Math.round((c.hp / c.maxHp) * 100);
      var cls = c.status === 'destroyed' ? 'dead' : (pct <= 40 ? 'hurt' : '');
      var icon = c.status === 'arrived' ? '🏰' : c.status === 'destroyed' ? '🔥' : '🛒';
      return '<div class="ec-cart-bar"><span class="ec-cart-bar-k">' + icon + ' Cart #' + c.id +
        ' · ' + c.hp + '/' + c.maxHp + ' HP</span><div class="ec-cart-track">' +
        '<div class="ec-cart-fill ' + cls + '" style="width:' + pct + '%"></div></div></div>';
    }).join('');
    els['guard-fill'].style.height = Math.min(100, (state.sideMeter.guard / SETTINGS.meterThreshold) * 100) + '%';
    els['bandit-fill'].style.height = Math.min(100, (state.sideMeter.bandit / SETTINGS.meterThreshold) * 100) + '%';
    els['guard-score'].textContent = TikLive.fmtNum(state.sideScore.guard);
    els['bandit-score'].textContent = TikLive.fmtNum(state.sideScore.bandit);
    var tg = topOf('guard'), tb = topOf('bandit');
    els['top-guard'].querySelector('.ec-top-v').textContent =
      tg ? tg.name + ' · ' + tg.points + ' pts' : 'comment GUARD!';
    els['top-bandit'].querySelector('.ec-top-v').textContent =
      tb ? tb.name + ' · ' + tb.points + ' pts' : 'comment BANDIT!';
  }
  function fighterHTML(name) {
    var p = state.players[name];
    var role = p.side === 'guard' ? '🛡️ Guard' : '🏹 Bandit';
    return '<span class="ec-fighter ' + p.side + '">' + TikLive.avatarHTML(p.viewer, 52) +
      '<span class="ec-fighter-name">' + TikLive.escapeHtml(name) + '</span>' +
      '<span class="ec-fighter-role">' + role + (p.ai ? '' : ' · ' + p.points) + '</span></span>';
  }
  function renderFlanks() {
    ['guard', 'bandit'].forEach(function (side) {
      var names = state.playerOrder.filter(function (n) {
        return state.players[n] && state.players[n].side === side;
      }).slice(0, SETTINGS.fighterCapPerSide);
      var el = side === 'guard' ? els.guards : els.bandits;
      el.innerHTML = names.length ? names.map(fighterHTML).join('')
        : '<span class="ec-flank-empty">' + (side === 'guard' ? '🛡️ No guards yet — comment GUARD!' : '🏹 No bandits yet — comment BANDIT!') + '</span>';
    });
  }
  function renderCaravan() {
    // Carts travel bottom (departure) to top (gate), staggered in a column.
    els.caravan.innerHTML = state.carts.map(function (c, i) {
      var pct = Math.max(4, Math.min(84, 6 + state.distancePct * 0.72 - i * 13));
      var emoji = c.status === 'destroyed' ? '🔥🛒' : c.status === 'arrived' ? '🏰💰' : '🐴🛒💰';
      return '<div class="ec-cart' + (c.status === 'destroyed' ? ' dead' : '') +
        '" style="bottom:' + pct + '%">' +
        (state.shield && i === 0 && c.status === 'rolling' ? '<div class="ec-shield">🛡️</div>' : '') +
        '<div class="ec-cart-emoji">' + emoji + '</div>' +
        '<span class="ec-cart-label">Cart #' + c.id + ' · ' + c.hp + ' HP</span></div>';
    }).join('');
  }
  function renderLeaderboard() {
    var rows = realPlayers().slice().sort(function (a, b) {
      return state.players[b].points - state.players[a].points;
    }).slice(0, SETTINGS.leaderboardRows).map(function (n) {
      var p = state.players[n];
      return { name: (p.side === 'guard' ? '🛡️ ' : '🏹 ') + n,
               photoUrl: p.viewer.photoUrl || '', value: p.points, color: TikLive.colorFor(n) };
    });
    board.render(rows);
  }
  function renderAll() { renderHud(); renderFlanks(); renderCaravan(); renderLeaderboard(); renderDepth(); }

  // ------------------------------------------------------------ events
  function sideFromText(text) {
    var words = String(text || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    if (SETTINGS.guardWords.some(function (w) { return words.indexOf(w.toUpperCase()) !== -1; })) return 'guard';
    if (SETTINGS.banditWords.some(function (w) { return words.indexOf(w.toUpperCase()) !== -1; })) return 'bandit';
    return null;
  }
  function joinSide(ev, side, via) {
    var res = ensurePlayer(ev, side);
    var name = ev.viewer.name;
    if (res.isNew || res.switched) {
      var pts = SETTINGS.joinPoints;
      var doubled = false;
      if (SETTINGS.followDoubleFirstPick && state.pendingDouble[name]) {
        pts *= 2; doubled = true; delete state.pendingDouble[name];
      }
      feed.push({ viewer: ev.viewer, text: (side === 'guard' ? '🛡️ joins the GUARDS' : '🏹 joins the BANDITS') +
        (res.switched ? ' (switches sides!)' : '') + ' +' + pts + ' pts' + (doubled ? ' (follower double!)' : '') });
      TikLive.audio.pop();
      maybeStartRun();
      addSidePoints(name, side, pts, via || 'join');
    }
    return res.player;
  }
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (depthWord === 'GALLOP' || depthWord === 'SHORTCUT' || depthWord === 'HIGHROAD' ||
        depthWord === 'ROCKSLIDE' || depthWord === 'CLEAR' || depthWord === 'RALLY' ||
        depthWord === 'HORSESHOE') {
      handleDepthWord(ev, depthWord);
      return;
    }
    var side = sideFromText(ev.text);
    if (side) {
      var wasNew = !state.players[ev.viewer.name] ||
        state.players[ev.viewer.name].side !== side;
      joinSide(ev, side, 'comment');
      if (!wasNew && cooldowns.check('comment:' + ev.viewer.name, SETTINGS.commentCooldownMs)) {
        addSidePoints(ev.viewer.name, side, SETTINGS.commentPoints, 'comment');
      }
    } else {
      var p = state.players[ev.viewer.name];
      if (p && !p.ai && cooldowns.check('comment:' + ev.viewer.name, SETTINGS.commentCooldownMs)) {
        addSidePoints(ev.viewer.name, p.side, SETTINGS.commentPoints, 'comment');
      } else if (!p) {
        feed.push({ viewer: ev.viewer, text: '👀 watches from the roadside — comment GUARD or BANDIT to pick a side!' });
      }
    }
    // depth: ordinary chat stirs momentum + Road Crew XP (5s per viewer)
    if (state.phase === 'rolling' && Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3);
    }
    renderAll();
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    addCharge(Math.min(25, Math.floor(n / 10))); // depth: likes stir momentum
    var p = state.players[ev.viewer.name];
    if (!p || p.ai) { renderHud(); renderDepth(); return; }
    state.likeRemainder[p.side] += n;
    var gain = Math.floor(state.likeRemainder[p.side] / SETTINGS.likesPerTenPoints) * 10;
    if (gain > 0) {
      state.likeRemainder[p.side] -= (gain / 10) * SETTINGS.likesPerTenPoints;
      feed.push({ viewer: ev.viewer, text: '❤️ likes feed the ' + p.side + 's +' + gain + ' pts!' });
      addSidePoints(ev.viewer.name, p.side, gain, 'like');
    }
    renderAll();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    queueFx.push({ run: function () {
      var name = ev.viewer.name;
      var p = state.players[name];
      if (!p && SETTINGS.giftNoSideJoinsSmaller) {
        var smaller = sideCount('guard') <= sideCount('bandit') ? 'guard' : 'bandit';
        p = joinSide(ev, smaller, 'gift');
      }
      if (!p) return;
      maybeStartRun();
      if (state.phase === 'rolling') { // depth: gifts stir momentum, earn crew XP, drop horseshoes
        var dTier = TikLive.tier(ev.coins);
        awardXP(ev.viewer, dTier === 'large' ? 20 : dTier === 'medium' ? 8 : 5);
        D.giftsThisRun++;
        if (D.giftsThisRun % 5 === 0 && D.horseshoesPending < 3) {
          D.horseshoesPending++;
          feed.push({ viewer: null, text: '🧲 Every 5th gift drops a GOLDEN HORSESHOE — first HORSESHOE claims +15 HP all carts, shield and +4% road!' });
        }
        addCharge(dTier === 'large' ? 18 : dTier === 'medium' ? 12 : 8);
      }
      var actingSide = SETTINGS.giftAppliesTo === 'opposite'
        ? (p.side === 'guard' ? 'bandit' : 'guard') : p.side;
      var tier = TikLive.tier(ev.coins);
      TikLive.audio.chaChing();
      if (actingSide === 'guard') {
        if (tier === 'large') {
          state.carts.forEach(function (c) {
            if (c.status === 'rolling') c.hp = Math.min(c.maxHp, c.hp + SETTINGS.giftRepair.large);
          });
          state.shield = true;
          banner('🎁 ' + name + ' summons a guard patrol! All carts +' + SETTINGS.giftRepair.large);
          feed.push({ viewer: ev.viewer, text: '🎁 LARGE gift — guard patrol! Every cart repaired +' +
            SETTINGS.giftRepair.large + ' and shield raised! 🛡️' });
          burst('🛡️', 6);
        } else if (tier === 'medium') {
          state.shield = true;
          repairCart(weakestCart(), SETTINGS.giftRepair.medium,
            '🎁 ' + name + ' repairs a cart +' + SETTINGS.giftRepair.medium + ' + shield!');
          feed.push({ viewer: ev.viewer, text: '🎁 medium gift — repair +' + SETTINGS.giftRepair.medium + ' HP and a shield! 🔨' });
        } else {
          repairCart(weakestCart(), SETTINGS.giftRepair.small,
            '🎁 ' + name + ' patches a cart +' + SETTINGS.giftRepair.small);
          feed.push({ viewer: ev.viewer, text: '🎁 small gift — patches the weakest cart +' + SETTINGS.giftRepair.small + ' HP! 🔨' });
        }
        addSidePoints(name, 'guard', tier === 'large' ? 30 : tier === 'medium' ? 15 : 5, 'gift');
      } else {
        if (tier === 'medium') {
          state.slowedUntil = Date.now() + SETTINGS.roadblockSlowMs;
          feed.push({ viewer: ev.viewer, text: '🎁 medium gift — ROADBLOCK! The caravan crawls! 🪵' });
        }
        if (tier === 'large') feed.push({ viewer: ev.viewer, text: '🎁 LARGE gift — full ambush volley! 🏹🏹🏹' });
        else if (tier === 'small') feed.push({ viewer: ev.viewer, text: '🎁 small gift — arrow volley! 🏹' });
        damageCart(frontCart(), SETTINGS.giftDamage[tier],
          '🎁 ' + name + ' hits a cart for ' + SETTINGS.giftDamage[tier] + '!');
        addSidePoints(name, 'bandit', tier === 'large' ? 30 : tier === 'medium' ? 15 : 5, 'gift');
      }
      renderAll(); save();
    } });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    var p = state.players[ev.viewer.name];
    if (!p) {
      var smaller = sideCount('guard') <= sideCount('bandit') ? 'guard' : 'bandit';
      p = joinSide(ev, smaller, 'share');
    }
    feed.push({ viewer: ev.viewer, text: '🔁 shared the escort! +' + SETTINGS.sharePoints +
      ' pts to the ' + p.side + 's!' });
    if (state.phase === 'rolling') awardXP(ev.viewer, 3); // depth: Road Crew XP
    addSidePoints(ev.viewer.name, p.side, SETTINGS.sharePoints, 'share');
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    var p = state.players[ev.viewer.name];
    if (!p) {
      state.pendingDouble[ev.viewer.name] = true;
      feed.push({ viewer: ev.viewer, text: '➕ followed! Your first side pick counts DOUBLE — GUARD or BANDIT?' });
    } else {
      feed.push({ viewer: ev.viewer, text: '➕ followed! +' + SETTINGS.followPointsIfJoined + ' pts to the ' + p.side + 's!' });
      if (state.phase === 'rolling') awardXP(ev.viewer, 5); // depth: Road Crew XP
      addSidePoints(ev.viewer.name, p.side, SETTINGS.followPointsIfJoined, 'follow');
    }
    TikLive.audio.pop();
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.travellers++;
    feed.push({ viewer: ev.viewer, text: '🚶 a traveller appears on the road — pick GUARD or BANDIT!' });
    renderHud();
  });

  // ------------------------------------------------------------ loop
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(1000, now - lastTick);
    lastTick = now;
    if (!TikLive.isConnected()) return; // disconnect: freeze carts + HP
    if (state.phase === 'rolling') {
      // depth: periodic rockslide, hazard expiry penalty, route-mode expiry
      if (realPlayers().length > 0 && state.distancePct >= 5 && now >= D.nextRockslideAt &&
          now >= D.hazardUntil && now - D.lastRockslideAt >= 20000) startRockslide(null);
      if (D.clear && now >= D.hazardUntil) {
        D.clear = null; D.rockslideHits++;
        state.slowedUntil = now + 5000;
        feed.push({ viewer: null, text: '🪨 The rockslide crashes down — front cart takes 20 and the caravan crawls through the rubble!' });
        damageCart(frontCart(), 20, '🪨 ROCKSLIDE hits a cart for 20!');
        if (state.phase !== 'rolling') return;
      }
      if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
      var speed = SETTINGS.caravanSpeedPctPerSec * (now < state.slowedUntil ? SETTINGS.roadblockSlowFactor : 1) *
        (D.mode === 'shortcut' ? 1.6 : D.mode === 'highroad' ? 0.75 : 1); // depth: route vote bends speed
      state.distancePct = Math.min(100, state.distancePct + speed * dt / 1000);
      if (state.distancePct >= 100 && aliveCarts().length) {
        // Guards win ties: arrival is checked before any same-tick damage.
        endRun('guards');
      } else if (now - state.runStartedAt >= effRoundMs) {
        var hpLeft = aliveCarts().reduce(function (s, c) { return s + c.hp; }, 0);
        var hpMax = SETTINGS.cartsPerRun * SETTINGS.cartHp;
        endRun(hpLeft > hpMax / 2 || (SETTINGS.guardsWinTies && hpLeft === hpMax / 2) ? 'guards' : 'bandits');
      }
      renderHud(); renderCaravan(); renderDepth();
    } else if (state.phase === 'results' && SETTINGS.autoStartNextRun && now >= state.resultsEndsAt) {
      nextRun();
    }
  }, 250);

  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state, never writes it. Event reactions are
  // detected by polling (cart HP / shield / roadblock / phase changes).
  var ecC = document.getElementById('ec-canvas');
  var ecX = ecC.getContext('2d');
  var ECW = 1032, ECH = 1000;
  var ecParts = [], ecFloats = [], ecArrows = [];
  var ecPrev = { hp: [], shield: false, slowed: false, phase: '', dist: 0 };
  var ecShake = 0, ecAimUntil = 0, ecShieldPop = 0;
  var SKINS = ['#ffd9b3', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  var HAIRS = ['#3b2314', '#6b4423', '#b07d2b', '#22201e', '#8a3324', '#d9d9d9', '#5b3a8e'];

  function ecHash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function rr(x, y, w, h, r) { ecX.beginPath(); ecX.moveTo(x + r, y); ecX.arcTo(x + w, y, x + w, y + h, r); ecX.arcTo(x + w, y + h, x, y + h, r); ecX.arcTo(x, y + h, x, y, r); ecX.arcTo(x, y, x + w, y, r); ecX.closePath(); }
  function circ(x, y, r, c) { ecX.fillStyle = c; ecX.beginPath(); ecX.arc(x, y, r, 0, 7); ecX.fill(); }
  function ell(x, y, rx, ry, c, rot) { ecX.fillStyle = c; ecX.beginPath(); ecX.ellipse(x, y, rx, ry, rot || 0, 0, 7); ecX.fill(); }
  function poly(pts, c) { ecX.fillStyle = c; ecX.beginPath(); ecX.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ecX.lineTo(pts[i][0], pts[i][1]); ecX.closePath(); ecX.fill(); }
  function seg(x1, y1, x2, y2, w, c) { ecX.strokeStyle = c; ecX.lineWidth = w; ecX.lineCap = 'round'; ecX.beginPath(); ecX.moveTo(x1, y1); ecX.lineTo(x2, y2); ecX.stroke(); }
  function txt(s, x, y, size, c, align, weight) {
    ecX.font = (weight || 900) + ' ' + size + 'px system-ui, sans-serif';
    ecX.textAlign = align || 'center'; ecX.textBaseline = 'middle';
    ecX.fillStyle = c; ecX.fillText(s, x, y);
  }
  function plate(s, x, y, size, bg, fg) {
    ecX.font = '900 ' + size + 'px system-ui, sans-serif';
    var w = ecX.measureText(s).width + 22;
    rr(x - w / 2, y - size * 0.78, w, size * 1.56, size * 0.78);
    ecX.fillStyle = bg; ecX.fill();
    ecX.strokeStyle = 'rgba(255,255,255,.55)'; ecX.lineWidth = 2; ecX.stroke();
    txt(s, x, y + 1, size, fg || '#fff');
    return w;
  }
  function spawnParts(x, y, n, colors, opt) {
    opt = opt || {};
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (opt.sp || 160) * (0.3 + Math.random() * 0.9);
      ecParts.push({ x: x, y: y, vx: Math.cos(a) * sp + (opt.vx || 0), vy: Math.sin(a) * sp + (opt.vy || -60),
        g: opt.g == null ? 260 : opt.g, life: 0, max: (opt.life || 1.1) * (0.6 + Math.random() * 0.8),
        size: (opt.size || 7) * (0.5 + Math.random()), color: colors[(Math.random() * colors.length) | 0],
        shape: opt.shape || 'c', rot: Math.random() * 7, vr: (Math.random() - 0.5) * 9 });
    }
    if (ecParts.length > 700) ecParts.splice(0, ecParts.length - 700);
  }
  function spawnBurst(emoji, n) {
    if (!ecX) return;
    var cx = 300 + Math.random() * 430, cy = 380 + Math.random() * 300;
    spawnParts(cx, cy, 10 + (n || 5) * 4, ['#fbbf24', '#fde68a', '#38bdf8', '#f87171', '#a3e635', '#fff'], { sp: 210, size: 8 });
    if (!__tlF9.recap()) { var clb = __tlF9.claim(ecC, ecC.width, ecC.height, cx, cy - 30, 90, 80, 'native', emoji); if (!(clb && clb.merged)) ecFloats.push({ x: cx + (clb ? clb.dx : 0), y: cy - 30 + (clb ? clb.dy : 0), text: emoji, life: 0, max: 1.5, size: 64, tlId: clb && clb.id }); }
  }
  function ecFloat(s, x, y, c, size) { if (__tlF9.recap()) return; if (ecFloats.length >= 4) { var eo = ecFloats.shift(); if (eo) __tlF9.release(eo.tlId); } /* pass18 cap */ var cl = __tlF9.claim(ecC, ecC.width, ecC.height, x, y, Math.max(140, s.length * 26), 54, 'native', s); if (cl && cl.merged) { var mf = ecFloats.filter(function (f) { return f.tlId === cl.id; })[0]; if (mf) mf.text = s + ' \u00d7' + cl.count; return; } ecFloats.push({ x: x + (cl ? cl.dx : 0), y: y + (cl ? cl.dy : 0), text: s, life: 0, max: 1.6, size: size || 40, color: c, tlId: cl && cl.id }); }

  // ---- detailed character: faces, outfits, idle march, reactions ----
  function drawFighter(x, y, s, name, side, t, pose) {
    var h = ecHash(name), skin = SKINS[h % SKINS.length], hair = HAIRS[(h >>> 3) % HAIRS.length];
    var bob = Math.abs(Math.sin(t * 4.2 + h)) * 7;
    var step = Math.sin(t * 4.2 + h);
    var cheer = pose === 'cheer', aim = pose === 'aim';
    ecX.save(); ecX.translate(x, y - bob * s); ecX.scale(s, s);
    ell(0, 6 + bob, 44, 11, 'rgba(0,0,0,.28)');
    var guard = side === 'guard';
    var main = guard ? '#1d4ed8' : '#7f1d1d', dark = guard ? '#1e3a8a' : '#450a0a';
    var trim = guard ? '#fbbf24' : '#d97706';
    // legs + boots (marching)
    var l1 = cheer ? 0 : step * 13, l2 = cheer ? 0 : -step * 13;
    seg(-13, -58, -15 + l1, -8, 17, guard ? '#334155' : '#292524');
    seg(13, -58, 15 + l2, -8, 17, guard ? '#334155' : '#292524');
    ell(-15 + l1, -4, 15, 8, '#451a03'); ell(15 + l2, -4, 15, 8, '#451a03');
    // cloak (bandit) behind body
    if (!guard) poly([[-34, -138], [34, -138], [46, -34], [-46, -34]], '#57534e');
    // torso: tabard / tunic with belt + trim
    poly([[-30, -140], [30, -140], [36, -52], [-36, -52]], main);
    poly([[-30, -140], [30, -140], [32, -112], [-32, -112]], dark);
    seg(0, -140, 0, -56, 5, trim);
    rr(-34, -76, 68, 15, 6); ecX.fillStyle = '#451a03'; ecX.fill();
    rr(-9, -75, 18, 13, 3); ecX.fillStyle = '#fbbf24'; ecX.fill();
    if (guard) { // gold sun emblem
      circ(0, -118, 11, '#fbbf24'); circ(0, -118, 6, '#f59e0b');
    } else { // crossed straps + pouch
      seg(-26, -138, 24, -84, 9, '#78350f'); seg(26, -138, -24, -84, 9, '#78350f');
      rr(16, -70, 22, 24, 6); ecX.fillStyle = '#92400e'; ecX.fill();
      circ(27, -58, 5, '#fbbf24');
    }
    // arms
    var swing = cheer ? 0 : Math.sin(t * 4.2 + h) * 10;
    if (cheer) {
      seg(-28, -132, -52, -178, 16, main); seg(28, -132, 52, -178, 16, main);
      circ(-54, -182, 10, skin); circ(54, -182, 10, skin);
    } else if (guard) {
      seg(-28, -132, -48, -96 + swing * 0.4, 16, '#64748b'); // mail sleeve
      seg(28, -132, 46, -100 - swing * 0.4, 16, '#64748b');
      circ(47, -98 - swing * 0.4, 10, skin);
      // spear in right hand
      seg(50, -196, 50, -34, 6, '#92400e');
      poly([[50, -228], [41, -196], [59, -196]], '#e2e8f0');
      poly([[50, -196], [64, -186], [50, -172]], '#dc2626'); // pennant
      // shield on left arm
      ecX.save(); ecX.translate(-52, -104 + swing * 0.4);
      poly([[-26, -34], [26, -34], [26, 8], [0, 40], [-26, 8]], '#1d4ed8');
      ecX.strokeStyle = '#fbbf24'; ecX.lineWidth = 5; ecX.stroke();
      poly([[-26, -34], [26, -34], [26, -16], [-26, -16]], '#fbbf24');
      circ(0, 2, 10, '#fbbf24'); circ(0, 2, 5, '#fff7ed');
      ecX.restore();
    } else if (aim) {
      seg(-28, -132, -58, -140, 16, main); seg(28, -132, 40, -118, 16, main);
      circ(-60, -141, 10, skin); circ(41, -117, 10, skin);
      // drawn bow
      ecX.strokeStyle = '#78350f'; ecX.lineWidth = 7; ecX.beginPath();
      ecX.arc(-38, -140, 52, Math.PI * 0.62, Math.PI * 1.38); ecX.stroke();
      seg(-76, -176, -76, -104, 3, '#e7e5e4'); seg(-76, -140, 34, -140, 4, '#d6d3d1');
      poly([[34, -140], [20, -147], [20, -133]], '#e2e8f0');
    } else {
      seg(-28, -132, -46, -92 + swing, 16, main);
      seg(28, -132, 46, -92 - swing, 16, main);
      circ(-47, -90 + swing, 10, skin); circ(47, -90 - swing, 10, skin);
      // bow held low + quiver on back
      ecX.strokeStyle = '#78350f'; ecX.lineWidth = 6; ecX.beginPath();
      ecX.arc(-52, -92 + swing, 44, Math.PI * 0.55, Math.PI * 1.45); ecX.stroke();
      seg(30, -150, 48, -104, 13, '#78350f');
      seg(34, -152, 40, -172, 4, '#d6d3d1'); seg(42, -148, 50, -166, 4, '#d6d3d1');
    }
    // head
    var hy = -168;
    circ(-27, hy + 2, 8, skin); circ(27, hy + 2, 8, skin); // ears
    circ(0, hy, 28, skin);
    ell(-17, hy + 10, 7, 5, 'rgba(244,114,182,.5)'); ell(17, hy + 10, 7, 5, 'rgba(244,114,182,.5)');
    var blink = ((t / 2.9 + h * 0.37) % 1) < 0.035;
    if (blink) { seg(-15, hy - 2, -6, hy - 2, 4, '#1c1917'); seg(6, hy - 2, 15, hy - 2, 4, '#1c1917'); }
    else {
      circ(-10, hy - 2, 4.6, '#1c1917'); circ(10, hy - 2, 4.6, '#1c1917');
      circ(-8.5, hy - 3.5, 1.6, '#fff'); circ(11.5, hy - 3.5, 1.6, '#fff');
    }
    if (guard) { // brows + determined grin
      seg(-16, hy - 12, -5, hy - 10, 4.5, hair); seg(5, hy - 10, 16, hy - 12, 4.5, hair);
      ecX.strokeStyle = '#7c2d12'; ecX.lineWidth = 4; ecX.lineCap = 'round';
      ecX.beginPath(); ecX.arc(0, hy + 8, 11, Math.PI * 0.15, Math.PI * 0.85); ecX.stroke();
      seg(0, hy + 1, 0, hy + 6, 3.5, 'rgba(0,0,0,.25)');
    } else { // sly angled brows, mask over mouth
      seg(-16, hy - 14, -5, hy - 8, 5, '#1c1917'); seg(5, hy - 8, 16, hy - 14, 5, '#1c1917');
      poly([[-24, hy + 4], [24, hy + 4], [19, hy + 26], [-19, hy + 26]], '#991b1b');
      seg(-24, hy + 4, 24, hy + 4, 4, '#7f1d1d');
      seg(-14, hy + 14, 14, hy + 14, 3, 'rgba(0,0,0,.3)');
    }
    // headgear
    if (guard) { // steel helmet + plume
      ecX.fillStyle = '#cbd5e1'; ecX.beginPath(); ecX.arc(0, hy - 4, 30, Math.PI, 0); ecX.closePath(); ecX.fill();
      rr(-32, hy - 9, 64, 10, 5); ecX.fillStyle = '#94a3b8'; ecX.fill();
      seg(0, hy - 34, 0, hy - 12, 7, '#94a3b8');
      for (var i = 0; i < 5; i++) ell(-16 + i * 8, hy - 42 - Math.sin(i / 4 * Math.PI) * 8, 8, 13, i % 2 ? '#dc2626' : '#ef4444', (i - 2) * 0.25);
      circ(0, hy - 6, 5, '#fbbf24');
    } else { // hood
      ecX.fillStyle = '#44403c'; ecX.beginPath(); ecX.arc(0, hy - 2, 33, Math.PI * 0.95, Math.PI * 2.05); ecX.lineTo(30, hy + 22); ecX.lineTo(20, hy - 8); ecX.arc(0, hy - 2, 25, 0, Math.PI, true); ecX.lineTo(-30, hy + 22); ecX.closePath(); ecX.fill();
      poly([[0, hy - 36], [14, hy - 52], [20, hy - 30]], '#44403c'); // hood point
      circ(0, hy - 30, 5, '#d97706');
    }
    circ(42, hy + 30, 33, '#fff'); // pass13: avatar badge
    TikLive.drawAvatar(ecX, { name: name }, 42, hy + 30, 30);
    ecX.restore();
  }

  function drawHorse(x, y, s, coat, mane, t, rolling, hurt) {
    var step = rolling ? Math.sin(t * 7 + x) : 0;
    ecX.save(); ecX.translate(x, y); ecX.scale(s, s);
    ell(0, 92, 62, 13, 'rgba(0,0,0,.3)');
    // front legs stepping
    seg(-26, 38, -30 + step * 12, 84, 19, coat); seg(26, 38, 30 - step * 12, 84, 19, coat);
    ell(-30 + step * 12, 88, 14, 8, '#292524'); ell(30 - step * 12, 88, 14, 8, '#292524');
    seg(-27, 66, -29 + step * 12, 84, 15, '#f5f5f4'); seg(27, 66, 29 - step * 12, 84, 15, '#f5f5f4'); // socks
    // chest / body
    ell(0, 6, 47, 56, coat);
    ell(0, 26, 40, 40, 'rgba(255,255,255,.14)');
    // harness
    ecX.strokeStyle = '#7c2d12'; ecX.lineWidth = 10; ecX.beginPath(); ecX.arc(0, 2, 46, Math.PI * 0.15, Math.PI * 0.85); ecX.stroke();
    circ(0, 44, 9, '#fbbf24'); circ(-38, 30, 6, '#fbbf24'); circ(38, 30, 6, '#fbbf24');
    seg(-46, 30, -86, 78, 7, '#92400e'); seg(46, 30, 86, 78, 7, '#92400e'); // shafts to cart
    // neck + head (front 3/4, facing viewer-up-road)
    var nod = rolling ? Math.sin(t * 7 + x) * 4 : Math.sin(t * 1.6 + x) * 2;
    ecX.save(); ecX.translate(0, -52 + nod);
    poly([[-30, 30], [30, 30], [20, -34], [-20, -34]], coat);
    ell(0, -58, 27, 44, coat); // long face
    ell(0, -26, 20, 24, 'rgba(255,255,255,.35)'); // blaze / muzzle
    ell(-9, -16, 5, 7, '#44403c'); ell(9, -16, 5, 7, '#44403c'); // nostrils
    ecX.strokeStyle = 'rgba(0,0,0,.4)'; ecX.lineWidth = 3.5; ecX.beginPath(); ecX.arc(0, -8, 10, Math.PI * 0.2, Math.PI * 0.8); ecX.stroke();
    // eyes
    if (hurt) { seg(-20, -72, -11, -64, 4, '#1c1917'); seg(-20, -64, -11, -72, 4, '#1c1917'); seg(11, -72, 20, -64, 4, '#1c1917'); seg(11, -64, 20, -72, 4, '#1c1917'); }
    else { circ(-16, -68, 5.5, '#1c1917'); circ(16, -68, 5.5, '#1c1917'); circ(-14.5, -70, 2, '#fff'); circ(17.5, -70, 2, '#fff');
      seg(-22, -78, -10, -80, 4, mane); seg(10, -80, 22, -78, 4, mane); }
    // ears + mane forelock
    poly([[-24, -92], [-30, -122], [-8, -100]], coat); poly([[24, -92], [30, -122], [8, -100]], coat);
    poly([[-20, -94], [-24, -114], [-11, -99]], '#f9a8d4'); poly([[20, -94], [24, -114], [11, -99]], '#f9a8d4');
    for (var i = 0; i < 5; i++) ell(-18 + i * 9, -96 - Math.sin(i / 4 * Math.PI) * 10, 9, 17, mane, (i - 2) * 0.2);
    ell(-30, -52, 10, 34, mane, 0.15); ell(30, -52, 10, 34, mane, -0.15); // side mane
    // bridle
    seg(-24, -44, 24, -44, 6, '#7c2d12'); circ(-24, -44, 6, '#fbbf24'); circ(24, -44, 6, '#fbbf24');
    ecX.restore();
    ecX.restore();
  }

  function drawCart(x, y, s, cart, idx, t) {
    var dead = cart.status === 'destroyed', arrived = cart.status === 'arrived';
    var rolling = state.phase === 'rolling' && !dead && !arrived;
    var coats = [['#b45309', '#451a03'], ['#78716c', '#292524'], ['#92400e', '#1c1917']];
    var bounce = rolling ? Math.abs(Math.sin(t * 7 + idx * 2)) * 3 : 0;
    ecX.save(); ecX.translate(x, y - bounce * s); ecX.scale(s, s);
    if (dead) ecX.rotate(-0.06);
    // canopy posts + striped awning behind treasure
    seg(-92, -52, -92, -128, 8, '#78350f'); seg(92, -52, 92, -128, 8, '#78350f');
    for (var a2 = 0; a2 < 6; a2++) {
      ecX.fillStyle = dead ? '#57534e' : (a2 % 2 ? '#fef3c7' : (idx === 1 ? '#0f766e' : '#b91c1c'));
      ecX.beginPath(); ecX.arc(-92 + a2 * 30.7 + 15.3, -128, 15.3, Math.PI, 0); ecX.closePath(); ecX.fill();
      rr(-92 + a2 * 30.7, -128, 30.7, 12, 2); ecX.fill();
    }
    // driver peeking over treasure (behind cart front board)
    if (!dead) {
      var dh = ecHash('driver' + idx), dskin = SKINS[dh % SKINS.length];
      circ(52, -116, 21, dskin);
      ell(52, -132, 30, 9, '#d97706'); rr(34, -150, 36, 20, 8); ecX.fillStyle = '#b45309'; ecX.fill(); // hat
      circ(45, -117, 3.6, '#1c1917'); circ(59, -117, 3.6, '#1c1917');
      ecX.strokeStyle = '#7c2d12'; ecX.lineWidth = 3.5; ecX.beginPath(); ecX.arc(52, -108, 8, Math.PI * 0.15, Math.PI * 0.85); ecX.stroke();
      ell(38, -109, 5, 4, 'rgba(244,114,182,.55)'); ell(66, -109, 5, 4, 'rgba(244,114,182,.55)');
      poly([[30, -98], [74, -98], [80, -40], [24, -40]], idx === 1 ? '#0f766e' : '#9a3412');
      seg(34, -90, 8, -62, 12, idx === 1 ? '#0f766e' : '#9a3412'); seg(70, -90, 92, -64, 12, idx === 1 ? '#0f766e' : '#9a3412');
      circ(7, -61, 8, dskin); circ(93, -63, 8, dskin);
      seg(7, -61, -30, -160, 3.5, 'rgba(69,26,3,.8)'); seg(93, -63, 30, -160, 3.5, 'rgba(69,26,3,.8)'); // reins
    }
    // treasure pile: sacks, chest, gems
    ell(-52, -74, 34, 32, dead ? '#57534e' : '#d97706');
    ell(-52, -102, 13, 12, dead ? '#44403c' : '#b45309'); seg(-64, -94, -40, -94, 6, '#7c2d12');
    txt('💰', -52, -68, 34, '#fff');
    rr(-16, -104, 62, 50, 8); ecX.fillStyle = dead ? '#44403c' : '#78350f'; ecX.fill();
    ecX.fillStyle = dead ? '#292524' : '#92400e'; ecX.beginPath(); ecX.arc(15, -104, 31, Math.PI, 0); ecX.closePath(); ecX.fill();
    seg(-16, -104, 46, -104, 6, '#fbbf24'); rr(7, -98, 16, 20, 4); ecX.fillStyle = '#fbbf24'; ecX.fill();
    circ(15, -90, 4, '#451a03');
    if (!dead) { // coin sparkle
      var tw = 0.5 + 0.5 * Math.sin(t * 5 + idx * 2.4);
      txt('✦', -8, -108, 20 + tw * 10, 'rgba(253,224,71,' + (0.4 + tw * 0.6) + ')');
      txt('✦', 40, -100, 16 + (1 - tw) * 9, 'rgba(253,224,71,' + (0.4 + (1 - tw) * 0.6) + ')');
      circ(-30, -96, 6, '#38bdf8'); circ(58, -84, 6, '#f472b6'); circ(66, -64, 5, '#a3e635');
    }
    // cart bed: planks + rails
    rr(-96, -52, 192, 74, 10); ecX.fillStyle = dead ? '#44403c' : '#92400e'; ecX.fill();
    for (var p = 0; p < 4; p++) seg(-96, -34 + p * 18, 96, -34 + p * 18, 4, 'rgba(0,0,0,.28)');
    for (var q = -3; q <= 3; q++) seg(q * 27, -52, q * 27, 22, 5, 'rgba(0,0,0,.22)');
    rr(-100, -60, 200, 14, 7); ecX.fillStyle = dead ? '#292524' : '#b45309'; ecX.fill();
    circ(-78, -53, 5, '#fbbf24'); circ(0, -53, 5, '#fbbf24'); circ(78, -53, 5, '#fbbf24');
    // wheels (spoked, rotating with distance)
    [-72, 72].forEach(function (wx) {
      ecX.save(); ecX.translate(wx, 44);
      circ(0, 0, 40, dead ? '#292524' : '#78350f'); circ(0, 0, 31, dead ? '#44403c' : '#d6a860');
      ecX.rotate(dead ? 0.7 : state.distancePct * 0.22 + idx);
      for (var sp = 0; sp < 6; sp++) { var an = sp * Math.PI / 3; seg(0, 0, Math.cos(an) * 29, Math.sin(an) * 29, 6, '#92400e'); }
      circ(0, 0, 10, '#451a03'); circ(0, 0, 5, '#fbbf24');
      ecX.restore();
    });
    if (dead) { // flames
      for (var f = 0; f < 4; f++) {
        var fx = -60 + f * 38, fh = 34 + Math.sin(t * 11 + f * 2) * 12;
        poly([[fx - 15, -60], [fx, -60 - fh], [fx + 15, -60]], f % 2 ? '#f97316' : '#ef4444');
        poly([[fx - 8, -60], [fx, -60 - fh * 0.6], [fx + 8, -60]], '#fbbf24');
      }
    }
    ecX.restore();
    // horse ahead (up-road), drawn after so it overlaps shafts
    drawHorse(x, y - 128 * s - bounce * s, s * 0.85, dead ? '#57534e' : coats[idx % 3][0], coats[idx % 3][1], t, rolling, dead);
    // HP bar + label
    var pct = Math.max(0, cart.hp / cart.maxHp);
    var bw = 190 * s;
    rr(x - bw / 2, y + 82 * s, bw, 20 * s, 10 * s); ecX.fillStyle = 'rgba(0,0,0,.55)'; ecX.fill();
    if (pct > 0) { rr(x - bw / 2 + 3, y + 82 * s + 3, (bw - 6) * pct, 14 * s, 7 * s);
      ecX.fillStyle = pct > 0.4 ? '#22c55e' : '#ef4444'; ecX.fill(); }
    plate((dead ? '🔥 ' : arrived ? '🏰 ' : '🛒 ') + 'Cart #' + cart.id + ' · ' + cart.hp + ' HP',
      x, y + 124 * s, 25, dead ? 'rgba(69,10,10,.85)' : 'rgba(0,0,0,.62)');
  }

  function drawTree(x, y, s, pine, t) {
    ecX.save(); ecX.translate(x, y); ecX.scale(s, s);
    ell(0, 4, 42, 10, 'rgba(0,0,0,.25)');
    rr(-8, -52, 16, 56, 6); ecX.fillStyle = '#78350f'; ecX.fill();
    var sway = Math.sin(t * 1.3 + x * 0.05) * 3;
    if (pine) {
      poly([[sway, -196], [-52, -104], [52, -104]], '#166534');
      poly([[sway, -158], [-62, -58], [62, -58]], '#15803d');
      poly([[sway, -112], [-70, -16], [70, -16]], '#16a34a');
      circ(-24, -70, 5, '#dc2626'); circ(28, -96, 5, '#fbbf24'); circ(6, -44, 5, '#dc2626');
    } else {
      circ(sway - 34, -96, 42, '#15803d'); circ(sway + 34, -96, 42, '#16a34a');
      circ(sway, -136, 48, '#22c55e'); circ(sway - 14, -112, 30, '#4ade80');
      circ(sway - 30, -120, 6, '#ef4444'); circ(sway + 26, -104, 6, '#ef4444'); circ(sway + 2, -148, 6, '#f87171');
    }
    ecX.restore();
  }

  function drawGate(t) {
    // town wall + towers + arched gate, top center
    var gy = 332;
    // wall
    rr(196, gy - 118, 640, 122, 8); ecX.fillStyle = '#d6c7a8'; ecX.fill();
    for (var i = 0; i < 10; i++) { rr(206 + i * 64, gy - 146, 40, 34, 5); ecX.fillStyle = '#c9b48c'; ecX.fill(); }
    for (var r2 = 0; r2 < 3; r2++) for (var c2 = 0; c2 < 9; c2++) {
      rr(222 + c2 * 68 + (r2 % 2) * 30, gy - 96 + r2 * 34, 44, 20, 4);
      ecX.fillStyle = 'rgba(120,90,50,.20)'; ecX.fill();
    }
    // towers
    [238, 794].forEach(function (tx) {
      rr(tx - 56, gy - 212, 112, 216, 10); ecX.fillStyle = '#e2d3ae'; ecX.fill();
      rr(tx - 56, gy - 212, 26, 216, 10); ecX.fillStyle = 'rgba(120,90,50,.25)'; ecX.fill();
      for (var b = 0; b < 3; b++) { rr(tx - 50 + b * 38, gy - 238, 26, 30, 4); ecX.fillStyle = '#c9b48c'; ecX.fill(); }
      poly([[tx - 72, gy - 232], [tx, gy - 330], [tx + 72, gy - 232]], '#b91c1c');
      poly([[tx - 72, gy - 232], [tx, gy - 330], [tx + 6, gy - 232]], '#991b1b');
      seg(tx, gy - 330, tx, gy - 366, 5, '#451a03');
      var wv = Math.sin(t * 5 + tx) * 7;
      poly([[tx, gy - 366], [tx + 52, gy - 354 + wv], [tx, gy - 340]], tx < 500 ? '#1d4ed8' : '#dc2626');
      // window + torch
      rr(tx - 15, gy - 176, 30, 46, 14); ecX.fillStyle = '#451a03'; ecX.fill();
      rr(tx - 10, gy - 171, 20, 36, 10); ecX.fillStyle = '#fbbf24'; ecX.fill();
      seg(tx, gy - 176, tx, gy - 130, 4, '#451a03');
      var fl = 16 + Math.sin(t * 12 + tx) * 5;
      poly([[tx + 38, gy - 92], [tx + 46, gy - 92 - fl], [tx + 54, gy - 92]], '#f97316');
      circ(tx + 46, gy - 88, 6, '#fbbf24'); seg(tx + 46, gy - 88, tx + 46, gy - 58, 7, '#78350f');
    });
    // arch opening with warm light
    ecX.fillStyle = '#292524'; ecX.beginPath();
    ecX.moveTo(416, gy + 4); ecX.lineTo(416, gy - 108); ecX.arc(516, gy - 108, 100, Math.PI, 0);
    ecX.lineTo(616, gy + 4); ecX.closePath(); ecX.fill();
    var glow = ecX.createRadialGradient(516, gy - 60, 10, 516, gy - 60, 150);
    glow.addColorStop(0, 'rgba(251,191,36,.85)'); glow.addColorStop(1, 'rgba(251,191,36,0)');
    ecX.fillStyle = glow; ecX.fillRect(396, gy - 220, 240, 230);
    for (var pb = 0; pb < 7; pb++) seg(436 + pb * 27, gy - 196 + Math.abs(pb - 3) * 16, 436 + pb * 27, gy - 150, 6, 'rgba(0,0,0,.55)');
    ecX.strokeStyle = '#a68a5b'; ecX.lineWidth = 14; ecX.beginPath();
    ecX.moveTo(408, gy + 4); ecX.lineTo(408, gy - 108); ecX.arc(516, gy - 108, 108, Math.PI, 0); ecX.lineTo(624, gy + 4); ecX.stroke();
    // banner + sign
    poly([[398, gy - 252], [634, gy - 252], [614, gy - 196], [516, gy - 216], [418, gy - 196]], '#1d4ed8');
    ecX.strokeStyle = '#fbbf24'; ecX.lineWidth = 5; ecX.stroke();
    txt('🏰 TOWN GATE', 516, gy - 226, 27, '#fde68a');
  }

  function drawMeter(x, side, t) {
    var top = 420, hgt = 470, w = 58;
    var guard = side === 'guard';
    rr(x, top - 58, w, hgt + 118, 22); ecX.fillStyle = 'rgba(0,0,0,.48)'; ecX.fill();
    ecX.strokeStyle = guard ? 'rgba(147,197,253,.8)' : 'rgba(252,165,165,.8)'; ecX.lineWidth = 3; ecX.stroke();
    txt(guard ? '🛡️' : '🏹', x + w / 2, top - 32, 34, '#fff');
    rr(x + 12, top, w - 24, hgt, 16); ecX.fillStyle = 'rgba(255,255,255,.18)'; ecX.fill();
    var frac = Math.min(1, state.sideMeter[side] / SETTINGS.meterThreshold);
    var fh = (hgt - 6) * frac;
    if (fh > 4) {
      var g = ecX.createLinearGradient(0, top + hgt, 0, top);
      g.addColorStop(0, guard ? '#1d4ed8' : '#7f1d1d'); g.addColorStop(1, guard ? '#38bdf8' : '#ef4444');
      rr(x + 15, top + hgt - 3 - fh, w - 30, fh, 13); ecX.fillStyle = g; ecX.fill();
      circ(x + w / 2, top + hgt - 3 - fh, 9 + Math.sin(t * 6) * 2, guard ? '#bae6fd' : '#fecaca');
    }
    txt(TikLive.fmtNum(state.sideScore[side]), x + w / 2, top + hgt + 30, 30, '#fff');
    ecX.save(); ecX.translate(x + w / 2, top + hgt / 2); ecX.rotate(-Math.PI / 2);
    txt(guard ? 'GUARDS' : 'BANDITS', 0, 1, 21, 'rgba(255,255,255,.85)'); ecX.restore();
  }

  var ecLast = performance.now();
  function ecDraw(now) {
    requestAnimationFrame(ecDraw);
    var dt = Math.min(0.05, (now - ecLast) / 1000); ecLast = now;
    var t = now / 1000;
    // ---- poll state for reactions (presentation only) ----
    state.carts.forEach(function (c, i) {
      var prev = ecPrev.hp[i];
      if (prev != null && c.hp < prev) {
        ecShake = 9; ecAimUntil = now + 900;
        var cy = cartY(i);
        for (var a = 0; a < 5; a++) ecArrows.push({ x: 860 + Math.random() * 60, y: cy - 260 + Math.random() * 160, tx: 516 + (Math.random() - 0.5) * 120, ty: cy - 60, p: -a * 0.14 });
        spawnParts(516, cy - 60, 26, ['#f97316', '#ef4444', '#fbbf24', '#78716c'], { sp: 260, size: 9 });
        ecFloat('-' + (prev - c.hp) + ' HP', 516, cy - 240, '#fca5a5', 42);
      } else if (prev != null && c.hp > prev) {
        spawnParts(516, cartY(i) - 80, 22, ['#a3e635', '#fde68a', '#fff'], { sp: 150, vy: -130, size: 8, shape: 's' });
        ecFloat('+' + (c.hp - prev) + ' HP 🔨', 516, cartY(i) - 240, '#bef264', 40);
      }
      ecPrev.hp[i] = c.hp;
    });
    if (state.shield && !ecPrev.shield) { ecShieldPop = now; spawnParts(516, cartY(0) - 120, 30, ['#7dd3fc', '#e0f2fe', '#fff'], { sp: 200, shape: 's', size: 9 }); }
    ecPrev.shield = state.shield;
    var slowed = Date.now() < state.slowedUntil;
    if (slowed && !ecPrev.slowed) { ecFloat('🪵 ROADBLOCK!', 516, 470, '#fdba74', 48); spawnParts(516, 560, 24, ['#a16207', '#78716c', '#d6a860'], { sp: 190, size: 10 }); }
    ecPrev.slowed = slowed;
    if (state.phase === 'results' && state.winner === 'guards' && Math.random() < 0.5)
      spawnParts(120 + Math.random() * 790, 120, 4, ['#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#fff'], { sp: 40, vy: 60, g: 120, shape: 'r', life: 2.2, size: 9 });
    if (Math.random() < 0.25) // ambient pollen / leaves
      ecParts.push({ x: Math.random() * ECW, y: 300 + Math.random() * 500, vx: 22 + Math.random() * 30, vy: 14 + Math.random() * 22, g: 0, life: 0, max: 4, size: 4 + Math.random() * 4, color: Math.random() < 0.5 ? 'rgba(253,224,71,.8)' : 'rgba(163,230,53,.75)', shape: 'l', rot: Math.random() * 7, vr: 2 });

    ecX.save();
    if (ecShake > 0.3) { ecX.translate((Math.random() - 0.5) * ecShake, (Math.random() - 0.5) * ecShake); ecShake *= 0.86; }
    // ---- sky ----
    var sky = ecX.createLinearGradient(0, 0, 0, 430);
    sky.addColorStop(0, '#38bdf8'); sky.addColorStop(0.6, '#bae6fd'); sky.addColorStop(1, '#fef9c3');
    ecX.fillStyle = sky; ecX.fillRect(-14, -14, ECW + 28, 470);
    // sun + rays
    ecX.save(); ecX.translate(902, 92); ecX.rotate(t * 0.05);
    for (var ray = 0; ray < 8; ray++) { ecX.rotate(Math.PI / 4); poly([[0, -52], [13, -92], [-13, -92]], 'rgba(251,191,36,.5)'); }
    ecX.restore();
    circ(902, 92, 46, '#fbbf24'); circ(902, 92, 38, '#fde68a');
    circ(888, 84, 5, '#92400e'); circ(916, 84, 5, '#92400e');
    ecX.strokeStyle = '#92400e'; ecX.lineWidth = 4; ecX.beginPath(); ecX.arc(902, 96, 15, Math.PI * 0.15, Math.PI * 0.85); ecX.stroke();
    ell(876, 98, 8, 6, 'rgba(244,114,182,.6)'); ell(928, 98, 8, 6, 'rgba(244,114,182,.6)');
    // clouds
    [[150, 80, 1], [430, 54, 0.75], [700, 118, 0.9], [60, 190, 0.65]].forEach(function (cl, ci) {
      var cx = ((cl[0] + t * (9 + ci * 3)) % 1180) - 80, cy = cl[1], cs = cl[2];
      ell(cx, cy, 62 * cs, 26 * cs, 'rgba(255,255,255,.95)');
      ell(cx - 38 * cs, cy + 8 * cs, 40 * cs, 20 * cs, 'rgba(255,255,255,.9)');
      ell(cx + 40 * cs, cy + 8 * cs, 44 * cs, 21 * cs, 'rgba(255,255,255,.9)');
      ell(cx, cy - 16 * cs, 38 * cs, 24 * cs, '#fff');
    });
    // birds
    for (var bd = 0; bd < 3; bd++) {
      var bx = ((bd * 340 + t * 34) % 1120) - 40, by = 130 + bd * 42 + Math.sin(t * 2 + bd) * 8, flap = Math.sin(t * 9 + bd * 2) * 7;
      seg(bx - 15, by + flap, bx, by, 4, '#334155'); seg(bx, by, bx + 15, by + flap, 4, '#334155');
    }
    // distant mountains + hills
    poly([[0, 360], [150, 190], [300, 360]], '#7c8db0'); poly([[110, 360], [300, 150], [480, 360]], '#64748b');
    poly([[560, 360], [740, 170], [920, 360]], '#64748b'); poly([[760, 360], [920, 210], [1032, 330], [1032, 360]], '#7c8db0');
    poly([[262, 196], [300, 150], [338, 196], [316, 184], [300, 200], [284, 184]], '#f8fafc');
    poly([[706, 212], [740, 170], [774, 212], [754, 200], [740, 216], [726, 200]], '#f8fafc');
    ell(120, 400, 330, 92, '#4d7c0f'); ell(920, 400, 330, 92, '#4d7c0f');
    ell(90, 430, 280, 80, '#65a30d'); ell(950, 430, 280, 80, '#65a30d');
    drawGate(t);
    // ---- ground ----
    var gr = ecX.createLinearGradient(0, 380, 0, ECH);
    gr.addColorStop(0, '#65a30d'); gr.addColorStop(0.45, '#4d7c0f'); gr.addColorStop(1, '#365314');
    ecX.fillStyle = gr; ecX.fillRect(-14, 392, ECW + 28, ECH - 378);
    for (var stripe = 0; stripe < 6; stripe++) { // mowing bands
      ecX.fillStyle = stripe % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)';
      var sy = 400 + stripe * 104;
      ecX.fillRect(-14, sy, ECW + 28, 104);
    }
    // road (perspective trapezoid, scrolling ruts)
    poly([[392, 392], [640, 392], [772, ECH], [260, ECH]], '#d6a860');
    poly([[392, 392], [640, 392], [772, ECH], [260, ECH]], 'rgba(0,0,0,0)');
    ecX.strokeStyle = 'rgba(120,72,20,.6)'; ecX.lineWidth = 7;
    ecX.beginPath(); ecX.moveTo(392, 392); ecX.lineTo(260, ECH); ecX.moveTo(640, 392); ecX.lineTo(772, ECH); ecX.stroke();
    var scroll = (state.distancePct * 26) % 92;
    for (var rut = 0; rut < 8; rut++) {
      var ry = 410 + rut * 82 + scroll * (0.4 + rut * 0.12);
      if (ry > ECH) ry -= 656;
      var rw = 60 + (ry - 392) * 0.24;
      ell(516 - rw, ry, 17 + (ry - 392) * 0.03, 7, 'rgba(120,72,20,.4)');
      ell(516 + rw, ry, 17 + (ry - 392) * 0.03, 7, 'rgba(120,72,20,.4)');
      ell(516 + ((rut * 137) % 120) - 60, ry + 34, 9, 5, 'rgba(120,72,20,.3)');
    }
    // fence posts + grass tufts + flowers (deterministic, scrolling)
    for (var fp = 0; fp < 7; fp++) {
      var fy = 440 + fp * 88 + scroll * 0.8; if (fy > ECH + 30) fy -= 640;
      var fxo = 150 + (fy - 392) * 0.22;
      [516 - fxo, 516 + fxo].forEach(function (fx2) {
        rr(fx2 - 6, fy - 42, 12, 46, 4); ecX.fillStyle = '#92400e'; ecX.fill();
        circ(fx2, fy - 46, 8, '#b45309');
      });
    }
    for (var gt = 0; gt < 46; gt++) {
      var gh = ecHash('tuft' + gt);
      var gx = (gh % 980) + 26, gy2 = 430 + ((gh >>> 4) % 540) + scroll * 0.5;
      if (gy2 > ECH) gy2 -= 560;
      if (Math.abs(gx - 516) < 150 + (gy2 - 392) * 0.2) continue; // keep road clear
      seg(gx, gy2, gx - 7, gy2 - 17, 4, '#84cc16'); seg(gx, gy2, gx + 1, gy2 - 21, 4, '#a3e635'); seg(gx, gy2, gx + 8, gy2 - 15, 4, '#65a30d');
      if (gt % 4 === 0) circ(gx + 12, gy2 - 8, 5, ['#f472b6', '#fbbf24', '#fff', '#c084fc'][gt % 4]);
    }
    // background trees + bushes
    drawTree(96, 470, 0.85, true, t); drawTree(936, 462, 0.9, true, t);
    drawTree(180, 420, 0.62, false, t); drawTree(856, 416, 0.6, false, t);
    // roadblock logs
    if (slowed) {
      [0, 1, 2].forEach(function (li) {
        var ly = 520 + li * 34;
        rr(372, ly, 288, 30, 15); ecX.fillStyle = '#78350f'; ecX.fill();
        circ(384, ly + 15, 13, '#d6a860'); circ(384, ly + 15, 7, '#b45309'); circ(384, ly + 15, 3, '#78350f');
        circ(648, ly + 15, 13, '#d6a860'); circ(648, ly + 15, 7, '#b45309');
        seg(420, ly + 4, 600, ly + 4, 4, 'rgba(0,0,0,.3)');
      });
      plate('🪵 ROADBLOCK', 516, 492, 27, 'rgba(69,26,3,.9)', '#fdba74');
    }
    // ---- fighters on flanks ----
    var ecPlates = [];
    var poseFor = function (side) {
      if (state.phase === 'results') return state.winner === (side === 'guard' ? 'guards' : 'bandits') ? 'cheer' : 'idle';
      if (side === 'bandit' && now < ecAimUntil) return 'aim';
      return 'idle';
    };
    ['guard', 'bandit'].forEach(function (side) {
      var names = state.playerOrder.filter(function (n) {
        return state.players[n] && state.players[n].side === side;
      }).slice(0, SETTINGS.fighterCapPerSide);
      names.forEach(function (name, i) {
        var col = i % 2, row = (i / 2) | 0;
        var fx = side === 'guard' ? 168 + col * 118 : 864 - col * 118;
        var fy = 628 + row * 132 + (col ? 26 : 0);
        if (side === 'bandit') { // bush to lurk in
          ell(fx, fy + 8, 62, 30, '#365314'); ell(fx - 30, fy - 8, 34, 24, '#4d7c0f'); ell(fx + 32, fy - 6, 32, 22, '#3f6212');
        }
        drawFighter(fx, fy, 0.74, name, side, t, poseFor(side));
        var p = state.players[name];
        ecPlates.push([(name.length > 8 ? name.slice(0, 8) : name) + (p.ai ? '' : ' · ' + p.points), Math.max(92, Math.min(940, fx)), fy + 24 + (col ? 40 : 0), side]); /* pass18: plate lanes */
      });
      if (!names.length) plate(side === 'guard' ? 'comment GUARD!' : 'comment BANDIT!',
        side === 'guard' ? 210 : 822, 660, 24, 'rgba(0,0,0,.6)', '#fde68a');
    });
    // ---- caravan (back cart first) ----
    for (var ci = 0; ci < state.carts.length; ci++) {
      var c = state.carts[ci], cy2 = cartY(ci), cs = cartScale(ci);
      if (cy2 > ECH + 190) continue;
      if (ci === 0 && state.shield && c.status === 'rolling') {
        var pop = Math.min(1, (now - ecShieldPop) / 320);
        ecX.save(); ecX.globalAlpha = 0.34 + 0.1 * Math.sin(t * 5);
        ecX.fillStyle = '#38bdf8'; ecX.beginPath();
        ecX.arc(516, cy2 - 60 * cs, 205 * cs * (0.7 + 0.3 * pop), Math.PI, 0); ecX.closePath(); ecX.fill();
        ecX.globalAlpha = 0.9; ecX.strokeStyle = '#bae6fd'; ecX.lineWidth = 6; ecX.stroke();
        ecX.restore();
        txt('🛡️', 516, cy2 - 282 * cs, 52, '#fff');
      }
      drawCart(cartX(ci), cy2, cs, c, ci, t);
      if (c.status === 'destroyed' && Math.random() < 0.6)
        ecParts.push({ x: cartX(ci) + (Math.random() - 0.5) * 130 * cs, y: cy2 - 90 * cs, vx: (Math.random() - 0.5) * 30, vy: -90 - Math.random() * 70, g: -40, life: 0, max: 1.6, size: 13 + Math.random() * 15, color: 'rgba(68,64,60,.55)', shape: 'c', rot: 0, vr: 0 });
      if (state.phase === 'rolling' && c.status === 'rolling' && Math.random() < 0.5)
        ecParts.push({ x: cartX(ci) + (Math.random() < 0.5 ? -80 : 80) * cs, y: cy2 + 80 * cs, vx: (Math.random() - 0.5) * 60, vy: -16 - Math.random() * 30, g: -12, life: 0, max: 0.9, size: 9 + Math.random() * 10, color: 'rgba(214,168,96,.5)', shape: 'c', rot: 0, vr: 0 });
    }
    ecPlates.forEach(function (pl) {
      plate(pl[0], pl[1], pl[2], 20, pl[3] === 'guard' ? 'rgba(30,58,138,.92)' : 'rgba(69,10,10,.92)');
    });
    // arrows in flight
    ecArrows = ecArrows.filter(function (a) { return a.p < 1; });
    ecArrows.forEach(function (a) {
      a.p += dt * 2.6; if (a.p < 0) return;
      var ax = a.x + (a.tx - a.x) * a.p, ay = a.y + (a.ty - a.y) * a.p - Math.sin(a.p * Math.PI) * 90;
      var ang = Math.atan2(a.ty - a.y - Math.cos(a.p * Math.PI) * 90, a.tx - a.x);
      ecX.save(); ecX.translate(ax, ay); ecX.rotate(ang);
      seg(-30, 0, 16, 0, 5, '#d6d3d1'); poly([[16, 0], [2, -7], [2, 7]], '#e2e8f0');
      poly([[-30, 0], [-42, -9], [-38, 0], [-42, 9]], '#dc2626');
      ecX.restore();
    });
    // foreground trees framing
    drawTree(52, 1006, 1.25, true, t); drawTree(982, 1010, 1.3, false, t);
    // meters over edges
    drawMeter(12, 'guard', t); drawMeter(ECW - 70, 'bandit', t);
    // waiting / rolling ribbon
    if (state.phase === 'waiting') plate('🐴 Caravan loaded — comment GUARD or BANDIT to start!', 516, 428, 28, 'rgba(0,0,0,.66)', '#fde68a');
    ecX.restore();
    // ---- particles + floats ----
    ecParts = ecParts.filter(function (p) { return p.life < p.max; });
    ecParts.forEach(function (p) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.rot += p.vr * dt;
      var al = 1 - p.life / p.max;
      ecX.save(); ecX.globalAlpha = Math.max(0, al); ecX.translate(p.x, p.y); ecX.rotate(p.rot);
      if (p.shape === 'r') { ecX.fillStyle = p.color; ecX.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
      else if (p.shape === 's') txt('✦', 0, 0, p.size * 2.4, p.color);
      else if (p.shape === 'l') ell(0, 0, p.size, p.size * 0.55, p.color);
      else circ(0, 0, p.size / 2, p.color);
      ecX.restore();
    });
    ecFloats = ecFloats.filter(function (f) { var k = f.life < f.max; if (!k) __tlF9.release(f.tlId); return k; });
    ecFloats.forEach(function (f) {
      f.life += dt; f.y -= 56 * dt;
      __tlF9.update(f.tlId, ecC, ecC.width, ecC.height, f.x, f.y, Math.max(140, f.text.length * 26), 60);
      ecX.save(); ecX.globalAlpha = Math.max(0, 1 - f.life / f.max) * __tlF9.fade();
      ecX.shadowColor = 'rgba(0,0,0,.6)'; ecX.shadowBlur = 8;
      txt(f.text, f.x, f.y, f.size, f.color || '#fff');
      ecX.restore();
    });
  }
  function cartY(i) { return 555 - state.distancePct * 2.9 + i * 222; }
  function cartX(i) { return 516 + [0, -102, 102][i % 3]; }
  function cartScale(i) { var y = cartY(i); return 0.58 + Math.max(0, Math.min(1, (y - 265) / 700)) * 0.34; }
  requestAnimationFrame(ecDraw);

  // ------------------------------------------------------------ boot
  (function plantTrees() {
    var spots = [[4, 6], [88, 10], [8, 34], [90, 40], [3, 62], [89, 68], [10, 86], [86, 90]];
    var kinds = ['🌲', '🌳', '🌲', '🌳', '🌲', '🌳', '🌲', '🌳'];
    els.trees.innerHTML = spots.map(function (s, i) {
      return '<span class="ec-tree" style="left:' + s[0] + '%;top:' + s[1] + '%">' + kinds[i] + '</span>';
    }).join('');
  })();
  SETTINGS.aiGuards.forEach(function (name) {
    ensurePlayer({ viewer: { name: name, photoUrl: '' } }, 'guard', { ai: true });
  });
  SETTINGS.aiBandits.forEach(function (name) {
    ensurePlayer({ viewer: { name: name, photoUrl: '' } }, 'bandit', { ai: true });
  });
  renderAll();
  feed.push({ viewer: null, text: '🛡️ Comment GUARD (1) to protect the carts, BANDIT (2) to ambush them!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'GUARD' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'BANDIT' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: '1' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: '2' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 50 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 10 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 199 }, delayMs: 700 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 999 }, delayMs: 700 },
    { event: { type: 'share', viewer: { name: 'Zoe', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Ethan', photoUrl: '' }, text: 'GUARD for the win!' }, delayMs: 700 },
    { event: { type: 'comment', viewer: { name: 'Luna', photoUrl: '' }, text: 'protect the treasure!' }, delayMs: 700 },
    { event: { type: 'like', viewer: { name: 'Noah', photoUrl: '' }, count: 50 }, delayMs: 700 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        phase: state.phase, runNumber: state.runNumber,
        distancePct: Math.round(state.distancePct * 10) / 10,
        carts: state.carts.map(function (c) { return { id: c.id, hp: c.hp, status: c.status }; }),
        cartsAlive: aliveCarts().length, cartsSaved: state.cartsSaved, cartsLost: state.cartsLost,
        shield: state.shield, winner: state.winner,
        guards: sideCount('guard'), bandits: sideCount('bandit'),
        sideScore: { guard: state.sideScore.guard, bandit: state.sideScore.bandit },
        sideMeter: { guard: state.sideMeter.guard, bandit: state.sideMeter.bandit },
        thresholdsFired: { guard: state.thresholdsFired.guard, bandit: state.thresholdsFired.bandit },
        topGuard: topOf('guard'), topBandit: topOf('bandit'),
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, travellers: state.travellers,
        momentum: D.momentum, gallops: D.gallops, stampedes: D.stampedes,
        stampedeActive: Date.now() < D.stampedeUntil,
        slowed: Date.now() < state.slowedUntil,
        shortcutVotes: D.shortcutVotes, highroadVotes: D.highroadVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        speedFactor: D.mode === 'shortcut' ? 1.6 : D.mode === 'highroad' ? 0.75 : 1,
        rockslides: D.rockslides, rockslideActive: Date.now() < D.hazardUntil,
        rockslideInMs: Math.max(0, D.nextRockslideAt - Date.now()),
        clear: D.clear ? D.clear.count : 0, clearWins: D.clearWins,
        rockslideHits: D.rockslideHits,
        rally: D.rally ? D.rally.count : null, rallySaves: D.rallySaves, rallyUsed: D.rallyUsed,
        giftsThisRun: D.giftsThisRun,
        horseshoesPending: D.horseshoesPending, horseshoesClaimed: D.horseshoesClaimed,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t = dTopOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topRockslideCaller: (function () { var t = dTopOf(D.rockslideCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      state = freshState();
      cooldowns.reset();
      resetDepthAll();
      els.results.classList.add('hidden');
      els.banner.classList.add('hidden');
      store.clear();
      SETTINGS.aiGuards.forEach(function (name) {
        ensurePlayer({ viewer: { name: name, photoUrl: '' } }, 'guard', { ai: true });
      });
      SETTINGS.aiBandits.forEach(function (name) {
        ensurePlayer({ viewer: { name: name, photoUrl: '' } }, 'bandit', { ai: true });
      });
      renderAll();
    }
  });
})();

/* ===== PASS-2 JUICE LAYER (presentation only — scoring/mechanics untouched) ===== */
(function(){
'use strict';
var CFG={"scene": "ec-scene", "canvas": "ec-canvas", "feed": "ec-feed", "lb": "ec-leaderboard", "cta": "ec-cta", "a": "#fbbf24", "b": "#60a5fa", "glyphs": ["🪙", "✨", "🛡️", "🏹"], "faces": ["😮", "🤩", "👑"], "prompt": "💬 GUARD / 1  vs  BANDIT / 2 — pick a side!", "attract": ["1️⃣ Comment GUARD or BANDIT to enlist", "2️⃣ 🎁 Guard gifts repair carts · Bandit gifts ambush", "3️⃣ Get one cart to the gate — or loot them all!"], "fl": {"comment": "⚔️ enlists!", "giftS": "🎁 +patch / arrows!", "giftM": "🎁 shield / roadblock!", "giftL": "🎁 PATROL / AMBUSH!", "like": "❤️ side meter!", "share": "🔁 +20 side!", "follow": "➕ pick ×2!"}, "base": 392, "wave": "triangle", "gentle": 0,hero:function(s){return [s.sideScore.guard+' — '+s.sideScore.bandit,'🛡️ GUARDS vs BANDITS 🏹'];},tension:function(s){var low=s.carts.filter(function(c){return c.status==='alive'&&c.hp<=25;})[0]; if(low) return '⚠️ Cart #'+low.id+' critical — '+low.hp+' HP!'; if(s.distancePct>=85&&!s.winner) return '🏰 Gate in sight — final stretch!'; if(Math.abs(s.sideScore.guard-s.sideScore.bandit)<=10&&(s.sideScore.guard+s.sideScore.bandit)>20) return '🔥 Dead heat on the road!'; return '';},recapKey:function(s){return s.winner?('w'+s.runNumber+s.winner):'';},recap:function(s){return '🏰 '+(s.winner==='guard'?'CARAVAN ARRIVED!':'ALL CARTS LOOTED!')+' · saved '+s.cartsSaved+' · lost '+s.cartsLost;}};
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
 if(floats.length>=3){var old=floats.shift(); /* PASS-15 cap 3 */if(old)__tlF9.release(old.tlId);}
 var used={},lane=0; floats.forEach(function(f){used[f.lane]=1;}); while(used[lane])lane++;
 var fy0=H*0.44-lane*80, /* PASS-15 lane spacing */cl=__tlF9.claim(cv,W,H,W/2,fy0,Math.max(180,txt.length*(big?27:19)),big?44:34,'juice',txt);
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
