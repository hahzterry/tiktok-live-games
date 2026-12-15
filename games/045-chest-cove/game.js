/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Chest Cove — find-the-token game. Chests fall onto a beach; the hero opens
   them one by one. One chest secretly holds the Golden Token; whoever added
   that chest is the Token Finder and the round ends. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '045-chest-cove',
    smallGiftChests: 1,       // small gift = 1 chest
    mediumGiftChests: 3,      // medium gift = 3 chests
    largeGiftChests: 5,       // large gift = 5 chests + a golden chest
    largeGiftGoldenChest: true,
    goldenChestCoinBonus: 50, // coins paid when a golden chest is opened
    likesPerChest: 25,        // likes per added chest
    likeChestMinGapMs: 5000,  // like-chests are capped at 1 per 5s
    removalCoinThreshold: 2000, // gifts of >= this many coins REMOVE the oldest
                              // chest instead of adding (0 = removal disabled).
                              // The token chest can NEVER be removed, only opened.
    shareChests: 1,           // share = +1 chest
    followChests: 1,          // follow = +1 chest with the follower's name
    openOrder: 'vote',        // 'vote' = most-voted chest opens first (OPEN + name),
                              // 'spawn' = oldest chest first
    openIntervalMs: 1200,     // hero opens one chest this often (real stream: 4000)
    rapidOpenIntervalMs: 400, // at the round cap the hero opens this fast
    roundCapChests: 8,        // round cap; at the cap the hero opens rapidly
                              // until the token is found (real stream: 30)
    ambientIntervalMs: 3000,  // ambient chest spawn interval (real stream: 20000)
    celebrationMs: 8000,      // celebration before the next round (real: 15000)
    visibleChestCap: 24,      // visible chests on the beach; excess queue
    tokenSpawnNumber: 3,      // the 3rd viewer-added chest of the round hides
                              // the token (0 = random 1-5 each round)
    leaderboardRows: 5
  };

  // ------------------------------------------------------------ state
  var state = {
    phase: 'playing',         // 'playing' | 'celebration'
    round: 1,
    chests: [],               // {id, owner, gold, token, votes, x, y, el}
    pendingSpawns: [],        // queued chest specs past the visible cap
    viewerSpawnCount: 0,      // viewer-added chests this round (token counting)
    totalSpawnedThisRound: 0,
    tokenSpawned: false,
    tokenFound: false,
    needTokenNextSpawn: false,
    tokenNumber: SETTINGS.tokenSpawnNumber,
    openedThisRound: 0,
    roundsCompleted: 0,
    tokenFinder: null,
    lastTokenFinder: null,
    finders: {},              // name -> rounds won
    coinsEarned: 0,
    totalLikes: 0,
    totalGifts: 0,
    totalComments: 0,
    totalShares: 0,
    totalFollows: 0,
    likeAcc: 0,
    lastLikeChestAt: 0,
    lastLiker: null,
    nextOpenAt: Date.now() + SETTINGS.openIntervalMs,
    lastAmbientAt: 0,
    celebrationEndsAt: 0,
    votedThisRound: {},       // viewer name -> true (one OPEN vote per round)
    capNoted: false,
    opening: false            // an open animation is in flight
  };
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var queueFx = TikLive.createQueue({ minGapMs: 200 });
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);

  /* ---- DEPTH PASS (bespoke cove): TIDE meter charged by chat — DIG at
     60-99 (+40 coins, hero opens next chest now, hint names whose chest
     glitters), 100 unspent is FLOOD TIDE (sweeps oldest NON-TOKEN chest,
     wipes OPEN votes); HUNT vs LOOT mode vote first-to-3 for 45s (hunt:
     OPEN votes count double + hero opens twice as fast; loot: golden
     chest pays 100, empty pays 10, like-chest every 15 likes); periodic
     CRAB RAID (also chat-summoned CRABS) vs SHOO x3 or crabs steal a
     non-token chest; MAP x3 comeback after a flood/crab loss or 4 empties
     in a row (+30 coins, glitter hint, fast open; once per round); a
     PEARL to claim (+60 coins + golden chest, banked past celebration)
     every 5 gifts; Cove Crew XP ranks persisted in localStorage. The
     token chest is NEVER removed by any depth system. ---- */
  var CREW_KEY = TikLive.roomKey('045-chest-cove-cove-crew');
  var D = { tide: 0, digs: 0, floods: 0, floodUntil: 0, lastHint: null,
    huntVotes: 0, lootVotes: 0, mode: null, modeUntil: 0, voters: {},
    crabRaids: 0, lastCrabAt: 0, hazardUntil: 0, shoo: null, shooWins: 0, crabWins: 0,
    nextCrabAt: Date.now() + 50000, crabCallers: {},
    emptyStreak: 0, map: null, mapSaves: 0, mapUsed: false,
    pearlsPending: 0, pearlsClaimed: 0, bankedGolden: 0, bankedBy: null,
    crew: {}, rankUps: 0, chargeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Beachcomber', 'Digger', 'Lookout', 'Captain', 'Token Legend'];
  var RANK_SHORT = ['Beach', 'Digger', 'Look', 'Capt.', 'Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' is now a ' + RANK_NAMES[b.rank] + ' of the Cove Crew!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null,
        rankShort: withRank ? RANK_SHORT[map[n].rank] : null }; }
    return best;
  }
  function glitterHint() {
    for (var i = 0; i < state.chests.length; i++)
      if (state.chests[i].token) { D.lastHint = state.chests[i].owner.name; return D.lastHint; }
    D.lastHint = null; return null;
  }
  function sweepNonTokenChest(why) { // depth removals: token chest NEVER swept
    if (state.phase !== 'playing') return false;
    for (var i = 0; i < state.chests.length; i++) {
      if (!state.chests[i].token) {
        var removed = state.chests.splice(i, 1)[0];
        if (removed.el.parentNode) removed.el.parentNode.removeChild(removed.el);
        fx.waveUntil = Date.now() + 1100; fx.waveX = 78 + removed.x * 9.3;
        sparkle(removed.x, removed.y, 4, '💨');
        feed.push({ viewer: null, text: why + ' ' + removed.owner.name + '\'s chest is gone! (Token chest is untouchable.)' });
        drainPending(); renderHud();
        return true;
      }
    }
    return false;
  }
  function openMapComeback(why) {
    if (D.map || D.mapUsed) return; // may open during celebration; carries into next round
    D.map = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '🗺️ ' + why + ' — chat: MAP x3 to read the treasure map (+30 coins, glitter hint, fast open)!' });
  }
  function addCharge(n) {
    if (D.tide + n >= 100) {
      D.tide = 0; D.floods++; D.floodUntil = Date.now() + 8000;
      var swept = sweepNonTokenChest('🌊 FLOOD TIDE! The tide hit 100 unspent and sweeps the beach —');
      state.chests.forEach(function (c) { c.votes = 0; });
      state.votedThisRound = {};
      if (!swept) feed.push({ viewer: null, text: '🌊 FLOOD TIDE! The tide hit 100 unspent — OPEN votes washed away!' });
      TikLive.audio.thud();
      openMapComeback('The flood knocked the hunt back');
    } else D.tide += n;
  }
  function startCrabRaid(caller) {
    var now = Date.now();
    D.lastCrabAt = now; D.hazardUntil = now + 15000; D.crabRaids++;
    D.nextCrabAt = now + 60000;
    D.shoo = { by: {}, count: 0 };
    if (caller) D.crabCallers[caller] = (D.crabCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🦀 CRAB RAID' + (caller ? ' (summoned by ' + caller + ')' : '') +
      ' — crabs are dragging chests to sea! Chat: SHOO x3 or they steal one!' });
    TikLive.audio.thud();
  }
  function resetDepthAll() {
    D.tide = 0; D.digs = 0; D.floods = 0; D.floodUntil = 0; D.lastHint = null;
    D.huntVotes = 0; D.lootVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.crabRaids = 0; D.lastCrabAt = 0; D.hazardUntil = 0; D.shoo = null;
    D.shooWins = 0; D.crabWins = 0; D.nextCrabAt = Date.now() + 50000; D.crabCallers = {};
    D.emptyStreak = 0; D.map = null; D.mapSaves = 0; D.mapUsed = false;
    D.pearlsPending = 0; D.pearlsClaimed = 0; D.bankedGolden = 0; D.bankedBy = null;
    D.crew = {}; D.rankUps = 0; D.chargeAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { tide: document.getElementById('d-tide'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.floodUntil) set(dEls.tide, '🌊 FLOOD!', 'd-bad');
    else set(dEls.tide, D.tide >= 60 ? '🌊 DIG ' + D.tide + '!' : '🌊 tide ' + D.tide + '/60',
      D.tide >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🔍HUNT ' + D.huntVotes + '·💰LOOT ' + D.lootVotes +
      (D.mode === 'hunt' ? ' 🔍' : D.mode === 'loot' ? ' 💰' : ''), D.mode ? 'd-ready' : '');
    if (D.map) set(dEls.context, '🗺️ MAP ' + D.map.count + '/3!', 'd-ready');
    else if (Date.now() < D.hazardUntil) set(dEls.context,
      '🦀 SHOO ' + (D.shoo ? D.shoo.count : 0) + '/3', 'd-bad');
    else if (D.pearlsPending > 0) set(dEls.context, '🦪 PEARL ×' + D.pearlsPending + '!', 'd-ready');
    else set(dEls.context, '🦪 pearl ' + (state.totalGifts % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 Cove Crew XP', '');
  }
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    state.likeAcc += batch;
    var perChest = D.mode === 'loot' ? 15 : SETTINGS.likesPerChest; // depth: LOOT like-chest cheaper
    while (state.likeAcc >= perChest) {
      var now = Date.now();
      if (now - state.lastLikeChestAt < SETTINGS.likeChestMinGapMs) break;
      state.likeAcc -= perChest;
      state.lastLikeChestAt = now;
      spawnChest({ viewer: state.lastLiker || TikLive.viewerFrom('Likes'), source: 'likes' });
      feed.push({ viewer: null, text: '❤️ ' + perChest + ' likes — a chest washes ashore!' });
    }
  });

  var beachEl = document.getElementById('cc-beach');
  var heroEl = document.getElementById('cc-hero');
  var fxEl = document.getElementById('cc-fx');
  var celebrateEl = document.getElementById('cc-celebrate');
  document.getElementById('cc-feed').appendChild(feed.root);
  document.getElementById('cc-top').appendChild(board.root);

  var chestSeq = 0;
  var npcIdx = 0;
  var npcNames = ['Cove', 'Sandy', 'Shell', 'Coral'];

  // ------------------------------------------------------------ helpers
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function resolveTokenNumber() {
    if (SETTINGS.tokenSpawnNumber > 0) return SETTINGS.tokenSpawnNumber;
    return 1 + Math.floor(Math.random() * 5);
  }
  function renderHud() {
    document.getElementById('cc-count').textContent = String(state.chests.length + state.pendingSpawns.length);
    document.getElementById('cc-opened').textContent = String(state.openedThisRound);
    document.getElementById('cc-rounds').textContent = String(state.roundsCompleted);
    document.getElementById('cc-finder').textContent = state.lastTokenFinder || '—';
    document.getElementById('cc-status').textContent =
      state.phase === 'celebration'
        ? '👑 ' + (state.lastTokenFinder || 'Someone') + ' found the Golden Token! Next round starts soon…'
        : '🔍 Token hidden in one of ' + (state.chests.length + state.pendingSpawns.length) + ' chests — round #' + state.round;
    var rows = Object.keys(state.finders)
      .sort(function (a, b) { return state.finders[b] - state.finders[a]; })
      .slice(0, SETTINGS.leaderboardRows)
      .map(function (n) { return { name: n, photoUrl: '', value: state.finders[n], color: TikLive.colorFor(n) }; });
    board.render(rows);
  }
  function save() {
    store.save({
      round: state.round, roundsCompleted: state.roundsCompleted,
      openedThisRound: state.openedThisRound,
      lastTokenFinder: state.lastTokenFinder,
      finders: state.finders, coinsEarned: state.coinsEarned
    });
  }
  function sparkle(xPct, yPct, n, emoji) {
    burst(xPct * 10.8, 470 + yPct * 4.9, Math.min(n + 6, 22), emoji === '🪙' ? 'coin' : emoji === '💨' ? 'puff' : emoji === '👑' ? 'confetti' : 'star', 1.15);
    return; // canvas particles replace DOM emoji sparks (presentation only)
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'cc-spark';
          s.textContent = emoji || '✨';
          s.style.left = (xPct + (Math.random() - 0.5) * 14) + '%';
          s.style.top = (yPct + (Math.random() - 0.5) * 10) + '%';
          s.style.fontSize = (30 + Math.random() * 30) + 'px';
          fxEl.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1800);
        }, i * 80);
      })(i);
    }
  }

  // ------------------------------------------------------------ chests
  function spawnChest(spec) {
    if (state.phase !== 'playing') return false;
    if (state.totalSpawnedThisRound >= SETTINGS.roundCapChests) {
      // Round cap: no new chests; the hero opens rapidly until the token is found.
      if (!state.capNoted) {
        state.capNoted = true;
        feed.push({ viewer: null, text: '⛔ Round cap of ' + SETTINGS.roundCapChests + ' chests — the hero is opening rapidly to find the token!' });
      }
      return false;
    }
    if (state.chests.length >= SETTINGS.visibleChestCap) {
      state.pendingSpawns.push(spec);
      renderHud();
      return true;
    }
    var id = ++chestSeq;
    var isToken = false;
    if (spec.countsForToken !== false && !spec.gold) {
      state.viewerSpawnCount++;
      if (!state.tokenSpawned && state.viewerSpawnCount >= state.tokenNumber) isToken = true;
    }
    if (!isToken && state.needTokenNextSpawn) {
      // All chests were opened without finding the token: it re-hides here.
      isToken = true;
      state.needTokenNextSpawn = false;
    }
    if (isToken) state.tokenSpawned = true;
    var x = 6 + ((id * 53) % 78);
    var y = 8 + ((id * 29) % 58);
    var el = document.createElement('div');
    el.className = 'cc-chest' + (spec.gold ? ' gold' : '');
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.innerHTML = '<span class="cc-chest-av">' + TikLive.avatarHTML(spec.viewer, 34) + '</span>' +
      '<span class="cc-chest-body">🧰</span>' +
      '<span class="cc-chest-name">' + TikLive.escapeHtml(spec.viewer.name) + '</span>';
    beachEl.appendChild(el);
    state.chests.push({ id: id, owner: spec.viewer, gold: !!spec.gold, token: isToken, votes: 0, x: x, y: y, el: el, born: Date.now() });
    state.totalSpawnedThisRound++;
    TikLive.audio.thud();
    renderHud();
    return true;
  }
  function spawnChests(viewer, count, opts) {
    opts = opts || {};
    for (var i = 0; i < count; i++) {
      spawnChest({ viewer: viewer, countsForToken: opts.countsForToken !== false });
    }
  }
  function drainPending() {
    while (state.pendingSpawns.length && state.chests.length < SETTINGS.visibleChestCap) {
      spawnChest(state.pendingSpawns.shift());
    }
  }
  function removeOldestChest() {
    // The token chest can NEVER be removed, only opened (always on).
    for (var i = 0; i < state.chests.length; i++) {
      if (!state.chests[i].token) {
        var removed = state.chests.splice(i, 1)[0];
        if (removed.el.parentNode) removed.el.parentNode.removeChild(removed.el);
        fx.waveUntil = Date.now() + 1100; fx.waveX = 78 + removed.x * 9.3;
        sparkle(removed.x, removed.y, 4, '💨');
        feed.push({ viewer: null, text: '🌊 A wave sweeps away ' + removed.owner.name + '\'s oldest chest!' });
        drainPending();
        renderHud();
        return true;
      }
    }
    feed.push({ viewer: null, text: '🛡️ Only the Golden Token chest remains — it can only be OPENED, never removed!' });
    return false;
  }
  function pickNextChest() {
    if (!state.chests.length) return null;
    if (SETTINGS.openOrder === 'vote') {
      var best = state.chests[0];
      for (var i = 1; i < state.chests.length; i++) {
        if (state.chests[i].votes > best.votes) best = state.chests[i];
      }
      return best;
    }
    return state.chests[0]; // spawn order: oldest first
  }
  function openNextChest() {
    if (state.opening || state.phase !== 'playing') return;
    var chest = pickNextChest();
    if (!chest) return;
    state.opening = true;
    fx.openingId = chest.id;
    state.nextOpenAt = Date.now() + (state.totalSpawnedThisRound >= SETTINGS.roundCapChests ? SETTINGS.rapidOpenIntervalMs : D.mode === 'hunt' ? SETTINGS.openIntervalMs / 2 : SETTINGS.openIntervalMs); // depth: HUNT hero twice as fast
    // Hero walks to the chest.
    heroEl.style.left = Math.min(88, chest.x + 2) + '%';
    heroEl.style.top = Math.min(80, chest.y + 16) + '%';
    heroEl.classList.add('walking');
    setTimeout(function () {
      heroEl.classList.remove('walking');
      chest.el.classList.add('opening');
      TikLive.audio.pop();
      setTimeout(function () { revealChest(chest); }, 600);
    }, 450);
  }
  function revealChest(chest) {
    var idx = state.chests.indexOf(chest);
    if (idx !== -1) state.chests.splice(idx, 1);
    if (chest.el.parentNode) chest.el.parentNode.removeChild(chest.el);
    state.openedThisRound++;
    state.opening = false;
    drainPending();
    var rp = chestPos(chest);
    fx.reveal = { kind: chest.token ? 'token' : chest.gold ? 'gold' : 'empty', x: rp.x, y: rp.y, s: rp.s, owner: chest.owner, at: Date.now(), until: Date.now() + (chest.token ? SETTINGS.celebrationMs : 2600) };
    fx.mood = (chest.token || chest.gold) ? 'excited' : 'sad'; fx.moodUntil = Date.now() + 2300; fx.openingId = 0;
    var goldBonus = D.mode === 'loot' ? 100 : SETTINGS.goldenChestCoinBonus; // depth: LOOT golden pays double
    if (chest.gold) floatText(rp.x, rp.y - 190, '+' + goldBonus + ' coins!', '#ffe58a');
    if (chest.token) {
      D.emptyStreak = 0;
      state.tokenFound = true;
      state.roundsCompleted++;
      state.tokenFinder = chest.owner.name;
      state.lastTokenFinder = chest.owner.name;
      state.finders[chest.owner.name] = (state.finders[chest.owner.name] || 0) + 1;
      state.phase = 'celebration';
      state.celebrationEndsAt = Date.now() + SETTINGS.celebrationMs;
      document.getElementById('cc-celebrate-sub').textContent =
        chest.owner.name + ' added the chest that hid the Golden Token — round #' + state.round + ' is theirs! 👑';
      celebrateEl.classList.remove('hidden');
      sparkle(chest.x, chest.y, 16, '👑');
      sparkle(chest.x, chest.y, 12, '🪙');
      TikLive.audio.fanfare();
      feed.push({ viewer: chest.owner, text: '👑 FOUND THE GOLDEN TOKEN! Round #' + state.round + ' winner!' });
    } else if (chest.gold) {
      D.emptyStreak = 0;
      state.coinsEarned += goldBonus;
      sparkle(chest.x, chest.y, 8, '🪙');
      TikLive.audio.chaChing();
      feed.push({ viewer: chest.owner, text: '🌟 GOLDEN chest! +' + goldBonus + ' coin bonus (it never holds the token)!' });
    } else {
      D.emptyStreak++;
      var emptyCoins = D.mode === 'loot' ? 10 : 0; // depth: LOOT empties still pay
      state.coinsEarned += emptyCoins;
      sparkle(chest.x, chest.y, 4, '💨');
      TikLive.audio.beep(330, 120);
      feed.push({ viewer: chest.owner, text: 'opened an empty chest…' + (emptyCoins ? ' LOOT mode still pays +' + emptyCoins + ' coins!' : ' just a puff of coins. The token is still out there!') });
      if (D.emptyStreak >= 4) openMapComeback(D.emptyStreak + ' empty chests in a row');
    }
    // If every chest is opened and the token was never found, it re-hides in
    // the next spawned chest.
    if (!state.tokenFound && !state.tokenSpawned && state.chests.length === 0 && state.pendingSpawns.length === 0) {
      state.needTokenNextSpawn = true;
    }
    renderHud(); save();
  }
  function startRound() {
    state.chests.forEach(function (c) { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); });
    state.chests = [];
    state.pendingSpawns = [];
    state.viewerSpawnCount = 0;
    state.totalSpawnedThisRound = 0;
    state.tokenSpawned = false;
    state.tokenFound = false;
    state.needTokenNextSpawn = false;
    state.tokenNumber = resolveTokenNumber();
    state.openedThisRound = 0;
    state.votedThisRound = {};
    state.capNoted = false;
    state.opening = false;
    D.mapUsed = false; D.emptyStreak = 0; // depth: MAP re-arms each round; an open MAP carries over
    state.round++;
    state.phase = 'playing';
    state.nextOpenAt = Date.now() + SETTINGS.openIntervalMs;
    celebrateEl.classList.add('hidden'); fx.reveal = null; fx.openingId = 0;
    while (D.bankedGolden > 0) { // depth: PEARL golden chests banked past the celebration
      D.bankedGolden--;
      spawnChest({ viewer: D.bankedBy || TikLive.viewerFrom('Cove Crew'), gold: true, countsForToken: false });
    }
    feed.push({ viewer: null, text: '🏝️ Round #' + state.round + ' — a fresh token hides in one of the new chests!' });
    renderHud(); save();
  }

  // ------------------------------------------------------------ events

  // Depth words are exact-match only ("dig please" stays a normal comment).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    var viewer = viewerObj(ev);
    if (word === 'DIG') {
      if (D.tide < 60) feed.push({ viewer: ev.viewer, text: '🌊 tide at ' + D.tide + '/60 — comments, likes and gifts raise the tide!' });
      else {
        D.tide = 0; D.digs++; awardXP(ev.viewer, 10);
        state.coinsEarned += 40;
        state.nextOpenAt = Math.min(state.nextOpenAt, Date.now()); // hero digs in now
        var hint = glitterHint();
        feed.push({ viewer: null, text: '⛏️ DIG! ' + name + ' called it — +40 coins, hero opens the next chest NOW!' +
          (hint ? ' ✨ ' + hint + '\'s chest glitters…' : ' No glitter on the beach yet…') });
        TikLive.audio.fanfare();
      }
    } else if (word === 'HUNT' || word === 'LOOT') {
      var side = word === 'HUNT' ? 'hunt' : 'loot';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'hunt') D.huntVotes--; else if (prev === 'loot') D.lootVotes--;
        D.voters[name] = side;
        if (side === 'hunt') D.huntVotes++; else D.lootVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'hunt' ? '🔍 HUNT' : '💰 LOOT') +
          ' — HUNT ' + D.huntVotes + ' · LOOT ' + D.lootVotes + ' (first to 3 sets the mode!)' });
        if (D.huntVotes >= 3 || D.lootVotes >= 3) {
          D.mode = D.huntVotes >= 3 ? 'hunt' : 'loot';
          D.modeUntil = Date.now() + 45000;
          D.huntVotes = 0; D.lootVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'hunt'
            ? '🔍 HUNT MODE for 45s — OPEN votes count DOUBLE and the hero opens twice as fast!'
            : '💰 LOOT MODE for 45s — golden chests pay 100, empties pay 10, like-chest every 15 likes!' });
          TikLive.audio.pop();
        }
      }
    } else if (word === 'CRABS') {
      if (state.chests.length < 4)
        feed.push({ viewer: ev.viewer, text: '🦀 the crabs need at least 4 chests on the beach to raid!' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastCrabAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🦀 the crabs are regrouping — raid recharging!' });
      else startCrabRaid(name);
    } else if (word === 'SHOO') {
      if (Date.now() < D.hazardUntil && D.shoo && !D.shoo.by[name]) {
        D.shoo.by[name] = 1; D.shoo.count++;
        awardXP(ev.viewer, 5);
        if (D.shoo.count >= 3) {
          D.hazardUntil = 0; D.shoo = null; D.shooWins++;
          state.coinsEarned += 25;
          feed.push({ viewer: null, text: '🦀 SHOOED! The crew waves the crabs off — +25 coins, chests safe!' });
          TikLive.audio.pop();
        } else feed.push({ viewer: ev.viewer, text: '🦀 SHOO ' + D.shoo.count + '/3 — wave them off!' });
      }
    } else if (word === 'MAP') {
      if (D.map && !D.map.by[name]) {
        D.map.by[name] = 1; D.map.count++;
        awardXP(ev.viewer, 10);
        if (D.map.count >= 3) {
          D.map = null; D.mapSaves++; D.mapUsed = true;
          state.coinsEarned += 30;
          state.nextOpenAt = Math.min(state.nextOpenAt, Date.now());
          var hint2 = glitterHint();
          feed.push({ viewer: null, text: '🗺️ MAP READ! +30 coins, hero opens the next chest NOW!' +
            (hint2 ? ' ✨ X marks ' + hint2 + '\'s glittering chest…' : ' No glitter on the beach yet…') });
          TikLive.audio.fanfare();
        } else feed.push({ viewer: ev.viewer, text: '🗺️ MAP ' + D.map.count + '/3 — unroll it!' });
      }
    } else if (word === 'PEARL') {
      if (D.pearlsPending > 0) {
        D.pearlsPending--; D.pearlsClaimed++;
        awardXP(ev.viewer, 15);
        state.coinsEarned += 60;
        if (state.phase === 'playing' && spawnChest({ viewer: viewer, gold: true, countsForToken: false })) {
          feed.push({ viewer: null, text: '🦪 ' + name + ' claimed the PEARL — +60 coins and a GOLDEN chest washes ashore!' });
        } else {
          D.bankedGolden++; D.bankedBy = viewer;
          feed.push({ viewer: null, text: '🦪 ' + name + ' claimed the PEARL — +60 coins, golden chest banked for the next round!' });
        }
        TikLive.audio.chaChing();
      }
    }
    renderDepth(); renderHud(); save();
  }
  TikLive.on('comment', function (ev) {
    if (!ev.text || !ev.text.trim()) return;
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (depthWord === 'DIG' || depthWord === 'HUNT' || depthWord === 'LOOT' ||
        depthWord === 'CRABS' || depthWord === 'SHOO' || depthWord === 'MAP' || depthWord === 'PEARL') {
      handleDepthWord(ev, depthWord);
      return;
    }
    if (Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3); renderDepth();
    }
    var m = String(ev.text).trim().match(/^open\s+(.+)$/i);
    if (m) {
      var target = m[1].trim().toLowerCase();
      var name = ev.viewer.name;
      if (state.votedThisRound[name]) {
        feed.push({ viewer: ev.viewer, text: '💬 already voted this round — one OPEN vote per viewer per round.' });
        return;
      }
      var found = null;
      for (var i = 0; i < state.chests.length; i++) {
        if (state.chests[i].owner.name.toLowerCase().indexOf(target) !== -1) { found = state.chests[i]; break; }
      }
      if (found) {
        found.votes += D.mode === 'hunt' ? 2 : 1; // depth: HUNT OPEN votes count double
        awardXP(ev.viewer, 2);
        var vp = chestPos(found); burst(vp.x, vp.y - 90, 7, 'heart', 0.8); floatText(vp.x, vp.y - 150, 'OPEN!', '#fda4af');
        state.votedThisRound[name] = true;
        feed.push({ viewer: ev.viewer, text: '💬 voted to OPEN ' + found.owner.name + '\'s chest! (' + found.votes + ' votes)' });
        if (SETTINGS.openOrder !== 'vote') {
          feed.push({ viewer: null, text: '🗳️ Votes are recorded, but open order is set to spawn order this stream.' });
        }
      } else {
        feed.push({ viewer: ev.viewer, text: '💬 no chest on the beach matches "' + m[1].trim() + '" yet.' });
      }
      return;
    }
    feed.push({ viewer: ev.viewer, text: '💬 ' + ev.text });
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    state.lastLiker = viewerObj(ev);
    addCharge(Math.min(25, Math.floor(n / 10))); renderDepth(); // depth: likes raise the tide
    likeMeter.add(n);
    save();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    var viewer = viewerObj(ev);
    if (ev.tier === 'large') { awardXP(ev.viewer, 20); addCharge(18); }
    else if (ev.tier === 'medium') { awardXP(ev.viewer, 8); addCharge(12); }
    else { awardXP(ev.viewer, 5); addCharge(8); }
    if (state.totalGifts % 5 === 0 && D.pearlsPending < 3) {
      D.pearlsPending++;
      feed.push({ viewer: null, text: '🦪 Every 5th gift washes up a PEARL — first PEARL claims +60 coins + a golden chest!' });
    }
    renderDepth();
    queueFx.push({
      run: function () {
        // Removal gift: a gift at/above the threshold removes the oldest chest.
        if (SETTINGS.removalCoinThreshold > 0 && ev.coins >= SETTINGS.removalCoinThreshold) {
          removeOldestChest();
          feed.push({ viewer: viewer, text: '🌊 BIG gift! A wave removes the OLDEST chest! (Token chest is protected.)' });
          TikLive.audio.thud();
          renderHud(); save();
          return;
        }
        if (ev.tier === 'small') {
          spawnChests(viewer, SETTINGS.smallGiftChests);
          feed.push({ viewer: viewer, text: '🎁 +' + SETTINGS.smallGiftChests + ' chest on the beach!' });
        } else if (ev.tier === 'medium') {
          spawnChests(viewer, SETTINGS.mediumGiftChests);
          feed.push({ viewer: viewer, text: '🎁 +' + SETTINGS.mediumGiftChests + ' chests on the beach!' });
        } else {
          spawnChests(viewer, SETTINGS.largeGiftChests);
          if (SETTINGS.largeGiftGoldenChest) {
            spawnChest({ viewer: viewer, gold: true, countsForToken: false });
            feed.push({ viewer: viewer, text: '🎁 +' + SETTINGS.largeGiftChests + ' chests + a GOLDEN chest! (Never holds the token, pays a coin bonus.)' });
          } else {
            feed.push({ viewer: viewer, text: '🎁 +' + SETTINGS.largeGiftChests + ' chests on the beach!' });
          }
        }
        TikLive.audio.chaChing();
        renderHud(); save();
      }
    });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    awardXP(ev.viewer, 3); addCharge(5); renderDepth();
    spawnChests(viewerObj(ev), SETTINGS.shareChests);
    feed.push({ viewer: ev.viewer, text: '🔁 shared the LIVE! +' + SETTINGS.shareChests + ' chest!' });
    save();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    awardXP(ev.viewer, 5); addCharge(8); renderDepth();
    spawnChests(viewerObj(ev), SETTINGS.followChests);
    feed.push({ viewer: ev.viewer, text: '➕ followed! +' + SETTINGS.followChests + ' chest with your name on it!' });
    save();
  });
  TikLive.on('join', function (ev) {
    // Join has no effect on chests.
    feed.push({ viewer: ev.viewer, text: 'joined the cove! 👋 (gifts and likes add chests)' });
  });


  // ------------------------------------------------------------ art (presentation only)
  var fx = { parts: [], floats: [], heroX: 540, heroY: 760, heroFace: 1, mood: 'search', moodUntil: 0,
             reveal: null, waveUntil: 0, waveX: 0, openingId: 0, imgCache: {}, frame: 0 };
  var canvas = document.getElementById('cc-canvas');
  var ctx = canvas.getContext('2d');
  function hashOf(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function circ(x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  function ell(x, y, rx, ry, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
  function line(x1, y1, x2, y2, w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function photoImg(url) { if (!url) return null; if (!fx.imgCache[url]) { var im = new Image(); im.src = url; fx.imgCache[url] = im; } var i2 = fx.imgCache[url]; return (i2.complete && i2.naturalWidth > 0) ? i2 : null; }
  var SKINS = ['#ffd9b3', '#f2c094', '#d99a63', '#a96b3f', '#7c4a2d', '#ffe3c7'];
  var HAIRS = ['#2b2118', '#4a2f1d', '#7a4a21', '#b5793a', '#d9b36c', '#22242e', '#8a8f9e', '#c24b6d'];
  function burst(x, y, n, type, spread) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random() * 2.6) * (spread || 1);
      fx.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2.2, g: type === 'puff' ? -0.02 : 0.09,
        life: 0, max: 55 + Math.random() * 55, type: type, size: 7 + Math.random() * 13, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.3,
        col: ['#f5c542', '#ffe58a', '#ff7ab8', '#4ade80', '#38bdf8', '#fb923c'][i % 6] });
    }
    if (fx.parts.length > 420) fx.parts.splice(0, fx.parts.length - 420);
  }
  function floatText(x, y, text, col) { /* PASS-9 registry claim */
    if (__tlF9.recap()) return;
    var dup = fx.floats.filter(function (f) { return f.text === text; })[0];
    if (dup) { dup.life = 0; return; }
    if (fx.floats.length >= 4) { var old = fx.floats.shift(); if (old) __tlF9.release(old.tlId); }
    var fy0 = y - fx.floats.length * 52;
    var cl = __tlF9.claim(canvas, canvas.width, canvas.height, x, fy0, Math.max(140, text.length * 26), 54, 'native', text);
    if (cl && cl.merged) { var mf = fx.floats.filter(function (f) { return f.tlId === cl.id; })[0]; if (mf) mf.text = text + ' \u00d7' + cl.count; return; }
    fx.floats.push({ x: x + (cl ? cl.dx : 0), y: fy0 + (cl ? cl.dy : 0), text: text, col: col || '#fff', life: 0, tlId: cl && cl.id }); }
  function drawStar(x, y, s, col, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.fillStyle = col; ctx.beginPath();
    for (var i = 0; i < 10; i++) { var rad = i % 2 ? s * 0.45 : s, a = i * Math.PI / 5 - Math.PI / 2; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawCoin(x, y, r, spin) {
    var w = Math.max(0.18, Math.abs(Math.cos(spin)));
    ell(x, y, r * w, r, '#f5c542'); ell(x, y, r * 0.78 * w, r * 0.78, '#ffd968');
    if (w > 0.45) { ctx.fillStyle = '#b45309'; ctx.font = '900 ' + Math.round(r * 1.05) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', x, y + 1); ctx.textBaseline = 'alphabetic'; }
  }
  function drawHeart(x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(0, s * 0.85); ctx.bezierCurveTo(-s * 1.25, -s * 0.05, -s * 0.62, -s * 1.05, 0, -s * 0.42);
    ctx.bezierCurveTo(s * 0.62, -s * 1.05, s * 1.25, -s * 0.05, 0, s * 0.85); ctx.fill(); ctx.restore();
  }
  // Detailed character: (cx,cy)=head centre, r=head radius.
  // opts: {outfit, mood, pose:'wave|cheer|search|rest', walk(0..1 phase or -1), hat:'explorer', crown, face}
  function drawPerson(name, cx, cy, r, now, opts) {
    opts = opts || {};
    var h = hashOf(name), skin = SKINS[h % SKINS.length], hair = HAIRS[(h >>> 3) % HAIRS.length];
    var outfit = opts.outfit || TikLive.colorFor(name), style = h % 6, mood = opts.mood || 'happy';
    var bob = opts.walk >= 0 ? Math.abs(Math.sin(opts.walk * Math.PI * 2)) * -r * 0.09 : Math.sin(now / 620 + (h % 7)) * r * 0.035;
    cy += bob;
    var hipY = cy + r * 2.55, shY = cy + r * 1.12;
    ell(cx, hipY + r * 1.28, r * 1.25, r * 0.24, 'rgba(120,72,20,.28)'); // ground shadow
    // legs + boots
    var sw = opts.walk >= 0 ? Math.sin(opts.walk * Math.PI * 2) * r * 0.55 : r * 0.34;
    line(cx - r * 0.34, hipY, cx - r * 0.34 - (opts.walk >= 0 ? sw : 0), hipY + r * 1.12, r * 0.42, opts.pants || '#5b4a36');
    line(cx + r * 0.34, hipY, cx + r * 0.34 + (opts.walk >= 0 ? sw : 0), hipY + r * 1.12, r * 0.42, opts.pants || '#5b4a36');
    ell(cx - r * 0.34 - (opts.walk >= 0 ? sw : 0) + r * 0.1, hipY + r * 1.2, r * 0.34, r * 0.16, '#4a2f1d');
    ell(cx + r * 0.34 + (opts.walk >= 0 ? sw : 0) + r * 0.1, hipY + r * 1.2, r * 0.34, r * 0.16, '#4a2f1d');
    // backpack (explorer)
    if (opts.hat === 'explorer') { ctx.fillStyle = '#7a4a21'; rr(cx - r * 1.34, shY + r * 0.1, r * 0.62, r * 1.25, r * 0.22); ctx.fill(); ctx.fillStyle = '#96622e'; rr(cx - r * 1.34, shY + r * 0.1, r * 0.62, r * 0.4, r * 0.2); ctx.fill(); circ(cx - r * 1.03, shY + r * 0.72, r * 0.13, '#f5c542'); }
    // torso
    ctx.fillStyle = outfit; ctx.beginPath();
    ctx.moveTo(cx - r * 1.05, hipY + r * 0.12);
    ctx.quadraticCurveTo(cx - r * 1.12, shY, cx - r * 0.42, cy + r * 0.86);
    ctx.lineTo(cx + r * 0.42, cy + r * 0.86);
    ctx.quadraticCurveTo(cx + r * 1.12, shY, cx + r * 1.05, hipY + r * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath();
    ctx.moveTo(cx - r * 0.34, cy + r * 0.88); ctx.lineTo(cx + r * 0.34, cy + r * 0.88); ctx.lineTo(cx, cy + r * 1.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(cx - r * 1.02, hipY - r * 0.14, r * 2.04, r * 0.26); // belt
    ctx.fillStyle = '#f5c542'; rr(cx - r * 0.17, hipY - r * 0.13, r * 0.34, r * 0.24, 4); ctx.fill();
    if (opts.hat === 'explorer') { // chest strap + pockets
      line(cx - r * 0.72, shY + r * 0.06, cx + r * 0.66, hipY - r * 0.2, r * 0.2, '#7a4a21');
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(cx - r * 0.88, cy + r * 1.62, r * 0.44, r * 0.36, 5); ctx.fill(); rr(cx + r * 0.44, cy + r * 1.62, r * 0.44, r * 0.36, 5); ctx.fill();
    }
    // arms by pose
    var pose = opts.pose || 'rest', t = now / 170 + h;
    ctx.lineCap = 'round';
    function arm(sx, sy, ex, ey) { line(sx, sy, ex, ey, r * 0.4, outfit); circ(ex, ey, r * 0.23, skin); }
    if (pose === 'cheer') {
      var b1 = Math.sin(t) * r * 0.16, b2 = Math.cos(t) * r * 0.16;
      arm(cx - r * 0.95, shY + r * 0.15, cx - r * 1.5, cy - r * 0.55 + b1);
      arm(cx + r * 0.95, shY + r * 0.15, cx + r * 1.5, cy - r * 0.55 + b2);
    } else if (pose === 'wave') {
      var wa = Math.sin(t) * 0.5;
      arm(cx + r * 0.95, shY + r * 0.15, cx + r * (1.5 + Math.sin(wa) * 0.3), cy - r * (0.35 + Math.cos(wa) * 0.25));
      arm(cx - r * 0.95, shY + r * 0.15, cx - r * 1.3, hipY - r * 0.1);
    } else if (pose === 'search') { // magnifying glass up to one eye
      var gx = cx + (opts.face || 1) * r * 0.92, gy = cy + r * 0.32 + Math.sin(now / 480) * r * 0.07;
      arm(cx - r * 0.95, shY + r * 0.15, cx - r * 1.28, hipY - r * 0.05);
      line(cx + r * 0.95, shY + r * 0.15, gx, gy + r * 0.55, r * 0.4, outfit); circ(gx, gy + r * 0.55, r * 0.22, skin);
      line(gx, gy + r * 0.58, gx - (opts.face || 1) * r * 0.1, gy + r * 0.18, r * 0.15, '#6b4a2a');
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = r * 0.13; ctx.beginPath(); ctx.arc(gx, gy - r * 0.22, r * 0.46, 0, Math.PI * 2); ctx.stroke();
      circ(gx, gy - r * 0.22, r * 0.42, 'rgba(190,235,255,.35)');
      line(gx - r * 0.24, gy - r * 0.48, gx + r * 0.05, gy - r * 0.2, r * 0.09, 'rgba(255,255,255,.8)');
    } else {
      var sway = opts.walk >= 0 ? Math.sin(opts.walk * Math.PI * 2) * r * 0.4 : Math.sin(now / 700 + h) * r * 0.06;
      arm(cx - r * 0.95, shY + r * 0.15, cx - r * 1.3, hipY - r * 0.05 + sway);
      arm(cx + r * 0.95, shY + r * 0.15, cx + r * 1.3, hipY - r * 0.05 - sway);
    }
    // neck + ears + head
    ctx.fillStyle = skin; ctx.fillRect(cx - r * 0.2, cy + r * 0.62, r * 0.4, r * 0.4);
    circ(cx - r * 0.97, cy + r * 0.05, r * 0.2, skin); circ(cx + r * 0.97, cy + r * 0.05, r * 0.2, skin);
    circ(cx, cy, r, skin);
    ell(cx - r * 0.55, cy + r * 0.34, r * 0.2, r * 0.12, 'rgba(244,114,182,.5)');
    ell(cx + r * 0.55, cy + r * 0.34, r * 0.2, r * 0.12, 'rgba(244,114,182,.5)');
    // hair styles
    ctx.fillStyle = hair;
    if (opts.hat !== 'explorer') {
      if (style === 0) { ctx.beginPath(); ctx.arc(cx, cy - r * 0.16, r * 1.0, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(cx, cy - r * 0.62, cx - r, cy - r * 0.16); ctx.fill(); }
      else if (style === 1) { for (var s1 = -2; s1 <= 2; s1++) circ(cx + s1 * r * 0.38, cy - r * 0.82 + Math.abs(s1) * r * 0.1, r * 0.34, hair); }
      else if (style === 2) { ctx.beginPath(); ctx.arc(cx, cy - r * 0.1, r * 1.02, Math.PI, Math.PI * 2); ctx.lineTo(cx + r * 1.02, cy + r * 0.75); ctx.quadraticCurveTo(cx + r * 0.72, cy + r * 0.2, cx + r * 0.7, cy - r * 0.3); ctx.lineTo(cx - r * 0.7, cy - r * 0.3); ctx.quadraticCurveTo(cx - r * 0.72, cy + r * 0.2, cx - r * 1.02, cy + r * 0.75); ctx.closePath(); ctx.fill(); }
      else if (style === 3) { circ(cx, cy - r * 1.08, r * 0.36, hair); ctx.beginPath(); ctx.arc(cx, cy - r * 0.18, r * 0.99, Math.PI * 1.05, Math.PI * 1.95); ctx.quadraticCurveTo(cx, cy - r * 0.66, cx - r * 0.99, cy - r * 0.18); ctx.fill(); }
      else if (style === 4) { for (var s4 = 0; s4 < 5; s4++) { var a4 = Math.PI * (1.08 + s4 * 0.21); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a4) * r * 0.92, cy + Math.sin(a4) * r * 0.92); ctx.lineTo(cx + Math.cos(a4) * r * 1.42, cy + Math.sin(a4) * r * 1.42); ctx.lineTo(cx + Math.cos(a4 + 0.24) * r * 0.92, cy + Math.sin(a4 + 0.24) * r * 0.92); ctx.closePath(); ctx.fill(); } }
      else { ell(cx, cy - r * 0.78, r * 0.72, r * 0.34, hair); }
    } else { // pith helmet
      ell(cx, cy - r * 0.52, r * 1.28, r * 0.3, '#d9b36c');
      ctx.fillStyle = '#e8c987'; ctx.beginPath(); ctx.arc(cx, cy - r * 0.5, r * 0.86, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#96622e'; ctx.fillRect(cx - r * 0.86, cy - r * 0.66, r * 1.72, r * 0.2);
      circ(cx, cy - r * 0.56, r * 0.13, '#f5c542');
      ctx.strokeStyle = 'rgba(120,72,20,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.34); ctx.lineTo(cx, cy - r * 0.68); ctx.stroke();
    }
    // eyes (blink), brows, nose, mouth by mood
    var blink = (now + h * 137) % 3400 < 110;
    var look = (opts.face || 1) * r * 0.06;
    [-1, 1].forEach(function (sd) {
      var ex = cx + sd * r * 0.36, ey = cy + r * 0.02;
      if (mood === 'excited' || mood === 'proud') { ctx.strokeStyle = '#26221f'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(ex, ey + r * 0.08, r * 0.17, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); }
      else if (blink) line(ex - r * 0.15, ey, ex + r * 0.15, ey, r * 0.08, '#26221f');
      else { ell(ex, ey, r * 0.17, r * 0.21, '#fff'); circ(ex + look, ey + r * 0.02, r * 0.1, '#26221f'); circ(ex + look + r * 0.04, ey - r * 0.04, r * 0.035, '#fff'); }
      var browY = ey - r * 0.34 - (mood === 'excited' ? r * 0.08 : 0);
      line(ex - r * 0.17, browY + (mood === 'search' && sd > 0 ? -r * 0.07 : 0), ex + r * 0.17, browY, r * 0.08, hair);
    });
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = r * 0.06; ctx.beginPath(); ctx.arc(cx + r * 0.05, cy + r * 0.26, r * 0.1, 0.3, 2.2); ctx.stroke();
    if (mood === 'excited') { ell(cx, cy + r * 0.52, r * 0.3, r * 0.24, '#7c2d3e'); ell(cx, cy + r * 0.62, r * 0.19, r * 0.1, '#f472b6'); ctx.fillStyle = '#fff'; ctx.fillRect(cx - r * 0.26, cy + r * 0.32, r * 0.52, r * 0.13); }
    else if (mood === 'sad') { ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(cx, cy + r * 0.72, r * 0.26, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    else { ctx.strokeStyle = '#7c2d3e'; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy + r * 0.36, r * 0.32, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    if (opts.crown) {
      ctx.save(); ctx.translate(cx, cy - r * 1.06); ctx.rotate(Math.sin(now / 500) * 0.06);
      ctx.fillStyle = '#f5c542'; ctx.beginPath();
      ctx.moveTo(-r * 0.62, r * 0.22); ctx.lineTo(-r * 0.62, -r * 0.34); ctx.lineTo(-r * 0.3, -r * 0.02); ctx.lineTo(0, -r * 0.52);
      ctx.lineTo(r * 0.3, -r * 0.02); ctx.lineTo(r * 0.62, -r * 0.34); ctx.lineTo(r * 0.62, r * 0.22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e33e5a'; circ(-r * 0.34, r * 0.06, r * 0.1, '#e33e5a'); circ(0, r * 0.02, r * 0.12, '#2dd4bf'); circ(r * 0.34, r * 0.06, r * 0.1, '#e33e5a');
      [-0.62, 0, 0.62].forEach(function (px) { circ(px * r, (px === 0 ? -0.56 : -0.38) * r, r * 0.09, '#ffe58a'); });
      ctx.restore();
    }
    return hipY + r * 1.3;
  }
  function namePlate(x, y, name, accent) {
    ctx.font = '900 27px system-ui,sans-serif'; ctx.textAlign = 'center';
    var w = Math.min(250, ctx.measureText(name).width + 36);
    ctx.fillStyle = 'rgba(8,47,73,.88)'; rr(x - w / 2, y, w, 40, 20); ctx.fill();
    ctx.strokeStyle = accent || '#f5c542'; ctx.lineWidth = 3; rr(x - w / 2, y, w, 40, 20); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(name, x, y + 29, w - 16);
  }
  function drawChest(x, y, s, chest, now, openAmt, showDisc) { // pass14: showDisc caps owner discs
    var gold = chest && chest.gold, w = 158 * s, bh = 92 * s;
    ell(x, y + bh * 0.62, w * 0.62, 16 * s, 'rgba(120,72,20,.3)');
    var shake = chest && fx.openingId === chest.id ? Math.sin(now / 42) * 4 * s : 0;
    ctx.save(); ctx.translate(x + shake, y); ctx.rotate(chest && fx.openingId === chest.id ? Math.sin(now / 55) * 0.045 : 0);
    var wood = gold ? '#d97706' : '#8a5a2b', wood2 = gold ? '#f59e0b' : '#a06a35', band = gold ? '#ffe58a' : '#475569';
    // body with planks
    ctx.fillStyle = wood; rr(-w / 2, -bh * 0.18, w, bh * 0.8, 12 * s); ctx.fill();
    ctx.fillStyle = wood2; rr(-w / 2, -bh * 0.18, w, bh * 0.3, 12 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(60,32,8,.45)'; ctx.lineWidth = 3 * s;
    [-0.34, -0.12, 0.12, 0.34].forEach(function (px) { ctx.beginPath(); ctx.moveTo(px * w, -bh * 0.14); ctx.lineTo(px * w, bh * 0.58); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(-w / 2 + 4, bh * 0.2); ctx.lineTo(w / 2 - 4, bh * 0.2); ctx.stroke();
    // treasure glow + coins inside when open
    if (openAmt > 0.05) {
      var gl = ctx.createRadialGradient(0, -bh * 0.2, 4, 0, -bh * 0.2, w * 0.85);
      gl.addColorStop(0, 'rgba(255,229,138,' + (0.85 * openAmt) + ')'); gl.addColorStop(1, 'rgba(255,229,138,0)');
      ctx.fillStyle = gl; ctx.fillRect(-w, -bh * 1.5, w * 2, bh * 1.9);
      for (var ci = 0; ci < 7; ci++) drawCoin(-w * 0.34 + ci * w * 0.11, -bh * 0.24 - Math.sin(ci * 2.1) * 8 * s, 15 * s, now / 300 + ci);
      drawStar(-w * 0.28, -bh * 0.62, 13 * s, '#fff7cc', now / 400); drawStar(w * 0.3, -bh * 0.78, 10 * s, '#ffe58a', -now / 350);
    }
    // curved lid (rotates open around back-left hinge)
    ctx.save(); ctx.translate(-w / 2, -bh * 0.18); ctx.rotate(-openAmt * 1.22);
    ctx.fillStyle = wood2; ctx.beginPath();
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.5, -bh * 0.95, w, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,32,8,.4)'; ctx.lineWidth = 3 * s;
    [0.25, 0.5, 0.75].forEach(function (px) { ctx.beginPath(); ctx.moveTo(px * w, 0); ctx.quadraticCurveTo(px * w, -bh * 0.62, px * w + (px - 0.5) * w * 0.1, -bh * (0.52 - Math.abs(px - 0.5) * 0.55)); ctx.stroke(); });
    ctx.fillStyle = band; ctx.fillRect(w * 0.06, -bh * 0.34, w * 0.09, bh * 0.34); ctx.fillRect(w * 0.85, -bh * 0.34, w * 0.09, bh * 0.34);
    ctx.restore();
    // bands + lock
    ctx.fillStyle = band; ctx.fillRect(-w * 0.44, -bh * 0.18, w * 0.09, bh * 0.8); ctx.fillRect(w * 0.35, -bh * 0.18, w * 0.09, bh * 0.8);
    ctx.fillStyle = gold ? '#fff7cc' : '#f5c542'; rr(-17 * s, -bh * 0.3, 34 * s, 42 * s, 8 * s); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3 * s; rr(-17 * s, -bh * 0.3, 34 * s, 42 * s, 8 * s); ctx.stroke();
    circ(0, -bh * 0.12, 6.5 * s, '#78350f'); ctx.fillStyle = '#78350f'; ctx.fillRect(-3 * s, -bh * 0.12, 6 * s, 13 * s);
    if (gold) { drawStar(-w * 0.42, -bh * 0.72, 12 * s, '#fff7cc', now / 380); drawStar(w * 0.46, -bh * 0.5, 9 * s, '#ffe58a', -now / 320); }
    ctx.restore();
    if (chest && chest.owner) {
      // owner avatar badge + name + votes
      var ax = x - w * 0.52, ay = y - bh * 0.72, ar = 27 * s + 6;
      if (showDisc !== false) { circ(ax, ay, ar + 4, '#f59e0b'); TikLive.drawAvatar(ctx, chest.owner, ax, ay, ar); } // pass14 cap
      namePlate(x, y + bh * 0.68, chest.owner.name.replace(/\s*🏝️\s*/g, ''), gold ? '#ffe58a' : '#f59e0b');
      if (chest.votes > 0) { drawHeart(x + w * 0.55, y - bh * 0.72, 17, '#e33e5a'); ctx.fillStyle = '#fff'; ctx.font = '900 24px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(chest.votes), x + w * 0.55, y - bh * 0.72 + 8); }
    }
  }
  function palm(x, y, s, flip, now) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip * s, s);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(38, -150, 92, -268); ctx.stroke();
    ctx.strokeStyle = 'rgba(60,32,8,.5)'; ctx.lineWidth = 5;
    for (var i = 1; i < 6; i++) { var py = -i * 46, px = i * i * 2.4; ctx.beginPath(); ctx.moveTo(px - 13, py); ctx.lineTo(px + 15, py - 8); ctx.stroke(); }
    var sway = Math.sin(now / 900 + x) * 0.05;
    for (var f = 0; f < 7; f++) {
      var a = -0.25 - f * 0.42 + sway, len = 150 - (f % 3) * 22;
      ctx.strokeStyle = f % 2 ? '#15803d' : '#22c55e'; ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(92, -268);
      ctx.quadraticCurveTo(92 + Math.cos(a) * len * 0.62, -268 + Math.sin(a) * len * 0.62 - 34, 92 + Math.cos(a) * len, -268 + Math.sin(a) * len + 46);
      ctx.stroke();
    }
    circ(76, -252, 17, '#6b4a2a'); circ(108, -246, 15, '#7a4a21'); circ(92, -232, 14, '#5b3a1e');
    ctx.restore();
  }
  function chestPos(c) { return { x: 78 + c.x * 9.3, y: 512 + c.y * 5.1, s: 0.78 + c.y / 130 }; }
  function drawScene(now) {
    fx.frame++;
    var W = 1080, H = 960, celeb = state.phase === 'celebration';
    // sky + sun + clouds
    var sky = ctx.createLinearGradient(0, 0, 0, 430);
    sky.addColorStop(0, '#0284c7'); sky.addColorStop(0.55, '#38bdf8'); sky.addColorStop(1, '#bae6fd');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    var sg = ctx.createRadialGradient(918, 108, 10, 918, 108, 210);
    sg.addColorStop(0, 'rgba(255,244,180,.95)'); sg.addColorStop(0.35, 'rgba(253,224,71,.55)'); sg.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = sg; ctx.fillRect(680, 0, 400, 340);
    ctx.save(); ctx.translate(918, 108); ctx.rotate(now / 24000);
    ctx.fillStyle = 'rgba(253,224,71,.5)';
    for (var ray = 0; ray < 12; ray++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(58, -9); ctx.lineTo(104, 0); ctx.lineTo(58, 9); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    circ(918, 108, 54, '#fde047'); circ(918, 108, 44, '#fef08a');
    circ(900, 96, 6, '#92400e'); circ(936, 96, 6, '#92400e');
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(918, 112, 22, 0.25, Math.PI - 0.25); ctx.stroke();
    ell(884, 118, 11, 7, 'rgba(244,114,182,.65)'); ell(952, 118, 11, 7, 'rgba(244,114,182,.65)');
    for (var cl = 0; cl < 5; cl++) {
      var cxp = ((cl * 263 + now / (46 + cl * 9)) % 1280) - 100, cyp = 62 + (cl % 3) * 58, cs = 0.75 + (cl % 3) * 0.24;
      ell(cxp, cyp, 74 * cs, 30 * cs, 'rgba(255,255,255,.94)'); ell(cxp - 46 * cs, cyp + 10 * cs, 48 * cs, 23 * cs, 'rgba(255,255,255,.9)');
      ell(cxp + 50 * cs, cyp + 9 * cs, 52 * cs, 24 * cs, 'rgba(255,255,255,.9)'); ell(cxp + 4 * cs, cyp - 20 * cs, 46 * cs, 27 * cs, '#fff');
    }
    // gulls
    ctx.strokeStyle = 'rgba(8,47,73,.75)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (var gu = 0; gu < 4; gu++) {
      var gx = ((gu * 331 + now / 22) % 1240) - 80, gy = 120 + gu * 44 + Math.sin(now / 420 + gu * 2) * 9, flap = Math.sin(now / 150 + gu * 1.7) * 11;
      ctx.beginPath(); ctx.moveTo(gx - 24, gy + flap); ctx.quadraticCurveTo(gx - 8, gy - 9, gx, gy); ctx.quadraticCurveTo(gx + 8, gy - 9, gx + 24, gy + flap); ctx.stroke();
    }
    // distant island + sailboat
    ell(196, 352, 190, 44, '#0e7490'); ell(196, 338, 140, 40, '#15919b');
    ctx.fillStyle = '#0f766e'; ctx.beginPath(); ctx.moveTo(120, 340); ctx.quadraticCurveTo(196, 252, 272, 340); ctx.closePath(); ctx.fill();
    palm(196, 322, 0.42, 1, now);
    var boatX = 700 + Math.sin(now / 2600) * 60, boatY = 386 + Math.sin(now / 640) * 6;
    ctx.save(); ctx.translate(boatX, boatY); ctx.rotate(Math.sin(now / 800) * 0.045);
    line(0, 0, 0, -104, 7, '#6b4a2a');
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(6, -102); ctx.lineTo(6, -14); ctx.lineTo(64, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fda4af'; ctx.beginPath(); ctx.moveTo(-6, -92); ctx.lineTo(-6, -14); ctx.lineTo(-50, -14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(66, 0); ctx.lineTo(44, 30); ctx.lineTo(-38, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e33e5a'; ctx.beginPath(); ctx.moveTo(0, -104); ctx.lineTo(34, -94); ctx.lineTo(0, -84); ctx.closePath(); ctx.fill();
    ctx.restore();
    // sea with animated wave bands + sparkles
    var sea = ctx.createLinearGradient(0, 330, 0, 560);
    sea.addColorStop(0, '#0891b2'); sea.addColorStop(0.5, '#06b6d4'); sea.addColorStop(1, '#67e8f9');
    ctx.fillStyle = sea; ctx.fillRect(0, 338, W, 230);
    for (var wb = 0; wb < 6; wb++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.16 + wb * 0.07) + ')'; ctx.lineWidth = 5 + wb;
      ctx.beginPath();
      for (var wx = 0; wx <= W; wx += 36) { var wy = 362 + wb * 34 + Math.sin(wx / 74 + now / 520 + wb * 1.6) * 7; wx === 0 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy); }
      ctx.stroke();
    }
    for (var sp = 0; sp < 26; sp++) {
      var spx = (sp * 173 + ((now / 14) % 173)) % W, spy = 356 + (sp * 67) % 180;
      if ((sp + ((now / 300) | 0)) % 3) drawStar(spx, spy, 6 + (sp % 3) * 2.4, 'rgba(255,255,255,.75)', sp);
    }
    // PASS-19: lighthouse islet, jumping dolphins, distant treasure galleon
    (function () {
      // lighthouse on a rocky islet, right horizon, rotating beam
      ell(884, 356, 92, 24, '#0e7490'); ell(884, 344, 64, 20, '#78716c');
      ctx.save(); ctx.translate(884, 344);
      var beamA = Math.sin(now / 2400) * .5;
      var beam = ctx.createLinearGradient(0, -148, Math.cos(beamA) * 300, -148 + Math.sin(beamA) * 120);
      beam.addColorStop(0, 'rgba(255,240,170,.55)'); beam.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(0, -148);
      ctx.lineTo(Math.cos(beamA - .13) * 310, -148 + Math.sin(beamA - .13) * 150);
      ctx.lineTo(Math.cos(beamA + .13) * 310, -148 + Math.sin(beamA + .13) * 150); ctx.closePath(); ctx.fill();
      for (var band = 0; band < 4; band++) {
        ctx.fillStyle = band % 2 ? '#f8fafc' : '#e33e5a';
        var bw = 30 - band * 3;
        ctx.beginPath(); ctx.moveTo(-bw, -band * 34); ctx.lineTo(bw, -band * 34);
        ctx.lineTo(bw - 3, -34 - band * 34); ctx.lineTo(-bw + 3, -34 - band * 34); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#334155'; rr(-17, -158, 34, 24, 5); ctx.fill();
      circ(0, -146, 10, '#fde68a'); circ(0, -146, 17, 'rgba(253,230,138,.35)');
      ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(-22, -158); ctx.lineTo(0, -186); ctx.lineTo(22, -158); ctx.closePath(); ctx.fill();
      ctx.restore();
      // dolphins arcing out of the sea, staggered
      [[330, 0], [520, 1.9], [700, 3.6]].forEach(function (dp) {
        var ph = (now / 2600 + dp[1]) % 1;
        if (ph > .42) return;
        var u = ph / .42, dx = dp[0] + (u - .5) * 150, dy = 448 - Math.sin(u * Math.PI) * 74;
        ctx.save(); ctx.translate(dx, dy); ctx.rotate((u - .5) * 1.5);
        ctx.fillStyle = '#38b6d3'; ctx.beginPath(); ctx.ellipse(0, 0, 44, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e0f7ff'; ctx.beginPath(); ctx.ellipse(4, 7, 34, 9, 0, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#2b93ad'; ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(-62, -16); ctx.lineTo(-56, 2); ctx.lineTo(-62, 16); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-4, -13); ctx.lineTo(8, -28); ctx.lineTo(16, -12); ctx.closePath(); ctx.fill();
        circ(30, -4, 3.6, '#083344');
        ctx.restore();
        if (u < .18 || u > .82) for (var sp2 = 0; sp2 < 6; sp2++)
          circ(dp[0] + (u < .5 ? -66 : 66) + (sp2 - 3) * 9, 452 - Math.abs(Math.sin(now / 130 + sp2)) * 16, 4.5, 'rgba(255,255,255,.9)');
      });
      // distant galleon silhouette, left horizon, slow bob
      var gy = 352 + Math.sin(now / 1100) * 4;
      ctx.save(); ctx.translate(120, gy); ctx.globalAlpha = .82;
      line(0, -6, 0, -92, 6, '#5b3a1e'); line(44, -6, 44, -76, 5, '#5b3a1e');
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath(); ctx.moveTo(4, -90); ctx.quadraticCurveTo(34, -64, 4, -34); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, -84); ctx.quadraticCurveTo(-32, -58, -4, -30); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(48, -74); ctx.quadraticCurveTo(72, -52, 48, -28); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a21'; ctx.beginPath();
      ctx.moveTo(-58, -8); ctx.lineTo(78, -8); ctx.lineTo(58, 20); ctx.lineTo(-36, 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e33e5a'; ctx.beginPath(); ctx.moveTo(0, -92); ctx.lineTo(30, -84); ctx.lineTo(0, -76); ctx.closePath(); ctx.fill();
      ctx.restore(); ctx.globalAlpha = 1;
    })();
    // rocky cove arms framing the scene
    [-1, 1].forEach(function (sd) {
      var bx = sd < 0 ? 0 : W;
      ctx.fillStyle = '#78716c'; ctx.beginPath();
      ctx.moveTo(bx, 300); ctx.lineTo(bx + sd * -118, 392); ctx.lineTo(bx + sd * -84, 520); ctx.lineTo(bx + sd * -128, 700); ctx.lineTo(bx, 780); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a8a29e'; ctx.beginPath();
      ctx.moveTo(bx, 330); ctx.lineTo(bx + sd * -82, 404); ctx.lineTo(bx + sd * -56, 512); ctx.lineTo(bx, 560); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#16a34a'; ell(bx + sd * -52, 356, 66, 30, '#16a34a'); ell(bx + sd * -30, 330, 46, 24, '#22c55e');
      circ(bx + sd * -70, 470, 13, '#57534e'); circ(bx + sd * -44, 612, 17, '#57534e');
    });
    // sand with curved shoreline + foam
    var sand = ctx.createLinearGradient(0, 470, 0, H);
    sand.addColorStop(0, '#fef3c7'); sand.addColorStop(0.45, '#fde68a'); sand.addColorStop(1, '#fcd34d');
    ctx.fillStyle = sand; ctx.beginPath(); ctx.moveTo(0, 512);
    ctx.quadraticCurveTo(270, 452 + Math.sin(now / 900) * 8, 540, 500);
    ctx.quadraticCurveTo(810, 546, W, 492); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 13; ctx.beginPath();
    ctx.moveTo(0, 508); ctx.quadraticCurveTo(270, 450 + Math.sin(now / 900) * 8, 540, 496); ctx.quadraticCurveTo(810, 542, W, 488); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 7; ctx.beginPath();
    ctx.moveTo(0, 538); ctx.quadraticCurveTo(300, 486 + Math.sin(now / 900 + 1) * 8, 570, 528); ctx.quadraticCurveTo(830, 570, W, 522); ctx.stroke();
    for (var dt = 0; dt < 90; dt++) circ((dt * 149) % W, 560 + (dt * 83) % 380, 2.6 + (dt % 3), 'rgba(180,120,40,.35)');
    // shells, starfish, crab
    [[150, 884], [946, 902], [830, 612], [206, 640]].forEach(function (sh, i) {
      ctx.fillStyle = i % 2 ? '#fda4af' : '#fff7ed'; ctx.beginPath(); ctx.arc(sh[0], sh[1], 17, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(190,90,90,.6)'; ctx.lineWidth = 3;
      for (var ln = -2; ln <= 2; ln++) { ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(sh[0] + ln * 8, sh[1] - 15 + Math.abs(ln) * 3); ctx.stroke(); }
    });
    drawStar(118, 760, 25, '#fb923c', 0.5); drawStar(972, 726, 21, '#f472b6', -0.4);
    var crabX = 872 + Math.sin(now / 1500) * 46;
    ell(crabX, 856, 30, 20, '#ef4444'); circ(crabX - 12, 838, 7, '#fff'); circ(crabX + 12, 838, 7, '#fff');
    circ(crabX - 12, 838, 3.4, '#26221f'); circ(crabX + 12, 838, 3.4, '#26221f');
    circ(crabX - 42, 840 + Math.sin(now / 240) * 5, 14, '#dc2626'); circ(crabX + 42, 840 - Math.sin(now / 240) * 5, 14, '#dc2626');
    ctx.strokeStyle = '#b91c1c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    [-1, 1].forEach(function (sd) { for (var lg = 0; lg < 3; lg++) { ctx.beginPath(); ctx.moveTo(crabX + sd * 24, 862 + lg * 4); ctx.lineTo(crabX + sd * (48 + lg * 6), 876 + lg * 3); ctx.stroke(); } });
    // palms + signpost
    palm(82, 716, 0.98, 1, now); palm(1016, 730, 0.96, -1, now); palm(934, 560, 0.62, -1, now);
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(128, 560, 15, 128);
    ctx.save(); ctx.translate(136, 548); ctx.rotate(-0.05);
    ctx.fillStyle = '#a06a35'; rr(-104, -34, 208, 62, 12); ctx.fill(); ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 5; rr(-104, -34, 208, 62, 12); ctx.stroke();
    ctx.fillStyle = '#fff7ed'; ctx.font = '900 29px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CHEST COVE', 0, 7);
    ctx.restore();
    // PASS-19: beach props — barrels/crates, lanterns, rope fence, tide pools
    (function () {
      // barrel + crate stack, left foreground
      [[64, 896], [128, 906]].forEach(function (bp, i) {
        ell(bp[0], bp[1] + 44, 40, 10, 'rgba(120,72,20,.3)');
        ctx.fillStyle = i ? '#96622e' : '#a06a35';
        ctx.beginPath(); ctx.ellipse(bp[0], bp[1], 34, 46, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(60,32,8,.5)'; ctx.lineWidth = 3;
        [-18, 0, 18].forEach(function (o) { ctx.beginPath(); ctx.moveTo(bp[0] + o, bp[1] - 42); ctx.quadraticCurveTo(bp[0] + o * 1.25, bp[1], bp[0] + o, bp[1] + 42); ctx.stroke(); });
        ctx.fillStyle = '#475569'; ctx.fillRect(bp[0] - 34, bp[1] - 26, 68, 9); ctx.fillRect(bp[0] - 34, bp[1] + 18, 68, 9);
        ell(bp[0], bp[1] - 44, 30, 9, '#c08a4a');
      });
      ctx.save(); ctx.translate(96, 806); ctx.rotate(-.06);
      ctx.fillStyle = '#b07f45'; rr(-42, -38, 84, 76, 8); ctx.fill();
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 6; rr(-42, -38, 84, 76, 8); ctx.stroke();
      line(-42, -38, 42, 38, 6, '#7a4a21'); line(42, -38, -42, 38, 6, '#7a4a21');
      ctx.restore(); drawCoin(96, 752, 17, now / 320); drawStar(140, 766, 11, '#ffe58a', now / 400);
      // lantern posts flanking the cove, warm flicker
      [[196, 690], [884, 690]].forEach(function (lp, i) {
        line(lp[0], lp[1] + 96, lp[0], lp[1] - 44, 11, '#6b4a2a');
        line(lp[0], lp[1] - 44, lp[0] + (i ? -34 : 34), lp[1] - 44, 9, '#6b4a2a');
        var lx = lp[0] + (i ? -34 : 34), flick = .8 + .2 * Math.sin(now / 140 + i * 4);
        circ(lx, lp[1] - 8, 34 * flick, 'rgba(253,196,80,.28)');
        ctx.fillStyle = '#334155'; rr(lx - 15, lp[1] - 34, 30, 42, 7); ctx.fill();
        ctx.fillStyle = '#fde68a'; rr(lx - 10, lp[1] - 28, 20, 30, 5); ctx.fill();
        circ(lx, lp[1] - 13, 6.5 * flick, '#fff7cc');
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.moveTo(lx - 19, lp[1] - 34); ctx.lineTo(lx, lp[1] - 52); ctx.lineTo(lx + 19, lp[1] - 34); ctx.closePath(); ctx.fill();
      });
      // rope fence along the bottom with sagging spans + pennants
      ctx.strokeStyle = '#a97c50'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (var rp = 0; rp < 6; rp++) {
        var rx0 = 150 + rp * 156;
        ctx.beginPath(); ctx.moveTo(rx0, 916);
        ctx.quadraticCurveTo(rx0 + 78, 946 + Math.sin(now / 900 + rp) * 3, rx0 + 156, 916); ctx.stroke();
        ctx.fillStyle = ['#e33e5a', '#f5c542', '#2dd4bf', '#38bdf8'][rp % 4];
        ctx.beginPath(); ctx.moveTo(rx0 + 64, 934); ctx.lineTo(rx0 + 92, 934); ctx.lineTo(rx0 + 78, 960); ctx.closePath(); ctx.fill();
      }
      for (var pp = 0; pp < 7; pp++) {
        var px = 150 + pp * 156;
        ctx.fillStyle = '#7a4a21'; rr(px - 7, 884, 14, 66, 6); ctx.fill();
        circ(px, 880, 10, '#96622e');
      }
      // tide pools with sparkle + footprint trail to the chests
      [[300, 918, 92], [772, 926, 76]].forEach(function (tp, i) {
        ell(tp[0], tp[1], tp[2], tp[2] * .3, 'rgba(56,189,248,.5)');
        ell(tp[0] - 16, tp[1] - 5, tp[2] * .55, tp[2] * .16, 'rgba(224,247,255,.65)');
        drawStar(tp[0] + tp[2] * .45, tp[1] + 4, 13, i ? '#f472b6' : '#fb923c', i);
        if ((now / 700 + i) % 2 < 1) drawStar(tp[0] - 30, tp[1] - 8, 8, '#ffffff', now / 300);
      });
      ctx.fillStyle = 'rgba(160,105,45,.5)';
      for (var fp = 0; fp < 9; fp++) {
        var fx = 430 + fp * 26 + (fp % 2) * 15, fy = 936 - fp * 17;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(-.5);
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      // scattered doubloons + gems glinting in the sand
      for (var gm = 0; gm < 14; gm++) {
        var gx2 = 90 + (gm * 173) % 900, gy2 = 800 + (gm * 61) % 132;
        if (gm % 3) drawCoin(gx2, gy2, 9, now / 420 + gm);
        else drawStar(gx2, gy2, 9, ['#2dd4bf', '#f472b6', '#a78bfa'][gm % 3], now / 500 + gm);
      }
    })();
    // removal wave sweeping in
    if (now < fx.waveUntil) {
      var wp = 1 - (fx.waveUntil - now) / 1100, wxp = fx.waveX;
      ctx.fillStyle = 'rgba(8,145,178,.75)'; ctx.beginPath();
      ctx.moveTo(wxp - 190, 960); ctx.quadraticCurveTo(wxp - 60, 560 - wp * 60, wxp + 90, 640);
      ctx.quadraticCurveTo(wxp + 170, 720, wxp + 150, 960); ctx.closePath(); ctx.fill();
      for (var fb = 0; fb < 12; fb++) circ(wxp - 90 + fb * 22, 620 + Math.sin(fb * 1.8 + now / 90) * 26, 13 + (fb % 3) * 6, 'rgba(255,255,255,.92)');
    }
    // chests sorted by depth, with drop-in bounce
    var sorted = state.chests.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (c, ci14) {
      var p = chestPos(c), age = now - (c.born || now), dy = 0;
      if (age < 620) { var k = age / 620; dy = -330 * (1 - k) * (1 - k) + Math.sin(k * Math.PI) * 8; }
      drawChest(p.x, p.y + dy, p.s, c, now, 0, ci14 >= sorted.length - 10); // pass14: discs front 10 only
      if (age > 560 && age < 760 && !c.landed) { c.landed = true; burst(p.x, p.y + 46, 9, 'puff', 0.7); }
    });
    // reveal chest (open, glowing) lingers after opening
    if (fx.reveal && now < fx.reveal.until) {
      var rv = fx.reveal, openAmt = Math.min(1, (now - rv.at) / 380);
      if (celeb && rv.kind === 'token') { rv = { kind: rv.kind, x: 545, y: 790, s: 1.08, owner: rv.owner }; }
      drawChest(rv.x, rv.y, rv.s, { gold: rv.kind !== 'empty', owner: celeb ? null : rv.owner, votes: 0 }, now, openAmt);
      if (rv.kind === 'token') {
        var beam = ctx.createLinearGradient(rv.x, rv.y - 430, rv.x, rv.y);
        beam.addColorStop(0, 'rgba(255,229,138,0)'); beam.addColorStop(1, 'rgba(255,229,138,.55)');
        ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(rv.x - 26, rv.y - 60); ctx.lineTo(rv.x + 26, rv.y - 60); ctx.lineTo(rv.x + 96, rv.y - 440); ctx.lineTo(rv.x - 96, rv.y - 440); ctx.closePath(); ctx.fill();
        drawCoin(rv.x, rv.y - 252 + Math.sin(now / 420) * 13, 66, now / 260);
        circ(rv.x, rv.y - 252 + Math.sin(now / 420) * 13, 88, 'rgba(255,229,138,.22)');
        for (var tr = 0; tr < 8; tr++) { var ta = now / 620 + tr * Math.PI / 4; drawStar(rv.x + Math.cos(ta) * 108, rv.y - 252 + Math.sin(ta) * 62, 12, '#ffe58a', ta); }
      }
    }
    // hero movement toward target chest (or celebration spot)
    var tx = 540, ty = 692;
    if (celeb) { tx = 806; ty = 648; }
    else if (state.opening && fx.openingId) {
      var oc = null; state.chests.forEach(function (c) { if (c.id === fx.openingId) oc = c; });
      if (oc) { var op = chestPos(oc); tx = Math.min(950, op.x + 128); ty = Math.min(692, op.y - 66); }
      else if (fx.reveal) { tx = Math.min(950, fx.reveal.x + 150); ty = Math.min(692, fx.reveal.y - 66); }
    } else if (state.chests.length) {
      var nc = pickNextChest(); if (nc) { var np = chestPos(nc); tx = Math.min(950, np.x + 128); ty = Math.min(692, np.y - 66); }
    } else { tx = 540 + Math.sin(now / 2100) * 150; ty = 692; }
    var dx = tx - fx.heroX, dyy = ty - fx.heroY, dist = Math.hypot(dx, dyy);
    var walking = dist > 14;
    if (walking) { var step = Math.min(dist, 7.5); fx.heroX += dx / dist * step; fx.heroY += dyy / dist * step; if (Math.abs(dx) > 4) fx.heroFace = dx > 0 ? 1 : -1; }
    var mood = celeb ? 'excited' : (now < fx.moodUntil ? fx.mood : 'search');
    drawPerson('Explorer Hero', fx.heroX, fx.heroY, celeb ? 60 : 54, now, {
      outfit: '#b45309', pants: '#365314', hat: 'explorer', mood: mood, face: fx.heroFace,
      pose: celeb ? 'cheer' : (walking ? 'rest' : 'search'), walk: walking ? (now / 430) % 1 : -1
    });
    if (!celeb) namePlate(fx.heroX, fx.heroY + 54 * 3.95, 'EXPLORER', '#38bdf8');
    // celebration: crowned finder + confetti rain
    if (celeb && state.lastTokenFinder) {
      drawPerson(state.lastTokenFinder, 284, 648, 62, now, { outfit: TikLive.colorFor(state.lastTokenFinder), mood: 'excited', pose: 'cheer', crown: true, walk: -1 });
      namePlate(284, 648 + 62 * 3.95, state.lastTokenFinder.replace(/\s*🏝️\s*/g, ''), '#ffe58a');
      namePlate(806, 648 + 60 * 3.95, 'EXPLORER', '#38bdf8');
      if (fx.frame % 5 === 0) burst(90 + Math.random() * 900, 400 + Math.random() * 170, 3, 'confetti', 0.55);
      if (!fx.reveal || now >= fx.reveal.until) drawChest(545, 790, 1.08, { gold: true, owner: null, votes: 0 }, now, 1);
    }
    // PASS-19: foreground palm-frond framing from both top corners
    (function () {
      [[-26, 1], [1106, -1]].forEach(function (fc, ci) {
        for (var fr = 0; fr < 6; fr++) {
          var sway = Math.sin(now / 1100 + fr * 1.3 + ci * 3) * 9;
          var ex = fc[0] + fc[1] * (190 + fr * 34), ey = 26 + fr * 40 + sway;
          ctx.strokeStyle = fr % 2 ? 'rgba(21,101,52,.92)' : 'rgba(22,163,74,.92)';
          ctx.lineWidth = 17 - fr; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(fc[0], -18);
          ctx.quadraticCurveTo(fc[0] + fc[1] * 150, ey - 66, ex, ey + 58); ctx.stroke();
          ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(74,222,128,.8)';
          for (var lf = 1; lf < 6; lf++) {
            var u = lf / 6, lx = fc[0] + fc[1] * (190 + fr * 34) * u * u + fc[1] * 60 * u;
            var ly = -18 + (ey + 76) * u * u;
            ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + fc[1] * 22, ly + 30); ctx.stroke();
          }
        }
        circ(fc[0] + fc[1] * 34, 26, 19, '#6b4a2a'); circ(fc[0] + fc[1] * 66, 40, 16, '#7a4a21');
      });
    })();
    // particles + floating text
    fx.parts = fx.parts.filter(function (p) { return p.life < p.max; });
    fx.parts.forEach(function (p) {
      p.life++; p.x += p.vx; p.y += p.vy; p.vy += p.g; p.rot += p.vr;
      var a = 1 - p.life / p.max; ctx.globalAlpha = Math.max(0, a);
      if (p.type === 'coin') drawCoin(p.x, p.y, p.size, p.rot * 3);
      else if (p.type === 'confetti') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
      else if (p.type === 'puff') circ(p.x, p.y, p.size * (0.6 + p.life / p.max), 'rgba(255,247,237,.75)');
      else if (p.type === 'heart') drawHeart(p.x, p.y, p.size * 0.8, '#e33e5a');
      else drawStar(p.x, p.y, p.size, p.col, p.rot);
      ctx.globalAlpha = 1;
    });
    fx.floats = fx.floats.filter(function (f) { var k = f.life < 95; if (!k) __tlF9.release(f.tlId); return k; });
    fx.floats.forEach(function (f) {
      f.life++; f.y -= 1.15;
      __tlF9.update(f.tlId, canvas, canvas.width, canvas.height, f.x, f.y, Math.max(140, f.text.length * 26), 54);
      ctx.globalAlpha = Math.max(0, 1 - f.life / 95) * __tlF9.fade();
      ctx.font = '900 40px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(8,47,73,.85)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); ctx.globalAlpha = 1;
    });
    requestAnimationFrame(function () { drawScene(Date.now()); });
  }
  requestAnimationFrame(function () { drawScene(Date.now()); });

  // ------------------------------------------------------------ loop
  setInterval(function () {
    if (!TikLive.isConnected()) return; // disconnect: freeze the hero, queue holds
    var now = Date.now();
    // depth: periodic crab raid, hazard expiry, mode expiry
    if (state.phase === 'playing' && state.chests.length >= 4 && now >= D.nextCrabAt &&
        now >= D.hazardUntil && now - D.lastCrabAt >= 20000) startCrabRaid(null);
    if (D.shoo && now >= D.hazardUntil) {
      D.shoo = null; D.crabWins++;
      if (!sweepNonTokenChest('🦀 The crabs win — they drag away'))
        feed.push({ viewer: null, text: '🦀 The crabs find nothing they can steal — the token chest is untouchable!' });
      openMapComeback('The crabs knocked the hunt back');
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    renderDepth();
    if (state.phase === 'celebration') {
      if (now >= state.celebrationEndsAt) startRound();
      return;
    }
    // Ambient spawns keep the beach populated even without gifts.
    if (now - state.lastAmbientAt >= SETTINGS.ambientIntervalMs) {
      state.lastAmbientAt = now;
      var npc = TikLive.viewerFrom(npcNames[npcIdx % npcNames.length] + ' 🏝️');
      npcIdx++;
      spawnChest({ viewer: npc, countsForToken: false });
    }
    if (now >= state.nextOpenAt) openNextChest();
    renderHud();
  }, 250);

  // ------------------------------------------------------------ boot
  (function restore() {
    var saved = store.load(60 * 60 * 1000);
    if (!saved) return;
    state.round = Number(saved.round) || 1;
    state.roundsCompleted = Number(saved.roundsCompleted) || 0;
    state.openedThisRound = Number(saved.openedThisRound) || 0;
    state.lastTokenFinder = saved.lastTokenFinder || null;
    state.finders = saved.finders || {};
    state.coinsEarned = Number(saved.coinsEarned) || 0;
  })();
  state.lastAmbientAt = Date.now();
  state.tokenNumber = resolveTokenNumber();
  renderHud(); renderDepth();
  feed.push({ viewer: null, text: '🏝️ Round #' + state.round + ' — gifts and likes add chests, one hides the Golden Token!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'let us find the token!' }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 10 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 199 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ruby', photoUrl: '' }, coins: 999 }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Noah', photoUrl: '' }, count: 50 }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'OPEN Ruby' }, delayMs: 800 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'OPEN Zoe' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Ivy', photoUrl: '' }, count: 30 }, delayMs: 800 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId, phase: state.phase, round: state.round,
        chests: state.chests.length, pendingSpawns: state.pendingSpawns.length,
        openedThisRound: state.openedThisRound,
        roundsCompleted: state.roundsCompleted,
        tokenFinder: state.tokenFinder, lastTokenFinder: state.lastTokenFinder,
        tokenSpawned: state.tokenSpawned, tokenFound: state.tokenFound,
        coinsEarned: state.coinsEarned,
        finders: Object.keys(state.finders).map(function (n) { return { name: n, wins: state.finders[n] }; }),
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows,
        chestVotes: state.chests.map(function (c) { return { owner: c.owner.name, votes: c.votes, gold: c.gold }; }),
        tide: D.tide, digs: D.digs, floods: D.floods,
        floodActive: Date.now() < D.floodUntil, lastHint: D.lastHint,
        huntVotes: D.huntVotes, lootVotes: D.lootVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        crabRaids: D.crabRaids, crabActive: Date.now() < D.hazardUntil,
        crabInMs: Math.max(0, D.nextCrabAt - Date.now()),
        shoo: D.shoo ? D.shoo.count : 0, shooWins: D.shooWins, crabWins: D.crabWins,
        emptyStreak: D.emptyStreak,
        map: D.map ? D.map.count : null, mapSaves: D.mapSaves, mapUsed: D.mapUsed,
        pearlsPending: D.pearlsPending, pearlsClaimed: D.pearlsClaimed, bankedGolden: D.bankedGolden,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topCrabCaller: (function () { var t = topOf(D.crabCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      state.chests.forEach(function (c) { if (c.el.parentNode) c.el.parentNode.removeChild(c.el); });
      state.chests = [];
      state.pendingSpawns = [];
      state.viewerSpawnCount = 0;
      state.totalSpawnedThisRound = 0;
      state.tokenSpawned = false;
      state.tokenFound = false;
      state.needTokenNextSpawn = false;
      state.tokenNumber = resolveTokenNumber();
      state.openedThisRound = 0;
      state.roundsCompleted = 0;
      state.round = 1;
      state.tokenFinder = null;
      state.lastTokenFinder = null;
      state.finders = {};
      state.coinsEarned = 0;
      state.totalLikes = 0;
      state.totalGifts = 0;
      state.totalComments = 0;
      state.totalShares = 0;
      state.totalFollows = 0;
      state.likeAcc = 0;
      state.votedThisRound = {};
      state.capNoted = false;
      state.opening = false;
      state.phase = 'playing';
      state.nextOpenAt = Date.now() + SETTINGS.openIntervalMs;
      state.lastAmbientAt = Date.now();
      celebrateEl.classList.add('hidden'); fx.reveal = null; fx.openingId = 0;
      resetDepthAll();
      store.clear();
      renderHud(); renderDepth();
    }
  });
})();
