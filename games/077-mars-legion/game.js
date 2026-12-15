/* PASS-9/10: canvas floats -> TikLive.floats registry (claim w/ text, same-text merge skip+label xN, fadeFactor alpha under recap). */
(function(){if(window.__tlF9)return;function api(){return window.TikLive&&TikLive.floats;}
function rect(el,W,H,cx,cy,w,h){var sx=1080/(W||1080),sy=sx,ox=0,oy=0;try{if(el&&api()){var r=api().fromClientRect(el.getBoundingClientRect());sx=r.w/(W||r.w);sy=r.h/(H||r.h);ox=r.x;oy=r.y;}}catch(e){}return{x:ox+(cx-w/2)*sx,y:oy+(cy-h/2)*sy,w:w*sx,h:h*sy,sx:sx,sy:sy};}
window.__tlF9={recap:function(){try{return !!(api()&&api().recapUp());}catch(e){return false;}},
claim:function(el,W,H,cx,cy,w,h,src,text){if(this.recap()||!api())return null;var r=rect(el,W,H,cx,cy,w,h);var c=api().claim(r.x,r.y,r.w,r.h,{ttl:2400,source:src||'canvas',text:text||null});return{id:c.id,dx:(c.x-r.x)/r.sx,dy:(c.y-r.y)/r.sy,merged:!!c.merged,count:c.count||1};},fade:function(){try{return api()&&api().fadeFactor?api().fadeFactor():1;}catch(e){return 1;}},
update:function(id,el,W,H,cx,cy,w,h){if(!id||!api())return;api().update(id,rect(el,W,H,cx,cy,w,h));},
release:function(id){if(id&&api())api().release(id);}};})();
/* Mars Legion — crowd runner on Mars: chat votes 1/2 at every gate (voting
   enlists you as a named soldier), gifts drop reinforcements / shields /
   orbital strikes, and a Titan Walker waits at the end of every level. */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  // Every value below is a suggested default (not stated on the source
  // page) and is editable here.
  var SETTINGS = {
    gameId: '077-mars-legion',
    voteKeywords: ['1', '2'],     // vote AND enlist (suggested default)
    joinKeywords: ['join', 'me'], // enlist without voting (suggested)
    autoEnlistOnVote: true,       // toggle: vote also enlists the voter
    startingSoldiers: 10,         // AI legion so the scene is never static
    runMs: 1200,                  // TEST-SHORTENED run between gates
                                  // (real stream: 20000)
    voteMs: 2800,                 // TEST-SHORTENED vote window
                                  // (real stream: 8000, suggested)
    ceremonyMs: 14000,            // win/lose ceremony length
    gatesBase: 2,                 // gates on level 1; +1 every 2 levels
    gatesMax: 5,
    campaignLevels: 5,            // level count before "campaign complete"
    // Gate pairs cycle in order. gain = soldiers added, loss = hazard
    // casualties (blocked by a shield wall / cleared hazard).
    gatePairs: [
      [{ label: 'Recruit Camp', icon: '⛺', gain: 6, loss: 4, hazard: 'minefield 💣' },
       { label: 'Shield Depot', icon: '🛡️', gain: 2, loss: 0, shield: true }],
      [{ label: 'Supply Drop', icon: '📦', gain: 5, loss: 2, hazard: 'dust storm 🌪️' },
       { label: 'Armoury', icon: '🔫', gain: 3, loss: 0, shield: true }],
      [{ label: 'Cryo Pods', icon: '🧊', gain: 8, loss: 5, hazard: 'lava crack 🌋' },
       { label: 'Med Bay', icon: '✚', gain: 4, loss: 1, hazard: 'falling rocks 🪨' }]
    ],
    tieBreak: 'earlierFirstVote', // 'earlierFirstVote' | 'coinFlip'
    likesPerBonusSoldier: 100,    // every 100 likes = +1 bonus soldier
    // Gift mapping (suggested defaults). Medium and large each had two
    // suggested jobs; pick one here, flip the setting for the other.
    smallGiftSoldiers: 2,         // small: pod reinforcements (range 1-3)
    mediumGiftMode: 'soldiers',   // 'soldiers' (+5) | 'shield' (shield wall)
    mediumGiftSoldiers: 5,
    largeGiftMode: 'strike',      // 'strike' (orbital strike on Titan) |
                                  // 'clearHazard' (negates next hazard)
    orbitalStrikeDamage: 30,
    shareSoldiers: 2,             // share: +2 soldiers
    followGoldVisor: true,        // follow: gold-visor soldier
    bossHpBase: 75,               // Titan Walker HP on level 1
    bossHpPerLevel: 35,           // +HP each level (tougher boss)
    soldierDps: 0.5,              // boss damage per soldier per second
    bossAttackMs: 1700,           // Titan stomp cadence in the arena
    bossAttackKills: 2,           // soldiers lost per stomp (shield blocks)
    maxSoldiersShown: 20,         // name chips shown; rest = "+N more"
    giftQueueGapMs: 300,          // gift effects queue at this spacing
    leaderboardRows: 5,
    saveIntervalMs: 30000
  };

  // ------------------------------------------------------------ state
  var state = freshState();
  /* pass14: host goal target (config 0/unset = original default) */
  var goalDefault14 = SETTINGS.bossHpBase;
  function refreshGoal14() { var v = (window.TikLive && typeof TikLive.goalTarget === 'function') ? TikLive.goalTarget(goalDefault14) : goalDefault14;
    SETTINGS.bossHpBase = (isFinite(v) && v > 0) ? Math.max(1, Math.round(v)) : goalDefault14; }
  refreshGoal14();
  function freshState() {
    return {
      phase: 'run',             // run -> vote -> run/vote... -> boss -> ceremony
      level: 1, gateIndex: 1, gatesTotal: SETTINGS.gatesBase,
      soldiers: [],             // {name, viewer, gate, gold, bot}
      enlisted: {},             // viewer name -> true
      contributions: {},        // viewer name -> {viewer, points}
      gatePair: null, votes: { '1': [], '2': [] },
      votedThisGate: {}, firstVoteAt: { '1': 0, '2': 0 }, winnerGate: 0,
      shield: false, hazardCleared: false,
      bossHp: SETTINGS.bossHpBase, bossMax: SETTINGS.bossHpBase,
      nextBossAttackAt: 0, bossAttacks: 0,
      phaseEndsAt: 0, morale: 0, likeRemainder: 0,
      titansDown: 0, levelsCleared: 0, wipes: 0, campaignWins: 0,
      ceremony: null, lastGateResult: null, lastStrike: null,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0, totalVotes: 0,
      cooldowns: TikLive.createCooldowns()
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var bossBar = TikLive.progressBar('🦾 TITAN WALKER');
  var giftQueue = TikLive.createQueue({ minGapMs: SETTINGS.giftQueueGapMs });
  var $ = function (id) { return document.getElementById(id); };
  $('ml-feed').appendChild(feed.root);
  $('ml-leaderboard').appendChild(board.root);
  $('ml-bossbar').appendChild(bossBar.root);

  // ------------------------------------------------------------ helpers
  function setMoment(t) { $('ml-moment').textContent = t; }
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }
  function credit(viewer, points) {
    if (!viewer || !viewer.name) return;
    var c = state.contributions[viewer.name];
    if (!c) c = state.contributions[viewer.name] = { viewer: viewer, points: 0 };
    c.viewer = viewer;
    c.points += points;
  }
  function topReinforcers() {
    return Object.keys(state.contributions).map(function (n) {
      return { name: n, viewer: state.contributions[n].viewer,
        points: state.contributions[n].points };
    }).sort(function (a, b) { return b.points - a.points; });
  }
  function burst(emoji) {
    var fx = $('ml-fx');
    for (var i = 0; i < 6; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'ml-burst';
          s.textContent = [emoji, '✨', '🔴'][i % 3];
          s.style.left = (10 + Math.random() * 80) + '%';
          s.style.top = (8 + Math.random() * 36) + '%';
          s.style.fontSize = (42 + Math.random() * 38) + 'px';
          fx.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1500);
        }, i * 120);
      })(i);
    }
  }
  function strikeFx() {
    var s = document.createElement('span');
    s.className = 'ml-strike';
    s.textContent = '☄️';
    s.style.left = (38 + Math.random() * 24) + '%';
    s.style.top = '6%';
    $('ml-fx').appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 950);
    burst('💥');
  }

  // ------------------------------------------------------------ soldiers
  function addSoldiers(n, gate, bot) {
    for (var i = 0; i < n; i++) {
      state.soldiers.push({ name: null, viewer: null, gate: gate || 0,
        gold: false, bot: !!bot });
    }
  }
  function enlist(viewer, gate, gold) {
    var name = viewer.name;
    if (state.enlisted[name]) {
      // Already in: a gold-visor follow still upgrades the helmet.
      if (gold) {
        for (var i = 0; i < state.soldiers.length; i++) {
          if (state.soldiers[i].name === name) state.soldiers[i].gold = true;
        }
      }
      return false;
    }
    state.enlisted[name] = true;
    state.soldiers.push({ name: name, viewer: viewer, gate: gate || 0,
      gold: !!gold, bot: false });
    credit(viewer, 1);
    return true;
  }
  // Casualties hit anonymous reinforcements first, named viewers last.
  function loseSoldiers(n) {
    var lost = 0, namedLost = [];
    while (lost < n && state.soldiers.length) {
      var idx = -1;
      for (var i = state.soldiers.length - 1; i >= 0; i--) {
        if (!state.soldiers[i].name) { idx = i; break; }
      }
      if (idx === -1) idx = state.soldiers.length - 1;
      var s = state.soldiers.splice(idx, 1)[0];
      if (s.name) { delete state.enlisted[s.name]; namedLost.push(s.name); }
      lost++;
    }
    return { lost: lost, namedLost: namedLost };
  }

  // ------------------------------------------------------------ level flow
  function gatesForLevel(level) {
    return Math.min(SETTINGS.gatesMax,
      SETTINGS.gatesBase + Math.floor((level - 1) / 2));
  }
  function pairFor(level, gate) {
    var pairs = SETTINGS.gatePairs;
    return pairs[(level - 1 + gate - 1) % pairs.length];
  }
  function setupLevel(level, keepSoldiers) {
    refreshGoal14(); /*pass14 goal*/
    if (typeof D !== 'undefined' && D) { // depth: RALLY re-arms each level
      D.rally = null; D.rallyTarget = null; D.rallyUsed = false;
      D.levelBase = {}; // rally race counts points earned this level
      for (var bn in state.contributions) D.levelBase[bn] = state.contributions[bn].points;
    }
    state.level = level;
    state.gateIndex = 1;
    state.gatesTotal = gatesForLevel(level);
    state.gatePair = pairFor(level, 1);
    state.votes = { '1': [], '2': [] };
    state.votedThisGate = {};
    state.firstVoteAt = { '1': 0, '2': 0 };
    state.winnerGate = 0;
    state.shield = false;
    state.hazardCleared = false;
    state.bossMax = SETTINGS.bossHpBase + (level - 1) * SETTINGS.bossHpPerLevel;
    state.bossHp = state.bossMax;
    state.bossAttacks = 0;
    if (!keepSoldiers) {
      state.soldiers = [];
      state.enlisted = {};
      addSoldiers(SETTINGS.startingSoldiers, 0, true);
    } else if (!state.soldiers.length) {
      addSoldiers(SETTINGS.startingSoldiers, 0, true);
    }
    state.phase = 'run';
    state.phaseEndsAt = Date.now() + SETTINGS.runMs;
    $('ml-ceremony').classList.add('hidden');
    $('ml-boss').classList.add('hidden');
    setMoment('🔴 Level ' + level + ' — the legion marches! Gate 1/' +
      state.gatesTotal + ' ahead: TYPE 1 or 2 TO VOTE — YOU JOIN THE LEGION!');
    renderAll();
  }
  function startVote() {
    state.phase = 'vote';
    state.votes = { '1': [], '2': [] };
    state.votedThisGate = {};
    state.firstVoteAt = { '1': 0, '2': 0 };
    state.winnerGate = 0;
    state.phaseEndsAt = Date.now() + SETTINGS.voteMs;
    setMoment('🚪 GATE ' + state.gateIndex + '/' + state.gatesTotal +
      ' — TYPE 1 or 2 TO VOTE — YOU JOIN THE LEGION!');
    feed.push({ viewer: null, text: '🚪 Gate ' + state.gateIndex +
      ' open for votes: 1 = ' + state.gatePair[0].label +
      ', 2 = ' + state.gatePair[1].label });
    TikLive.audio.beep(880, 140);
    renderAll();
  }
  function resolveGate() {
    var v1 = state.votes['1'].length, v2 = state.votes['2'].length;
    var winner;
    if (v1 === 0 && v2 === 0) {
      winner = Math.random() < 0.5 ? 1 : 2; // empty room: random gate
    } else if (v1 !== v2) {
      winner = v1 > v2 ? 1 : 2;
    } else if (SETTINGS.tieBreak === 'coinFlip') {
      winner = Math.random() < 0.5 ? 1 : 2;
    } else {
      winner = state.firstVoteAt['1'] <= state.firstVoteAt['2'] ? 1 : 2;
    }
    state.winnerGate = winner;
    var gate = state.gatePair[winner - 1];
    var gained = gate.gain || 0;
    var lost = 0, blocked = '';
    if (gained) addSoldiers(gained, winner, false);
    if (gate.shield) state.shield = true;
    if (gate.loss) {
      if (state.shield) { state.shield = false; blocked = ' — shield wall blocked it! 🛡️'; }
      else if (state.hazardCleared) { state.hazardCleared = false; blocked = ' — hazard was cleared! ☄️'; }
      else lost = loseSoldiers(gate.loss).lost;
    }
    state.lastGateResult = { gate: state.gateIndex, winner: winner,
      label: gate.label, votes1: v1, votes2: v2, gained: gained, lost: lost };
    feed.push({ viewer: null, text: '🚪 Gate ' + winner + ' (' + gate.label +
      ') wins ' + v1 + '–' + v2 + ': +' + gained + ' soldiers' +
      (lost ? ', −' + lost + ' to the ' + gate.hazard : '') + blocked });
    setMoment('🚪 Gate ' + winner + ' opens — ' + gate.icon + ' ' + gate.label +
      '! +' + gained + ' soldiers' +
      (lost ? ', −' + lost + ' lost to the ' + gate.hazard : blocked) +
      (gate.shield ? ' Shield wall up! 🛡️' : ''));
    TikLive.audio.fanfare();
    burst(gate.icon);
    renderAll(); save();
    if (!state.soldiers.length) { endLevel(false, 'gate'); return; }
    if (state.gateIndex < state.gatesTotal) {
      state.gateIndex++;
      state.gatePair = pairFor(state.level, state.gateIndex);
      state.phase = 'run';
      state.phaseEndsAt = Date.now() + SETTINGS.runMs;
    } else {
      startBoss();
    }
    renderAll();
  }
  function startBoss() {
    state.phase = 'boss';
    state.phaseEndsAt = 0;
    state.nextBossAttackAt = Date.now() + SETTINGS.bossAttackMs;
    $('ml-boss').classList.remove('hidden');
    setMoment('🦾 TITAN WALKER! ' + state.soldiers.length +
      ' soldiers chip its armour — gifts drop reinforcements, large = orbital strike!');
    feed.push({ viewer: null, text: '🦾 Titan Walker arena — ' +
      Math.ceil(state.bossHp) + ' HP vs ' + state.soldiers.length + ' soldiers!' });
    TikLive.audio.thud();
    burst('🦾');
    renderAll();
  }
  function endLevel(won, why) {
    if (state.phase === 'ceremony') return;
    state.phase = 'ceremony';
    state.phaseEndsAt = Date.now() + SETTINGS.ceremonyMs;
    var campaignDone = false;
    if (won) {
      state.titansDown++;
      state.levelsCleared++;
      if (state.level >= SETTINGS.campaignLevels) {
        state.campaignWins++;
        campaignDone = true;
      }
    } else {
      state.wipes++;
    }
    var top3 = topReinforcers().slice(0, 3);
    state.ceremony = { won: won, level: state.level, why: why,
      campaignDone: campaignDone, soldiersLeft: state.soldiers.length,
      bossHpLeft: Math.max(0, Math.ceil(state.bossHp)),
      top3: top3.map(function (t) { return { name: t.name, points: t.points }; }) };
    $('ml-ceremony-emoji').textContent = won ? '🏆🚀🔴' : '💀🔴🪖';
    $('ml-ceremony-title').textContent = campaignDone
      ? '🏆 CAMPAIGN COMPLETE!'
      : won ? '🏆 TITAN DOWN — LEVEL ' + state.level + ' CLEARED!'
            : '💀 LEGION WIPED ON LEVEL ' + state.level;
    $('ml-ceremony-sub').textContent = won
      ? '🦾 The Titan Walker falls with ' + state.soldiers.length +
        ' soldiers standing! ' + (campaignDone
          ? 'The Mars campaign is won — a fresh campaign starts soon.'
          : 'Level ' + (state.level + 1) + ' is harder: more gates, tougher Titan.')
      : 'The legion fell ' + (why === 'gate' ? 'at the gates' : 'to the Titan Walker') +
        ' with the boss at ' + Math.max(0, Math.ceil(state.bossHp)) +
        ' HP. Score tally kept — restarting at level 1. Type 1/2 or JOIN to enlist!';
    var medals = ['🥇', '🥈', '🥉'];
    $('ml-ceremony-stand').innerHTML = top3.map(function (p, i) {
      return '<div class="ml-stand' + (i === 0 ? ' first' : '') + '">' +
        '<span class="ml-stand-medal">' + medals[i] + '</span>' +
        TikLive.avatarHTML(p.viewer, 64) +
        '<span class="ml-stand-name">' + TikLive.escapeHtml(p.name) + '</span>' +
        '<span class="ml-stand-pts">🎖️ ' + TikLive.fmtNum(p.points) + ' pts</span></div>';
    }).join('');
    $('ml-ceremony').classList.remove('hidden');
    setMoment(won ? '🏆 Titan down! Top reinforcers crowned!'
                  : '💀 Legion wiped — sad trombone. Restarting at level 1.');
    feed.push({ viewer: top3.length ? top3[0].viewer : null,
      text: won ? '🏆 top reinforcer as the Titan falls!'
                : '🎖️ top reinforcer of the fallen legion' });
    if (won) { TikLive.audio.fanfare(); burst('🏆'); }
    else TikLive.audio.sad();
    renderAll(); save();
  }
  function nextLevel() {
    var c = state.ceremony;
    if (c && c.won && !c.campaignDone) {
      feed.push({ viewer: null, text: '🚀 Level ' + (state.level + 1) +
        ' — the legion marches on with ' + state.soldiers.length + ' soldiers!' });
      setupLevel(state.level + 1, true);
    } else {
      feed.push({ viewer: null, text: '🔴 New campaign — level 1, fresh AI legion. Type 1/2 or JOIN!' });
      setupLevel(1, false);
    }
  }

  // ------------------------------------------------------------ rendering
  function gateCardHtml(num) {
    var g = state.gatePair[num - 1];
    var votes = state.votes[String(num)].length;
    var total = state.votes['1'].length + state.votes['2'].length;
    var pct = total ? Math.round((votes / total) * 100) : 50;
    var effect = '+' + (g.gain || 0) + ' soldiers' +
      (g.loss ? ' · −' + g.loss + ' ' + g.hazard : '') +
      (g.shield ? ' · shield wall 🛡️' : '');
    return '<div class="ml-gate-num">' + num + '</div>' +
      '<div class="ml-gate-label">' + g.icon + ' ' + TikLive.escapeHtml(g.label) + '</div>' +
      '<div class="ml-gate-effect">' + TikLive.escapeHtml(effect) + '</div>' +
      '<div class="ml-gate-votes">🗳️ ' + votes + ' votes · ' + pct + '%</div>';
  }
  function renderHud() {
    var now = Date.now();
    $('ml-soldiers').textContent = TikLive.fmtNum(state.soldiers.length) +
      (state.shield ? ' 🛡️' : '');
    $('ml-level').textContent = state.level + ' · 🚪' +
      Math.min(state.gateIndex, state.gatesTotal) + '/' + state.gatesTotal;
    $('ml-morale').textContent = TikLive.fmtNum(state.morale);
    $('ml-score').textContent = state.titansDown;
    bossBar.set(Math.max(0, Math.ceil(state.bossHp)), state.bossMax);
    bossBar.setLabel('🦾 TITAN WALKER — ' + Math.max(0, Math.ceil(state.bossHp)) +
      ' / ' + state.bossMax + ' HP' +
      (state.phase === 'boss' ? ' · ' + state.soldiers.length + ' soldiers firing!'
        : ' · waiting at the end of level ' + state.level));
    if (state.phase === 'vote') {
      $('ml-timer').textContent = fmtClock(state.phaseEndsAt - now);
      $('ml-next').innerHTML = '🚪 TYPE <b>1</b> or <b>2</b> TO VOTE — YOU JOIN THE LEGION! (' +
        fmtClock(state.phaseEndsAt - now) + ')';
    } else if (state.phase === 'run') {
      $('ml-timer').textContent = fmtClock(state.phaseEndsAt - now);
      $('ml-next').innerHTML = '🏃 Legion running — gate ' + state.gateIndex + '/' +
        state.gatesTotal + ' ahead. Comment <b>JOIN</b>/<b>ME</b> to enlist now!';
    } else if (state.phase === 'boss') {
      $('ml-timer').textContent = '🦾';
      $('ml-next').innerHTML = '🦾 TITAN WALKER — gifts = reinforcements, large = orbital strike ☄️!';
    } else {
      $('ml-timer').textContent = fmtClock(state.phaseEndsAt - now);
      $('ml-next').textContent = '🏆 Ceremony — next level in ' +
        fmtClock(state.phaseEndsAt - now) + '. Comment JOIN to enlist!';
    }
    $('ml-gate1').innerHTML = gateCardHtml(1);
    $('ml-gate2').innerHTML = gateCardHtml(2);
    $('ml-gate1').className = 'ml-gate' + (state.winnerGate === 1 ? ' winner' : '');
    $('ml-gate2').className = 'ml-gate' + (state.winnerGate === 2 ? ' winner' : '');
    var v1 = state.votes['1'].length, v2 = state.votes['2'].length;
    var total = v1 + v2;
    var p1 = total ? Math.round((v1 / total) * 100) : 50;
    $('ml-vote1').style.width = p1 + '%';
    $('ml-vote2').style.width = (100 - p1) + '%';
    $('ml-vote1').textContent = '1 · ' + p1 + '% (' + v1 + ')';
    $('ml-vote2').textContent = '2 · ' + (100 - p1) + '% (' + v2 + ')';
  }
  function renderLegion() {
    if (!state.soldiers.length) {
      $('ml-legion').innerHTML = '<div class="ml-empty">🪖 No soldiers standing — comment <b>JOIN</b> or vote <b>1</b>/<b>2</b> to enlist!</div>';
      return;
    }
    var named = state.soldiers.filter(function (s) { return s.name; });
    var anon = state.soldiers.filter(function (s) { return !s.name; });
    var shown = named.concat(anon).slice(0, SETTINGS.maxSoldiersShown);
    var html = shown.map(function (s) {
      var cls = 'ml-soldier' + (s.gate === 2 ? ' g2' : '') + (s.gold ? ' gold' : '');
      var head = s.viewer ? TikLive.avatarHTML(s.viewer, 42)
        : '<span class="ml-soldier-icon">🪖</span>';
      var label = s.name || (s.bot ? 'AI trooper' : 'reinforcement');
      return '<span class="' + cls + '">' + head +
        '<span class="ml-soldier-icon">' + (s.gold ? '👑' : '👨‍🚀') + '</span>' +
        '<span class="ml-soldier-name">' + TikLive.escapeHtml(label) + '</span></span>';
    }).join('');
    var extra = state.soldiers.length - shown.length;
    if (extra > 0) html += '<span class="ml-more">+' + extra + ' more 🪖</span>';
    $('ml-legion').innerHTML = html;
  }
  function renderLeaderboard() {
    board.render(topReinforcers().slice(0, SETTINGS.leaderboardRows).map(function (t) {
      return { name: t.name, photoUrl: t.viewer.photoUrl || '',
        value: t.points, color: TikLive.colorFor(t.name) };
    }));
  }
  function renderAll() { renderHud(); renderLegion(); renderLeaderboard(); }

  // ------------------------------------------------------------ persistence
  function save() {
    store.save({ level: state.level, titansDown: state.titansDown,
      levelsCleared: state.levelsCleared, wipes: state.wipes,
      campaignWins: state.campaignWins, soldiers: state.soldiers.length,
      bossHp: Math.ceil(state.bossHp) });
  }
  function restore() {
    var saved = store.load();
    if (!saved) return;
    state.titansDown = saved.titansDown || 0;
    state.levelsCleared = saved.levelsCleared || 0;
    state.wipes = saved.wipes || 0;
    state.campaignWins = saved.campaignWins || 0;
    // Level / soldier count / boss HP resume on the next setupLevel call
    // via these fields; a fresh page starts the saved level's march.
    state.level = saved.level || 1;
  }

  // ------------------------------------------------------------ gift effects
  function applyGift(ev) {
    var tier = TikLive.tier(ev.coins);
    var name = ev.viewer.name;
    enlist(ev.viewer, 0, false); // a paid gift always fields its sender
    if (tier === 'small') {
      addSoldiers(SETTINGS.smallGiftSoldiers, 0, false);
      credit(ev.viewer, 10);
      feed.push({ viewer: ev.viewer, text: '🪂 pod drop: +' +
        SETTINGS.smallGiftSoldiers + ' reinforcement soldiers!' });
      setMoment('🪂 ' + name + '\'s pods land — +' +
        SETTINGS.smallGiftSoldiers + ' soldiers join the legion!');
      TikLive.audio.pop(); burst('🪂');
    } else if (tier === 'medium') {
      credit(ev.viewer, 30);
      if (SETTINGS.mediumGiftMode === 'shield') {
        state.shield = true;
        feed.push({ viewer: ev.viewer, text: '🛡️ shield wall raised — next hazard/stomp blocked!' });
        setMoment('🛡️ ' + name + ' raises a shield wall over the legion!');
      } else {
        addSoldiers(SETTINGS.mediumGiftSoldiers, 0, false);
        feed.push({ viewer: ev.viewer, text: '🚀 +' +
          SETTINGS.mediumGiftSoldiers + ' soldiers drop in!' });
        setMoment('🚀 ' + name + ' sends +' + SETTINGS.mediumGiftSoldiers +
          ' soldiers — the legion swells to ' + state.soldiers.length + '!');
      }
      TikLive.audio.chaChing(); burst('🚀');
    } else {
      credit(ev.viewer, 80);
      if (SETTINGS.largeGiftMode === 'clearHazard') {
        state.hazardCleared = true;
        state.shield = true;
        feed.push({ viewer: ev.viewer, text: '☄️ hazard ahead cleared + shield wall up!' });
        setMoment('☄️ ' + name + ' clears the hazard ahead — safe passage!');
      } else {
        // Orbital strike hits the Titan wherever the legion is; pre-arena
        // it can cripple but not kill (the arena still has to be fought).
        var floor = state.phase === 'boss' ? 0 : 1;
        var before = state.bossHp;
        state.bossHp = Math.max(floor, state.bossHp - SETTINGS.orbitalStrikeDamage);
        state.lastStrike = { name: name, damage: Math.round(before - state.bossHp),
          bossHpAfter: Math.ceil(state.bossHp) };
        feed.push({ viewer: ev.viewer, text: '☄️ ORBITAL STRIKE −' +
          SETTINGS.orbitalStrikeDamage + ' Titan HP (now ' +
          Math.ceil(state.bossHp) + ')!' });
        setMoment('☄️ ' + name + ' calls an ORBITAL STRIKE — Titan at ' +
          Math.ceil(state.bossHp) + ' HP!');
      }
      TikLive.audio.fanfare(); strikeFx();
    }
    renderAll(); save();
    if (state.phase === 'boss' && state.bossHp <= 0 && state.soldiers.length) {
      endLevel(true, 'strike');
    }
  }


  /* ---- DEPTH PASS (bespoke mars-legion): ION CORE charge — IGNITE
     stokes the reactor (+6 ion, 5s per-viewer) and chat, likes,
     gifts, shares and follows also charge it; at 60-99 IGNITE claims
     the core for the claimer (+3 soldiers, +5 under MARCH, and -10
     Titan HP under BLAST), at 100 unspent it MELTS DOWN (-2 soldiers,
     never a wipe). BLAST vs MARCH doctrine vote, first to 3,
     switchable, 45s (blast: likes charge ion double + claim strikes
     the Titan; march: shares/follows charge ion double + claim drops
     5 soldiers). STORM hazard (3 distinct chat spotters, or periodic
     once 3+ legion crew stand) vs BRACE x3 distinct in 8s (+10 ion)
     or the dust storm scatters 3 soldiers (never a wipe). RALLY x3
     comeback: once a reinforcer trails the points leader by 50+,
     chat rallies for them (gold visor, +20 pts, +2 soldiers), once
     per level. A GOLDEN AEGIS POD to claim (AEGIS: +2 soldiers, gold
     visor + shield vs the next meltdown/storm) every 5 gifts. Legion
     XP ranks persisted in localStorage. All depth words exact-match
     (none collide with 1/2/JOIN/ME); depth is always live across
     run/vote/boss/ceremony; a new level re-arms RALLY only, crew and
     ion persist. ---- */
  var CREW_KEY = TikLive.roomKey('077-mars-legion-crew');
  var D = { ion: 0, ionClaims: 0, overflows: 0, overflowUntil: 0, meltdownLosses: 0,
    blastVotes: 0, marchVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, brace: null, braceWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, stormBy: {}, stormCalls: 0, stormSpotters: {}, stormLosses: 0,
    rally: null, rallyTarget: null, rallyWins: 0, rallyUsed: false, levelBase: {},
    goldenPending: 0, aegisClaims: 0, giftsSeen: 0, lastIgnite: null,
    shield: false, shieldedPenalties: 0,
    crew: {}, rankUps: 0, chargeAt: {}, igniteAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Recruit', 'Trooper', 'Corporal', 'Sergeant', 'Commander'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🎖️ ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the Mars Legion.' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null }; }
    return best;
  }
  function scatterSoldiers(n) { // depth penalties never wipe the legion
    var take = Math.min(n, Math.max(0, state.soldiers.length - 1));
    return take > 0 ? loseSoldiers(take).lost : 0;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    feed.push({ viewer: null, text: '✨ The golden aegis shields the legion from the ' + reason + ' — the ranks hold.' });
    renderDepth();
    return true;
  }
  function addIon(n) {
    if (n <= 0) return;
    if (D.ion + n >= 100) {
      D.ion = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      feed.push({ viewer: null, text: '🔋 The ion core hit 100 unspent — MELTDOWN in the reactor bay!' });
      if (!consumeShield('core meltdown')) {
        var lost = scatterSoldiers(2); D.meltdownLosses += lost;
        setMoment('💥 Core meltdown! -' + lost + ' soldiers scattered — claim IGNITE at 60-99!');
        feed.push({ viewer: null, text: '💥 Meltdown! -' + lost + ' soldiers scattered by the blast.' });
        TikLive.audio.sad(); burst('💥');
        renderAll(); save();
      }
    } else D.ion += n;
    renderDepth();
  }
  function checkRally() {
    if (typeof D === 'undefined' || !D) return;
    if (D.rally || D.rallyUsed) return;
    var earned = {};
    Object.keys(state.contributions).forEach(function (n) {
      var e = state.contributions[n].points - (D.levelBase[n] || 0);
      if (e > 0) earned[n] = e;
    });
    var names = Object.keys(earned);
    if (names.length < 2) return;
    var leader = null, trailer = null;
    names.forEach(function (n) {
      if (!leader || earned[n] > earned[leader]) leader = n;
      if (!trailer || earned[n] < earned[trailer]) trailer = n;
    });
    if (earned[leader] - earned[trailer] < 50) return;
    D.rally = { by: {}, count: 0 };
    D.rallyTarget = trailer;
    feed.push({ viewer: null, text: '📣 ' + trailer + ' trails ' + leader +
      ' in reinforcer points — chat: RALLY x3 to lift them up!' });
    renderDepth();
  }
  function startStorm(caller) {
    var now = Date.now();
    D.lastHazardAt = now; D.hazardUntil = now + 8000; D.hazards++;
    D.nextHazardAt = now + 60000;
    D.brace = { by: {}, count: 0 };
    D.stormBy = {}; D.stormCalls = 0;
    if (caller) D.stormSpotters[caller] = (D.stormSpotters[caller] || 0) + 1;
    setMoment('🌪️ DUST STORM rolling in — chat BRACE x3 in 8s!');
    feed.push({ viewer: null, text: '🌪️ A DUST STORM swallows the track' +
      (caller ? ' (spotted by ' + caller + ')' : '') + ' — chat: BRACE x3 in 8s or 3 soldiers scatter!' });
    TikLive.audio.thud(); burst('🌪️');
    renderDepth();
  }
  function resetDepthAll() {
    D.ion = 0; D.ionClaims = 0; D.overflows = 0; D.overflowUntil = 0; D.meltdownLosses = 0;
    D.blastVotes = 0; D.marchVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.brace = null;
    D.braceWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.stormBy = {}; D.stormCalls = 0; D.stormSpotters = {}; D.stormLosses = 0;
    D.rally = null; D.rallyTarget = null; D.rallyWins = 0; D.rallyUsed = false; D.levelBase = {};
    D.goldenPending = 0; D.aegisClaims = 0; D.giftsSeen = 0; D.lastIgnite = null;
    D.shield = false; D.shieldedPenalties = 0;
    D.crew = {}; D.rankUps = 0; D.chargeAt = {}; D.igniteAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { ion: document.getElementById('d-ion'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.ion, '💥 CORE MELTDOWN!', 'd-bad');
    else set(dEls.ion, D.ion >= 60 ? '🔋 IGNITE ' + D.ion + '!' : '🔋 ion ' + D.ion + '/60',
      D.ion >= 60 ? 'd-ready' : '');
    set(dEls.vote, '💥BLAST ' + D.blastVotes + '·🥾MARCH ' + D.marchVotes +
      (D.mode === 'blast' ? ' 💥' : D.mode === 'march' ? ' 🥾' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🌪️ BRACE ' + (D.brace ? D.brace.count : 0) + '/3', 'd-bad');
    else if (D.rally) set(dEls.context, '📣 RALLY ' + D.rally.count + '/3!', 'd-ready');
    else if (D.goldenPending > 0) set(dEls.context, '✨ AEGIS ×' + D.goldenPending + '!', 'd-ready');
    else if (D.stormCalls > 0) set(dEls.context, '🌪️ STORM ' + D.stormCalls + '/3', '');
    else if (D.shield) set(dEls.context, '✨ aegis shield up', 'd-ready');
    else set(dEls.context, '✨ aegis ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🎖️' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🎖️ Legion XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (word === 'IGNITE') {
      if (D.ion >= 60) {
        D.ion = 0; D.ionClaims++; awardXP(ev.viewer, 10);
        enlist(ev.viewer, 0, false);
        var drop = D.mode === 'march' ? 5 : 3;
        addSoldiers(drop, 0, false);
        credit(ev.viewer, 15);
        var dmg = 0;
        if (D.mode === 'blast') {
          var floor = state.phase === 'boss' ? 0 : 1;
          var before = state.bossHp;
          state.bossHp = Math.max(floor, state.bossHp - 10);
          dmg = Math.round(before - state.bossHp);
        }
        D.lastIgnite = { name: name, soldiers: drop, bossDamage: dmg, mode: D.mode };
        setMoment('🔋 IGNITE! ' + name + ' fires the ion core: +' + drop + ' soldiers' +
          (dmg ? ', -' + dmg + ' Titan HP!' : '!'));
        feed.push({ viewer: null, text: '🔋 IGNITE — ' + name +
          ' claims the ion core: +' + drop + ' soldiers' +
          (dmg ? ' and the blast scorches the Titan for ' + dmg + ' HP!' : '!') });
        TikLive.audio.chaChing(); burst('🔋');
        renderAll(); save();
        if (state.phase === 'boss' && state.bossHp <= 0 && state.soldiers.length) endLevel(true, 'boss');
      } else if (Date.now() - (D.igniteAt[name] || 0) >= 5000) {
        D.igniteAt[name] = Date.now();
        enlist(ev.viewer, 0, false);
        feed.push({ viewer: ev.viewer, text: '🔋 stokes the ion core — ion ' + (D.ion + 6) + '/60 (IGNITE claims at 60-99).' });
        addIon(6);
      }
    } else if (word === 'BLAST' || word === 'MARCH') {
      var side = word === 'BLAST' ? 'blast' : 'march';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'blast') D.blastVotes--; else if (prev === 'march') D.marchVotes--;
        D.voters[name] = side;
        if (side === 'blast') D.blastVotes++; else D.marchVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        enlist(ev.viewer, 0, false);
        feed.push({ viewer: ev.viewer, text: (side === 'blast' ? '💥 BLAST' : '🥾 MARCH') +
          ' doctrine — BLAST ' + D.blastVotes + ' · MARCH ' + D.marchVotes + ' (first to 3 sets doctrine).' });
        if (D.blastVotes >= 3 || D.marchVotes >= 3) {
          D.mode = D.blastVotes >= 3 ? 'blast' : 'march';
          D.modeUntil = Date.now() + 45000;
          D.blastVotes = 0; D.marchVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'blast'
            ? '💥 BLAST doctrine for 45s — likes charge ion double, IGNITE scorches the Titan!'
            : '🥾 MARCH doctrine for 45s — shares/follows charge ion double, IGNITE drops 5 soldiers!' });
          setMoment(D.mode === 'blast' ? '💥 BLAST doctrine — likes charge the core double!'
                                       : '🥾 MARCH doctrine — shares/follows charge double!');
        }
      }
    } else if (word === 'STORM') {
      if (Object.keys(D.crew).length < 3)
        feed.push({ viewer: ev.viewer, text: '🌪️ the horizon is clear — gather 3 legion crew first.' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🌪️ dust settles — no storm right now.' });
      else if (!D.stormBy[name]) {
        D.stormBy[name] = 1; D.stormCalls++;
        enlist(ev.viewer, 0, false);
        if (D.stormCalls >= 3) startStorm(name);
        else feed.push({ viewer: ev.viewer, text: '🌪️ storm spotted ' + D.stormCalls + '/3 — two more spotters bring it in!' });
      }
    } else if (word === 'BRACE') {
      if (Date.now() < D.hazardUntil && D.brace && !D.brace.by[name]) {
        D.brace.by[name] = 1; D.brace.count++;
        awardXP(ev.viewer, 5);
        enlist(ev.viewer, 0, false);
        if (D.brace.count >= 3) {
          D.hazardUntil = 0; D.brace = null; D.braceWins++;
          setMoment('🪖 Legion braced — the storm breaks on the shield line!');
          feed.push({ viewer: null, text: '🪖 BRACE — the legion locks shields, the storm passes, +10 ion.' });
          TikLive.audio.fanfare();
          addIon(10);
        } else feed.push({ viewer: ev.viewer, text: '🪖 BRACE ' + D.brace.count + '/3 — brace against the storm!' });
      }
    } else if (word === 'RALLY') {
      if (D.rally && !D.rally.by[name]) {
        D.rally.by[name] = 1; D.rally.count++;
        awardXP(ev.viewer, 10);
        enlist(ev.viewer, 0, false);
        if (D.rally.count >= 3) {
          var target = D.rallyTarget;
          D.rally = null; D.rallyTarget = null; D.rallyUsed = true; D.rallyWins++;
          var tc = state.contributions[target];
          enlist(tc ? tc.viewer : { name: target, photoUrl: '' }, 0, true);
          credit(tc ? tc.viewer : { name: target, photoUrl: '' }, 20);
          addSoldiers(2, 0, false);
          setMoment('📣 RALLY! ' + target + ' lifted up: gold visor, +20 pts, +2 soldiers!');
          feed.push({ viewer: null, text: '📣 RALLY — chat lifts trailing ' + target +
            ' with a gold visor, +20 pts and +2 soldiers!' });
          TikLive.audio.fanfare(); burst('📣');
          renderAll(); save();
        } else feed.push({ viewer: ev.viewer, text: '📣 RALLY ' + D.rally.count + '/3 — rally for ' + D.rallyTarget + '!' });
      }
    } else if (word === 'AEGIS') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.aegisClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        enlist(ev.viewer, 0, true);
        addSoldiers(2, 0, false);
        credit(ev.viewer, 10);
        feed.push({ viewer: null, text: '✨ ' + name + ' claims the GOLDEN AEGIS POD — gold visor, +2 soldiers, ' +
          'and its shield guards the legion from the next meltdown or storm.' });
        setMoment('✨ GOLDEN AEGIS! ' + name + ' takes the pod — shield up!');
        TikLive.audio.fanfare(); burst('✨');
        renderAll(); save();
      }
    }
    renderDepth();
  }
  renderDepth();
  // depth: periodic storm, hazard expiry, doctrine expiry, rally watch
  setInterval(function () {
    if (!TikLive.isConnected()) return;
    var now = Date.now();
    if (Object.keys(D.crew).length >= 3 &&
        now >= D.nextHazardAt && now >= D.hazardUntil && now - D.lastHazardAt >= 20000) startStorm(null);
    if (D.brace && now >= D.hazardUntil) {
      D.brace = null; D.hazardWins++;
      if (!consumeShield('dust storm')) {
        var lost = scatterSoldiers(3); D.stormLosses += lost;
        setMoment('🌪️ The storm scatters ' + lost + ' soldiers — BRACE x3 next time!');
        feed.push({ viewer: null, text: '🌪️ The dust storm tears through — ' + lost + ' soldiers scattered!' });
        TikLive.audio.sad(); burst('🌪️');
        renderAll();
      }
      save();
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkRally();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  TikLive.on('comment', function (ev) {
    state.totalComments++;
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (['IGNITE', 'BLAST', 'MARCH', 'STORM', 'BRACE', 'RALLY', 'AEGIS'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); renderAll(); return;
    }
    if (Date.now() - (D.chargeAt[ev.viewer.name] || 0) >= 5000) {
      D.chargeAt[ev.viewer.name] = Date.now(); awardXP(ev.viewer, 1); addIon(3); // depth: chat charges ion
    }
    var words = String(ev.text || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    var vote = words.indexOf('1') !== -1 ? '1' : words.indexOf('2') !== -1 ? '2' : null;
    var isJoin = SETTINGS.joinKeywords.some(function (k) { return words.indexOf(k) !== -1; });
    if (vote) {
      if (state.phase !== 'vote') {
        if (SETTINGS.autoEnlistOnVote && enlist(ev.viewer, Number(vote), false)) {
          feed.push({ viewer: ev.viewer, text: '🪖 enlisted — vote at the next gate!' });
          setMoment('🪖 ' + ev.viewer.name + ' joins the legion!');
          TikLive.audio.pop(); renderAll();
        } else {
          feed.push({ viewer: ev.viewer, text: '🗳️ no gate open — vote ' + vote + ' noted for the next one!' });
        }
        return;
      }
      if (state.votedThisGate[ev.viewer.name]) return; // one vote per gate
      state.votedThisGate[ev.viewer.name] = vote;
      state.votes[vote].push(ev.viewer.name);
      if (!state.firstVoteAt[vote]) state.firstVoteAt[vote] = Date.now();
      state.totalVotes++;
      var enlistedNow = SETTINGS.autoEnlistOnVote
        ? enlist(ev.viewer, Number(vote), false) : false;
      credit(ev.viewer, 2);
      feed.push({ viewer: ev.viewer, text: '🗳️ votes gate ' + vote +
        (enlistedNow ? ' and enlists as a soldier! 🪖' : '') });
      setMoment('🗳️ ' + ev.viewer.name + ' votes ' + vote + ' — ' +
        state.votes['1'].length + ' vs ' + state.votes['2'].length + '!');
      TikLive.audio.beep(vote === '1' ? 740 : 587, 110);
      renderAll();
      return;
    }
    if (isJoin) {
      if (state.enlisted[ev.viewer.name]) return; // repeat enlist = no-op
      enlist(ev.viewer, 0, false);
      feed.push({ viewer: ev.viewer, text: '🪖 enlisted in the Mars Legion!' });
      setMoment('🪖 ' + ev.viewer.name + ' joins the legion — ' +
        state.soldiers.length + ' soldiers strong!');
      TikLive.audio.pop(); burst('🪖');
      renderAll();
      return;
    }
    feed.push({ viewer: ev.viewer, text: state.enlisted[ev.viewer.name]
      ? '💬 marches with the legion…' : '💬 type 1/2 to vote + enlist, or JOIN! 🪖' });
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    addIon(Math.min(D.mode === 'blast' ? 20 : 10,
      Math.floor(n / 20) * (D.mode === 'blast' ? 2 : 1))); // depth: likes charge ion (BLAST doubles)
    state.totalLikes += n;
    state.morale += n;
    state.likeRemainder += n;
    var batches = Math.floor(state.likeRemainder / SETTINGS.likesPerBonusSoldier);
    if (batches > 0) {
      state.likeRemainder -= batches * SETTINGS.likesPerBonusSoldier;
      addSoldiers(batches, 0, false);
      credit(ev.viewer, 5 * batches);
      feed.push({ viewer: ev.viewer, text: '❤️ morale surge: +' + batches +
        ' bonus soldier' + (batches > 1 ? 's' : '') + '!' });
      setMoment('❤️ 100 likes — a bonus soldier drops in! Legion: ' +
        state.soldiers.length);
      TikLive.audio.pop(); burst('❤️');
    }
    renderAll();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    // depth: gifts charge ion, earn XP, drop golden aegis pods
    var dTier = TikLive.tier(ev.coins);
    if (dTier === 'large') { awardXP(ev.viewer, 20); addIon(14); }
    else if (dTier === 'medium') { awardXP(ev.viewer, 8); addIon(10); }
    else { awardXP(ev.viewer, 5); addIon(6); }
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0 && D.goldenPending < 3) {
      D.goldenPending++;
      feed.push({ viewer: null, text: '✨ Every 5th gift drops a GOLDEN AEGIS POD — first AEGIS takes it (+2 soldiers + shield).' });
    }
    renderDepth();
    setMoment('🎁 ' + ev.viewer.name + ' sends a ' + TikLive.tier(ev.coins) +
      ' gift to the legion!');
    giftQueue.push({ run: function () { applyGift(ev); } });
    renderHud();
  });
  TikLive.on('share', function (ev) {
    if (!state.cooldowns.check('share:' + ev.viewer.name, 10000)) return;
    state.totalShares++;
    awardXP(ev.viewer, 3); addIon(D.mode === 'march' ? 10 : 5); // depth: shares charge ion (MARCH doubles)
    enlist(ev.viewer, 0, false);
    addSoldiers(SETTINGS.shareSoldiers, 0, false);
    credit(ev.viewer, 10);
    feed.push({ viewer: ev.viewer, text: '🔁 shared — +' +
      SETTINGS.shareSoldiers + ' soldiers march in!' });
    setMoment('🔁 ' + ev.viewer.name + ' shares — +' +
      SETTINGS.shareSoldiers + ' soldiers!');
    TikLive.audio.pop(); burst('🔁');
    renderAll();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    awardXP(ev.viewer, 5); addIon(D.mode === 'march' ? 10 : 5); // depth: follows charge ion (MARCH doubles)
    var wasIn = !!state.enlisted[ev.viewer.name];
    enlist(ev.viewer, 0, SETTINGS.followGoldVisor);
    credit(ev.viewer, 10);
    feed.push({ viewer: ev.viewer, text: wasIn
      ? '➕ followed — gold visor fitted! 👑'
      : '➕ followed — gold-visor soldier spawns! 👑' });
    setMoment('👑 ' + ev.viewer.name + ' follows — gold visor on the march!');
    TikLive.audio.chaChing(); burst('👑');
    renderAll();
  });
  TikLive.on('join', function (ev) {
    state.totalJoins++;
    feed.push({ viewer: ev.viewer, text: '✨ arrived on Mars — TYPE 1 or 2 TO VOTE, YOU JOIN THE LEGION! 🪖' });
    burst('✨');
  });

  // ------------------------------------------------------------ loops
  var lastTick = Date.now();
  setInterval(function () {
    var now = Date.now();
    var dt = Math.min(500, now - lastTick);
    lastTick = now;
    if (!TikLive.isConnected()) { // disconnect: freeze timers, state persists
      if (state.phaseEndsAt) state.phaseEndsAt += dt;
      if (state.nextBossAttackAt) state.nextBossAttackAt += dt;
      return;
    }
    if (state.phase === 'run' && now >= state.phaseEndsAt) { startVote(); return; }
    if (state.phase === 'vote' && now >= state.phaseEndsAt) { resolveGate(); return; }
    if (state.phase === 'ceremony' && now >= state.phaseEndsAt) { nextLevel(); return; }
    if (state.phase === 'boss') {
      // Soldiers chip the Titan; the Titan stomps back on a cadence.
      state.bossHp -= state.soldiers.length * SETTINGS.soldierDps * (dt / 1000);
      if (state.bossHp <= 0) {
        state.bossHp = 0;
        if (state.soldiers.length) { endLevel(true, 'boss'); return; }
        endLevel(false, 'boss'); return;
      }
      if (now >= state.nextBossAttackAt) {
        state.nextBossAttackAt = now + SETTINGS.bossAttackMs;
        state.bossAttacks++;
        if (state.shield) {
          state.shield = false;
          feed.push({ viewer: null, text: '🦾 Titan stomps — shield wall absorbs it! 🛡️' });
          setMoment('🦾 Titan stomp blocked by the shield wall!');
          TikLive.audio.thud();
        } else {
          var res = loseSoldiers(SETTINGS.bossAttackKills);
          feed.push({ viewer: null, text: '🦾 Titan stomps — −' + res.lost +
            ' soldiers (' + state.soldiers.length + ' standing)' });
          setMoment('🦾 Titan stomp! ' + state.soldiers.length +
            ' soldiers left, Titan at ' + Math.ceil(state.bossHp) + ' HP!');
          TikLive.audio.thud(); burst('💥');
        }
        renderAll();
        if (!state.soldiers.length) { endLevel(false, 'boss'); return; }
      }
    }
    renderHud();
  }, 200);
  setInterval(function () { save(); }, SETTINGS.saveIntervalMs);


  // ------------------------------------------------------------ canvas art
  // Presentation only: reads state each frame, never mutates game state.
  var mlC = $('ml-canvas'), mlX = mlC.getContext('2d');
  var mlParts = [], mlPods = [], mlT0 = Date.now();
  var mlPrev = { phase: '', soldiers: 0, gifts: 0, votes: 0, bossHp: 9999, attacks: 0, morale: 0 };
  var mlStrikeAt = 0, mlShakeAt = 0;
  var ML_SKINS = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#ffdbac', '#a0663a'];
  var ML_HAIR = ['#241407', '#4a2c14', '#111827', '#7c4a21', '#d6d3d1', '#991b1b'];
  function mlHash(s) { var h = 7; s = String(s || 'trooper'); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function mlRR(x, y, w, h, r) { mlX.beginPath(); mlX.moveTo(x + r, y); mlX.arcTo(x + w, y, x + w, y + h, r); mlX.arcTo(x + w, y + h, x, y + h, r); mlX.arcTo(x, y + h, x, y, r); mlX.arcTo(x, y, x + w, y, r); mlX.closePath(); }
  function mlCirc(x, y, r, c) { mlX.fillStyle = c; mlX.beginPath(); mlX.arc(x, y, r, 0, 7); mlX.fill(); }
  function mlEll(x, y, rx, ry, c, rot) { mlX.fillStyle = c; mlX.beginPath(); mlX.ellipse(x, y, rx, ry, rot || 0, 0, 7); mlX.fill(); }
  function mlLine(x1, y1, x2, y2, c, w) { mlX.strokeStyle = c; mlX.lineWidth = w; mlX.lineCap = 'round'; mlX.beginPath(); mlX.moveTo(x1, y1); mlX.lineTo(x2, y2); mlX.stroke(); }
  function mlPoly(pts, c) { mlX.fillStyle = c; mlX.beginPath(); mlX.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) mlX.lineTo(pts[i][0], pts[i][1]); mlX.closePath(); mlX.fill(); }
  function mlSpawn(x, y, n, colors, spread, up, size, grav) {
    for (var i = 0; i < n; i++) mlParts.push({ x: x, y: y, vx: (Math.random() - 0.5) * spread, vy: -Math.random() * up - 14, life: 1, decay: 0.008 + Math.random() * 0.014, c: colors[i % colors.length], s: size * (0.5 + Math.random()), g: grav, rot: Math.random() * 7, vr: (Math.random() - 0.5) * 0.3, rect: Math.random() < 0.45 });
    if (mlParts.length > 460) mlParts.splice(0, mlParts.length - 460);
  }
  function mlDrawParts() {
    for (var i = mlParts.length - 1; i >= 0; i--) { var p = mlParts[i];
      p.x += p.vx / 60; p.y += p.vy / 60; p.vy += p.g / 60; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { mlParts.splice(i, 1); continue; }
      mlX.save(); mlX.globalAlpha = Math.min(1, p.life * 1.6); mlX.translate(p.x, p.y); mlX.rotate(p.rot); mlX.fillStyle = p.c;
      if (p.rect) mlX.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { mlX.beginPath(); mlX.arc(0, 0, p.s / 2, 0, 7); mlX.fill(); }
      mlX.restore(); }
    mlX.globalAlpha = 1;
  }
  function mlTag(x, y, name, gold, gate) {
    mlX.font = '900 21px system-ui, sans-serif';
    var label = (gold ? '👑 ' : '') + name;
    var w = Math.min(190, mlX.measureText(label).width + 46);
    mlX.fillStyle = 'rgba(67,20,7,.92)'; mlRR(x - w / 2, y - 17, w, 34, 17); mlX.fill();
    mlX.strokeStyle = gold ? '#fde68a' : gate === 2 ? '#facc15' : gate === 1 ? '#38bdf8' : 'rgba(255,255,255,.7)';
    mlX.lineWidth = 2.4; mlRR(x - w / 2, y - 17, w, 34, 17); mlX.stroke();
    TikLive.drawAvatar(mlX, { name: name }, x - w / 2 + 19, y, 12.5);
    mlX.fillStyle = '#fff'; mlX.textBaseline = 'middle';
    mlX.font = '900 21px system-ui, sans-serif'; mlX.textAlign = 'left';
    mlX.fillText(label, x - w / 2 + 37, y + 1);
    mlX.textAlign = 'center';
  }
  // Detailed astronaut soldier, front facing. (x,y) = feet.
  function mlSoldier(x, y, s, soldier, t, opts) {
    opts = opts || {};
    var name = soldier && soldier.name ? soldier.name : 'trooper' + (opts.seed || 0);
    var h = mlHash(name), skin = ML_SKINS[h % 6], hair = ML_HAIR[h % 6];
    var accent = soldier && soldier.gate === 2 ? '#eab308' : soldier && soldier.gate === 1 ? '#0284c7' : '#ea580c';
    var accent2 = soldier && soldier.gate === 2 ? '#fde047' : soldier && soldier.gate === 1 ? '#7dd3fc' : '#fdba74';
    var march = opts.cheer ? 0 : Math.sin(t * 7 + h % 9);
    var bob = opts.cheer ? -Math.abs(Math.sin(t * 5.2 + h)) * 11 * s : Math.abs(Math.cos(t * 7 + h % 9)) * -4 * s;
    var hipY = y - 58 * s + bob;
    mlEll(x, y + 5 * s, 42 * s, 8 * s, 'rgba(67,20,7,.38)');
    // backpack tanks peeking behind shoulders
    mlX.fillStyle = '#94a3b8'; mlRR(x - 40 * s, hipY - 66 * s, 17 * s, 58 * s, 8 * s); mlX.fill();
    mlRR(x + 23 * s, hipY - 66 * s, 17 * s, 58 * s, 8 * s); mlX.fill();
    mlCirc(x - 31 * s, hipY - 66 * s, 8 * s, '#cbd5e1'); mlCirc(x + 31 * s, hipY - 66 * s, 8 * s, '#cbd5e1');
    mlX.fillStyle = accent; mlRR(x - 40 * s, hipY - 34 * s, 17 * s, 9 * s, 4 * s); mlX.fill(); mlRR(x + 23 * s, hipY - 34 * s, 17 * s, 9 * s, 4 * s); mlX.fill();
    // legs + boots (marching swing)
    var sw = march * 13 * s;
    mlLine(x - 13 * s, hipY, x - 15 * s + sw, y - 10 * s + bob * 0.3, '#e2e8f0', 17 * s);
    mlLine(x + 13 * s, hipY, x + 15 * s - sw, y - 10 * s + bob * 0.3, '#cbd5e1', 17 * s);
    mlLine(x - 14 * s + sw * 0.6, hipY + 26 * s, x - 14 * s + sw * 0.6, hipY + 34 * s, accent, 18 * s);
    mlLine(x + 14 * s - sw * 0.6, hipY + 26 * s, x + 14 * s - sw * 0.6, hipY + 34 * s, accent, 18 * s);
    mlEll(x - 12 * s + sw, y - 5 * s + bob * 0.3, 15 * s, 7 * s, '#431407');
    mlEll(x + 18 * s - sw, y - 5 * s + bob * 0.3, 15 * s, 7 * s, '#431407');
    // torso suit + chest plate
    var tg = mlX.createLinearGradient(x - 30 * s, 0, x + 30 * s, 0);
    tg.addColorStop(0, '#f8fafc'); tg.addColorStop(0.55, '#e2e8f0'); tg.addColorStop(1, '#b6c2d2');
    mlX.fillStyle = tg; mlRR(x - 30 * s, hipY - 64 * s, 60 * s, 68 * s, 18 * s); mlX.fill();
    mlX.strokeStyle = 'rgba(67,20,7,.35)'; mlX.lineWidth = 2.4 * s; mlRR(x - 30 * s, hipY - 64 * s, 60 * s, 68 * s, 18 * s); mlX.stroke();
    mlX.fillStyle = accent; mlRR(x - 21 * s, hipY - 58 * s, 42 * s, 34 * s, 11 * s); mlX.fill();
    mlX.fillStyle = accent2; mlRR(x - 21 * s, hipY - 58 * s, 42 * s, 10 * s, 5 * s); mlX.fill();
    mlCirc(x - 11 * s, hipY - 36 * s, 4.6 * s, '#4ade80'); mlCirc(x, hipY - 36 * s, 4.6 * s, Math.sin(t * 6 + h) > 0 ? '#f87171' : '#991b1b'); mlCirc(x + 11 * s, hipY - 36 * s, 4.6 * s, '#38bdf8');
    mlX.fillStyle = '#1e293b'; mlRR(x - 15 * s, hipY - 29 * s, 30 * s, 7 * s, 3 * s); mlX.fill();
    mlX.fillStyle = '#334155'; mlRR(x - 30 * s, hipY - 8 * s, 60 * s, 11 * s, 5 * s); mlX.fill();
    mlCirc(x, hipY - 2 * s, 6 * s, '#fbbf24');
    var shY = hipY - 54 * s;
    if (opts.cheer) {
      var wv = Math.sin(t * 9 + h) * 8 * s;
      mlLine(x - 26 * s, shY, x - 52 * s, shY - 44 * s + wv, '#e2e8f0', 15 * s);
      mlLine(x + 26 * s, shY, x + 54 * s, shY - 48 * s - wv, '#e2e8f0', 15 * s);
      mlCirc(x - 53 * s, shY - 46 * s + wv, 10 * s, accent); mlCirc(x + 55 * s, shY - 50 * s - wv, 10 * s, accent);
      if (opts.trophy) {
        var tx = x + 62 * s, ty = shY - 82 * s - wv;
        mlX.fillStyle = '#fbbf24'; mlRR(tx - 24 * s, ty - 30 * s, 48 * s, 42 * s, 9 * s); mlX.fill();
        mlX.strokeStyle = '#d97706'; mlX.lineWidth = 7 * s;
        mlX.beginPath(); mlX.arc(tx - 29 * s, ty - 10 * s, 14 * s, 1.6, 4.9); mlX.stroke();
        mlX.beginPath(); mlX.arc(tx + 29 * s, ty - 10 * s, 14 * s, -1.7, 1.6); mlX.stroke();
        mlX.fillStyle = '#b45309'; mlRR(tx - 7 * s, ty + 12 * s, 14 * s, 20 * s, 4 * s); mlX.fill(); mlRR(tx - 21 * s, ty + 32 * s, 42 * s, 10 * s, 5 * s); mlX.fill();
        mlCirc(tx, ty - 9 * s, 9 * s, '#fef08a');
      }
    } else {
      var asw = march * 10 * s;
      mlLine(x - 26 * s, shY, x - 42 * s, shY + 34 * s + asw, '#e2e8f0', 15 * s);
      mlCirc(x - 43 * s, shY + 37 * s + asw, 10 * s, accent);
      // right arm holds blaster rifle angled up
      var hx = x + 40 * s, hy = shY + 30 * s - asw;
      mlLine(x + 26 * s, shY, hx, hy, '#dbe4ef', 15 * s);
      mlCirc(hx, hy, 10 * s, accent);
      mlX.save(); mlX.translate(hx, hy); mlX.rotate(-0.62);
      mlX.fillStyle = '#1e293b'; mlRR(-8 * s, -7 * s, 62 * s, 14 * s, 6 * s); mlX.fill();
      mlX.fillStyle = accent; mlRR(18 * s, -7 * s, 16 * s, 14 * s, 5 * s); mlX.fill();
      mlCirc(56 * s, 0, 5 * s, '#f87171');
      mlX.fillStyle = '#334155'; mlRR(2 * s, 6 * s, 12 * s, 18 * s, 4 * s); mlX.fill();
      mlX.restore();
      if (opts.firing && Math.sin(t * 11 + h) > 0.55) { // muzzle flash
        var mx = hx + 52 * s, my = hy - 38 * s;
        mlCirc(mx, my, 11 * s, 'rgba(253,224,71,.95)'); mlCirc(mx, my, 6 * s, '#fff7cc');
      }
    }
    // helmet + face
    var fY = hipY - 92 * s;
    mlCirc(x, fY, 34 * s, '#f1f5f9');
    mlX.strokeStyle = accent; mlX.lineWidth = 5 * s; mlX.beginPath(); mlX.arc(x, fY, 32 * s, 0, 7); mlX.stroke();
    var vg = mlX.createRadialGradient(x - 9 * s, fY - 10 * s, 4 * s, x, fY, 30 * s);
    if (soldier && soldier.gold) { vg.addColorStop(0, '#fef9c3'); vg.addColorStop(0.55, '#f59e0b'); vg.addColorStop(1, '#92400e'); }
    else { vg.addColorStop(0, '#e0f2fe'); vg.addColorStop(0.6, '#7dd3fc'); vg.addColorStop(1, '#0369a1'); }
    mlCirc(x, fY + 1 * s, 27 * s, '#000'); mlX.fillStyle = vg; mlX.beginPath(); mlX.arc(x, fY + 1 * s, 27 * s, 0, 7); mlX.fill();
    // face visible through visor (lighter when gold)
    mlX.save(); mlX.beginPath(); mlX.arc(x, fY + 1 * s, 27 * s, 0, 7); mlX.clip();
    mlX.globalAlpha = soldier && soldier.gold ? 0.55 : 0.92;
    mlCirc(x, fY + 4 * s, 21 * s, skin);
    mlEll(x, fY - 13 * s, 21 * s, 11 * s, hair);
    var blink = (t * 0.55 + h % 3) % 3.6 > 3.45;
    if (blink) { mlLine(x - 12 * s, fY + 1 * s, x - 4 * s, fY + 1 * s, '#1c0a00', 3 * s); mlLine(x + 4 * s, fY + 1 * s, x + 12 * s, fY + 1 * s, '#1c0a00', 3 * s); }
    else { mlCirc(x - 8 * s, fY, 3.4 * s, '#1c0a00'); mlCirc(x + 8 * s, fY, 3.4 * s, '#1c0a00');
      mlCirc(x - 6.9 * s, fY - 1.3 * s, 1.2 * s, '#fff'); mlCirc(x + 9.1 * s, fY - 1.3 * s, 1.2 * s, '#fff'); }
    mlX.strokeStyle = 'rgba(28,10,0,.7)'; mlX.lineWidth = 2.8 * s;
    mlX.beginPath(); mlX.moveTo(x - 13 * s, fY - 8 * s); mlX.lineTo(x - 4 * s, fY - 6 * s); mlX.stroke();
    mlX.beginPath(); mlX.moveTo(x + 13 * s, fY - 8 * s); mlX.lineTo(x + 4 * s, fY - 6 * s); mlX.stroke();
    mlEll(x, fY + 6 * s, 3 * s, 4.2 * s, 'rgba(180,100,60,.55)');
    mlX.strokeStyle = '#7c2d12'; mlX.lineWidth = 3.2 * s; mlX.beginPath();
    if (opts.cheer) mlX.arc(x, fY + 10 * s, 9 * s, 0.1, Math.PI - 0.1);
    else mlX.arc(x, fY + 9 * s, 8 * s, 0.3, Math.PI - 0.3);
    mlX.stroke();
    mlEll(x - 15 * s, fY + 9 * s, 6.4 * s, 4.2 * s, 'rgba(244,114,182,.5)');
    mlEll(x + 15 * s, fY + 9 * s, 6.4 * s, 4.2 * s, 'rgba(244,114,182,.5)');
    mlX.globalAlpha = 1;
    mlEll(x - 12 * s, fY - 14 * s, 13 * s, 6 * s, 'rgba(255,255,255,.65)', -0.6);
    mlX.restore();
    // antenna + lamp
    mlLine(x + 26 * s, fY - 22 * s, x + 38 * s, fY - 44 * s, '#64748b', 4 * s);
    mlCirc(x + 39 * s, fY - 46 * s, 5.5 * s, Math.sin(t * 5 + h) > 0 ? '#f87171' : '#7f1d1d');
    if (soldier && soldier.gold) { // crown
      mlPoly([[x - 17 * s, fY - 34 * s], [x - 17 * s, fY - 52 * s], [x - 6 * s, fY - 41 * s], [x, fY - 56 * s], [x + 7 * s, fY - 41 * s], [x + 17 * s, fY - 52 * s], [x + 17 * s, fY - 34 * s]], '#fbbf24');
      mlCirc(x, fY - 42 * s, 3.6 * s, '#dc2626');
    }
    if (opts.medal) {
      mlLine(x - 11 * s, hipY - 62 * s, x, hipY - 40 * s, '#dc2626', 6 * s);
      mlLine(x + 11 * s, hipY - 62 * s, x, hipY - 40 * s, '#2563eb', 6 * s);
      mlCirc(x, hipY - 33 * s, 13 * s, opts.medal); mlCirc(x, hipY - 33 * s, 9 * s, 'rgba(255,255,255,.45)');
      mlX.fillStyle = '#451a03'; mlX.font = '900 ' + Math.round(15 * s) + 'px system-ui, sans-serif';
      mlX.textAlign = 'center'; mlX.textBaseline = 'middle'; mlX.fillText(opts.medalN || '', x, hipY - 32 * s);
    }
    return fY - 40 * s;
  }
  // Titan Walker mech. (x,y)=ground under feet, s scale.
  function mlTitan(x, y, s, t, opts) {
    opts = opts || {};
    var dmg = opts.damage || 0; // 0 fresh .. 1 wrecked
    mlX.save(); mlX.translate(x, y);
    if (opts.fallen) { mlX.rotate(-1.12); mlX.translate(20 * s, 30 * s); }
    var stomp = opts.stomping ? Math.max(0, Math.sin(t * 3.7)) : 0;
    var sway = Math.sin(t * 1.5) * 4 * s;
    mlEll(0, 8 * s, 190 * s, 22 * s, 'rgba(67,20,7,.45)');
    // legs: hip -> knee -> foot, pistons
    [-1, 1].forEach(function (side) {
      var lift = side > 0 ? stomp * 52 * s : 0;
      var hipX = side * 62 * s + sway, hipY = -218 * s;
      var kneeX = side * 104 * s + sway, kneeY = -128 * s - lift * 0.5;
      var footX = side * 118 * s, footY = -14 * s - lift;
      mlLine(hipX, hipY, kneeX, kneeY, '#475569', 44 * s);
      mlLine(kneeX, kneeY, footX, footY, '#64748b', 36 * s);
      mlLine(hipX + side * 16 * s, hipY + 8 * s, kneeX + side * 10 * s, kneeY, '#cbd5e1', 9 * s);
      mlCirc(kneeX, kneeY, 27 * s, '#334155'); mlCirc(kneeX, kneeY, 15 * s, '#94a3b8'); mlCirc(kneeX, kneeY, 6 * s, '#f97316');
      mlCirc(hipX, hipY, 25 * s, '#334155');
      // shin armour + hazard stripes
      mlX.save(); mlX.translate((kneeX + footX) / 2, (kneeY + footY) / 2); mlX.rotate(side * 0.1);
      mlX.fillStyle = '#7c2d12'; mlRR(-27 * s, -46 * s, 54 * s, 92 * s, 12 * s); mlX.fill();
      mlX.fillStyle = '#facc15';
      for (var hz = 0; hz < 3; hz++) mlPoly([[-27 * s, (18 + hz * 15) * s], [27 * s, (6 + hz * 15) * s], [27 * s, (15 + hz * 15) * s], [-27 * s, (27 + hz * 15) * s]], '#facc15');
      mlX.restore();
      // foot claws
      mlX.fillStyle = '#1e293b'; mlRR(footX - 52 * s, footY - 12 * s, 104 * s, 24 * s, 10 * s); mlX.fill();
      [-34, 0, 34].forEach(function (cx) { mlPoly([[footX + (cx - 12) * s, footY + 10 * s], [footX + (cx + 12) * s, footY + 10 * s], [footX + cx * s, footY + 26 * s]], '#334155'); });
      if (lift > 30 * s && Math.random() < 0.5) mlSpawn(x + footX, y + footY + 16 * s, 2, ['#fdba74', '#c2410c'], 160, 60, 12, 260);
    });
    // pelvis + torso armour
    var ty = -218 * s;
    mlX.fillStyle = '#334155'; mlRR(-88 * s + sway, ty - 34 * s, 176 * s, 52 * s, 16 * s); mlX.fill();
    var bg = mlX.createLinearGradient(-120 * s, ty - 230 * s, 120 * s, ty);
    bg.addColorStop(0, '#7f1d1d'); bg.addColorStop(0.45, '#b91c1c'); bg.addColorStop(0.75, '#7c2d12'); bg.addColorStop(1, '#450a0a');
    mlX.fillStyle = bg;
    mlX.beginPath();
    mlX.moveTo(-118 * s + sway, ty - 18 * s); mlX.lineTo(-96 * s + sway, ty - 196 * s);
    mlX.quadraticCurveTo(sway, ty - 232 * s, 96 * s + sway, ty - 196 * s);
    mlX.lineTo(118 * s + sway, ty - 18 * s); mlX.quadraticCurveTo(sway, ty + 8 * s, -118 * s + sway, ty - 18 * s);
    mlX.closePath(); mlX.fill();
    mlX.strokeStyle = 'rgba(0,0,0,.5)'; mlX.lineWidth = 4 * s; mlX.stroke();
    // chest plates, rivets, vents
    mlX.fillStyle = 'rgba(255,255,255,.14)'; mlPoly([[-96 * s + sway, ty - 196 * s], [-20 * s + sway, ty - 214 * s], [-34 * s + sway, ty - 96 * s], [-104 * s + sway, ty - 80 * s]], 'rgba(255,255,255,.14)');
    mlX.strokeStyle = 'rgba(0,0,0,.45)'; mlX.lineWidth = 3.4 * s;
    mlX.beginPath(); mlX.moveTo(sway, ty - 222 * s); mlX.lineTo(sway, ty - 60 * s); mlX.stroke();
    mlX.beginPath(); mlX.moveTo(-104 * s + sway, ty - 92 * s); mlX.lineTo(104 * s + sway, ty - 92 * s); mlX.stroke();
    [[-84, -180], [84, -180], [-92, -60], [92, -60], [-50, -206], [50, -206]].forEach(function (rv) { mlCirc(rv[0] * s + sway, ty + rv[1] * s, 6 * s, '#fca5a5'); mlCirc(rv[0] * s + sway, ty + rv[1] * s, 3 * s, '#7f1d1d'); });
    for (var vt = 0; vt < 4; vt++) { mlX.fillStyle = '#1e293b'; mlRR((-86 + vt * 13) * s + sway, ty - 76 * s, 8 * s, 34 * s, 4 * s); mlX.fill(); mlRR((48 + vt * 13) * s + sway, ty - 76 * s, 8 * s, 34 * s, 4 * s); mlX.fill(); }
    // glowing core (dims with damage)
    var coreGlow = 0.35 + 0.65 * (1 - dmg);
    var cg = mlX.createRadialGradient(sway, ty - 140 * s, 4 * s, sway, ty - 140 * s, 58 * s);
    cg.addColorStop(0, 'rgba(254,249,195,' + coreGlow + ')'); cg.addColorStop(0.45, 'rgba(249,115,22,' + (0.75 * coreGlow) + ')'); cg.addColorStop(1, 'rgba(249,115,22,0)');
    mlX.fillStyle = cg; mlX.beginPath(); mlX.arc(sway, ty - 140 * s, 58 * s, 0, 7); mlX.fill();
    mlCirc(sway, ty - 140 * s, 30 * s, '#431407'); mlCirc(sway, ty - 140 * s, 24 * s, dmg > 0.85 ? '#57534e' : '#f97316');
    mlCirc(sway, ty - 140 * s, 13 * s, dmg > 0.85 ? '#292524' : '#fef08a');
    mlX.strokeStyle = '#fca5a5'; mlX.lineWidth = 4 * s; mlX.beginPath(); mlX.arc(sway, ty - 140 * s, 34 * s, t * 0.9, t * 0.9 + 4.2); mlX.stroke();
    // arms: shoulder cannons + claw hands
    [-1, 1].forEach(function (side) {
      var shX = side * 116 * s + sway, shY = ty - 186 * s;
      var raise = opts.fallen ? side * -30 * s : Math.sin(t * 1.5 + side) * 12 * s - stomp * side * 18 * s;
      var elX = side * 168 * s + sway, elY = ty - 108 * s + raise;
      var haX = side * 150 * s + sway, haY = ty - 22 * s + raise * 1.4;
      mlLine(shX, shY, elX, elY, '#475569', 38 * s);
      mlLine(elX, elY, haX, haY, '#64748b', 30 * s);
      mlCirc(elX, elY, 22 * s, '#334155'); mlCirc(elX, elY, 10 * s, '#f97316');
      // shoulder pauldron + cannon barrels
      mlEll(shX, shY - 8 * s, 48 * s, 38 * s, '#991b1b');
      mlEll(shX - side * 10 * s, shY - 20 * s, 34 * s, 20 * s, 'rgba(255,255,255,.2)');
      mlLine(shX, shY - 34 * s, shX + side * 34 * s, shY - 78 * s, '#1e293b', 15 * s);
      mlLine(shX + side * 16 * s, shY - 30 * s, shX + side * 52 * s, shY - 66 * s, '#334155', 12 * s);
      mlCirc(shX + side * 36 * s, shY - 80 * s, 8 * s, '#f87171');
      // claw fingers
      [-0.5, 0, 0.5].forEach(function (a) {
        mlLine(haX, haY, haX + Math.sin(a + side * 0.3) * 42 * s, haY + 40 * s, '#1e293b', 11 * s);
      });
      mlCirc(haX, haY, 17 * s, '#334155');
    });
    // head: armoured helm, single red eye, jaw, antennae, horns
    var hy = ty - 252 * s, hx = sway;
    mlPoly([[hx - 52 * s, hy - 18 * s], [hx - 92 * s, hy - 66 * s], [hx - 40 * s, hy - 44 * s]], '#7f1d1d');
    mlPoly([[hx + 52 * s, hy - 18 * s], [hx + 92 * s, hy - 66 * s], [hx + 40 * s, hy - 44 * s]], '#7f1d1d');
    mlX.fillStyle = '#57534e'; mlRR(hx - 54 * s, hy - 52 * s, 108 * s, 86 * s, 24 * s); mlX.fill();
    mlX.fillStyle = '#78716c'; mlRR(hx - 54 * s, hy - 52 * s, 108 * s, 30 * s, 15 * s); mlX.fill();
    mlX.fillStyle = '#292524'; mlRR(hx - 44 * s, hy - 24 * s, 88 * s, 30 * s, 14 * s); mlX.fill();
    var eyeOn = dmg <= 0.85;
    var scan = Math.sin(t * 1.8) * 18 * s;
    if (eyeOn) { var eg = mlX.createRadialGradient(hx + scan, hy - 9 * s, 2, hx + scan, hy - 9 * s, 30 * s);
      eg.addColorStop(0, 'rgba(254,202,202,.95)'); eg.addColorStop(0.4, 'rgba(239,68,68,.8)'); eg.addColorStop(1, 'rgba(239,68,68,0)');
      mlX.fillStyle = eg; mlX.beginPath(); mlX.arc(hx + scan, hy - 9 * s, 30 * s, 0, 7); mlX.fill(); }
    mlCirc(hx + scan, hy - 9 * s, 11 * s, eyeOn ? '#ef4444' : '#44403c');
    mlCirc(hx + scan, hy - 9 * s, 5 * s, eyeOn ? '#fee2e2' : '#292524');
    // jaw teeth
    mlX.fillStyle = '#44403c'; mlRR(hx - 38 * s, hy + 10 * s, 76 * s, 22 * s, 9 * s); mlX.fill();
    mlX.fillStyle = '#d6d3d1';
    for (var th = 0; th < 5; th++) mlPoly([[hx + (-30 + th * 15) * s, hy + 12 * s], [hx + (-19 + th * 15) * s, hy + 12 * s], [hx + (-24 + th * 15) * s, hy + 26 * s]], '#d6d3d1');
    mlLine(hx - 34 * s, hy - 50 * s, hx - 58 * s, hy - 92 * s, '#a8a29e', 5 * s);
    mlCirc(hx - 59 * s, hy - 94 * s, 6 * s, Math.sin(t * 6) > 0 && eyeOn ? '#f87171' : '#7f1d1d');
    mlLine(hx + 34 * s, hy - 50 * s, hx + 52 * s, hy - 84 * s, '#a8a29e', 5 * s);
    mlCirc(hx + 53 * s, hy - 86 * s, 5 * s, '#fbbf24');
    // damage cracks + sparks + smoke
    if (dmg > 0.25) {
      mlX.strokeStyle = 'rgba(12,10,9,.75)'; mlX.lineWidth = 3.4 * s;
      mlX.beginPath(); mlX.moveTo(-70 * s + sway, ty - 190 * s); mlX.lineTo(-46 * s + sway, ty - 150 * s); mlX.lineTo(-62 * s + sway, ty - 112 * s); mlX.stroke();
      if (dmg > 0.55) { mlX.beginPath(); mlX.moveTo(76 * s + sway, ty - 176 * s); mlX.lineTo(52 * s + sway, ty - 128 * s); mlX.lineTo(70 * s + sway, ty - 84 * s); mlX.stroke(); }
      if (Math.random() < dmg * 0.55) mlSpawn(x + (Math.random() - 0.5) * 150 * s, y + ty - 130 * s, 3, ['#fde047', '#f97316', '#fff'], 240, 120, 8, 420);
      if (Math.random() < dmg * 0.7) mlParts.push({ x: x + 60 * s, y: y + ty - 230 * s, vx: 22 + Math.random() * 26, vy: -52 - Math.random() * 36, life: 1, decay: 0.012, c: 'rgba(68,64,60,.55)', s: 20 + Math.random() * 22, g: -24, rot: 0, vr: 0, rect: false });
    }
    mlX.restore();
  }
  function mlGate(x, y, w, h, num, t, dim) {
    var g = state.gatePair ? state.gatePair[num - 1] : null;
    if (!g) return;
    var col = num === 1 ? '#0284c7' : '#ca8a04', lite = num === 1 ? '#38bdf8' : '#facc15';
    var votes = state.votes[String(num)].length;
    var total = state.votes['1'].length + state.votes['2'].length;
    var pct = total ? Math.round(votes / total * 100) : 50;
    var winner = state.winnerGate === num;
    mlX.save(); if (dim) mlX.globalAlpha = 0.55;
    if (winner) { mlX.shadowColor = lite; mlX.shadowBlur = 42; }
    // pillars + arch beam
    [x, x + w - 34].forEach(function (px) {
      var pg = mlX.createLinearGradient(px, 0, px + 34, 0);
      pg.addColorStop(0, '#64748b'); pg.addColorStop(0.5, '#cbd5e1'); pg.addColorStop(1, '#475569');
      mlX.fillStyle = pg; mlRR(px, y + 34, 34, h - 34, 10); mlX.fill();
      mlX.fillStyle = col; mlRR(px, y + 34, 34, 20, 8); mlX.fill();
      for (var li = 0; li < 4; li++) mlCirc(px + 17, y + 92 + li * 62, 7, Math.sin(t * 5 + li + num) > 0 ? lite : 'rgba(255,255,255,.35)');
      mlEll(px + 17, y + h + 4, 34, 9, 'rgba(67,20,7,.4)');
    });
    mlX.fillStyle = '#334155'; mlRR(x - 10, y, w + 20, 52, 16); mlX.fill();
    mlX.fillStyle = col; mlRR(x - 10, y, w + 20, 20, 10); mlX.fill();
    mlX.shadowBlur = 0;
    // number badge
    mlCirc(x + w / 2, y + 26, 34, lite);
    mlX.strokeStyle = '#fff'; mlX.lineWidth = 4; mlX.beginPath(); mlX.arc(x + w / 2, y + 26, 34, 0, 7); mlX.stroke();
    mlX.fillStyle = num === 1 ? '#082f49' : '#422006'; mlX.font = '900 44px system-ui, sans-serif';
    mlX.textAlign = 'center'; mlX.textBaseline = 'middle'; mlX.fillText(String(num), x + w / 2, y + 28);
    // hologram panel
    var hx = x + 44, hy = y + 66, hw = w - 88, hh = h - 84;
    mlX.fillStyle = num === 1 ? 'rgba(8,47,73,.78)' : 'rgba(66,32,6,.78)';
    mlRR(hx, hy, hw, hh, 20); mlX.fill();
    mlX.strokeStyle = lite; mlX.lineWidth = winner ? 6 : 3.4; mlRR(hx, hy, hw, hh, 20); mlX.stroke();
    mlX.save(); mlRR(hx, hy, hw, hh, 20); mlX.clip();
    mlX.strokeStyle = 'rgba(255,255,255,.13)'; mlX.lineWidth = 3;
    for (var scan = 0; scan < 7; scan++) { var sy = hy + ((scan * 44 + t * 46) % (hh + 30)) - 12;
      mlX.beginPath(); mlX.moveTo(hx, sy); mlX.lineTo(hx + hw, sy); mlX.stroke(); }
    // energy field shimmer at panel bottom
    mlX.fillStyle = num === 1 ? 'rgba(56,189,248,.20)' : 'rgba(250,204,21,.20)';
    mlX.beginPath(); mlX.moveTo(hx, hy + hh);
    for (var wx = 0; wx <= hw; wx += 18) mlX.lineTo(hx + wx, hy + hh - 26 - Math.sin(t * 4 + wx * 0.05 + num) * 11);
    mlX.lineTo(hx + hw, hy + hh); mlX.closePath(); mlX.fill();
    mlX.restore();
    mlX.font = '64px system-ui, sans-serif'; mlX.fillText(g.icon, x + w / 2, hy + 52);
    mlX.fillStyle = '#fff'; mlX.font = '900 37px system-ui, sans-serif';
    mlX.fillText(g.label.toUpperCase(), x + w / 2, hy + 108);
    var effect = '+' + (g.gain || 0) + ' soldiers' + (g.loss ? ' · −' + g.loss + ' hazard' : '') + (g.shield ? ' · shield 🛡️' : '');
    mlX.font = '800 27px system-ui, sans-serif'; mlX.fillStyle = '#ffedd5';
    mlX.fillText(effect, x + w / 2, hy + 148);
    if (g.hazard) { mlX.font = '700 24px system-ui, sans-serif'; mlX.fillStyle = '#fecaca'; mlX.fillText(g.hazard, x + w / 2, hy + 182); }
    // votes + pct bar inside panel
    mlX.fillStyle = '#fff'; mlX.font = '900 31px system-ui, sans-serif';
    mlX.fillText('🗳️ ' + votes + ' · ' + pct + '%', x + w / 2, hy + hh - 52);
    mlX.fillStyle = 'rgba(255,255,255,.25)'; mlRR(hx + 26, hy + hh - 34, hw - 52, 17, 9); mlX.fill();
    mlX.fillStyle = lite; if (pct > 0) { mlRR(hx + 26, hy + hh - 34, Math.max(17, (hw - 52) * pct / 100), 17, 9); mlX.fill(); }
    if (winner) { mlX.fillStyle = '#fef08a'; mlX.font = '900 30px system-ui, sans-serif'; mlX.fillText('★ WINNER ★', x + w / 2, y - 22); }
    mlX.restore();
  }
  function mlScene(t) {
    var g = mlX.createLinearGradient(0, 0, 0, 1000);
    g.addColorStop(0, '#581c2e'); g.addColorStop(0.24, '#9a3412'); g.addColorStop(0.46, '#ea580c'); g.addColorStop(0.68, '#c2410c'); g.addColorStop(1, '#7c2d12');
    mlX.fillStyle = g; mlX.fillRect(0, 0, 1032, 1000);
    // stars in upper sky
    for (var si = 0; si < 46; si++) {
      var sx = (si * 173) % 1032, sy = (si * 67) % 240;
      mlX.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.6 + si * 2.2));
      mlCirc(sx, sy, si % 5 === 0 ? 3 : 1.9, '#fff7ed');
    }
    mlX.globalAlpha = 1;
    // pale sun + Phobos + satellite
    var sg = mlX.createRadialGradient(872, 118, 8, 872, 118, 170);
    sg.addColorStop(0, 'rgba(255,247,204,.95)'); sg.addColorStop(0.35, 'rgba(253,224,71,.4)'); sg.addColorStop(1, 'rgba(253,224,71,0)');
    mlX.fillStyle = sg; mlX.fillRect(690, 0, 342, 300);
    mlCirc(872, 118, 42, '#fef3c7'); mlCirc(872, 118, 35, '#fde68a');
    mlEll(150, 104, 44, 34, '#a8a29e', -0.3); mlEll(138, 94, 13, 9, '#78716c'); mlEll(166, 116, 10, 7, '#78716c'); mlEll(152, 122, 7, 5, '#57534e');
    var satX = ((t * 34) % 1240) - 110, satY = 168 + Math.sin(t * 0.9) * 14;
    mlX.save(); mlX.translate(satX, satY); mlX.rotate(0.16);
    mlX.fillStyle = '#1d4ed8'; mlRR(-64, -13, 44, 26, 5); mlX.fill(); mlRR(20, -13, 44, 26, 5); mlX.fill();
    mlX.strokeStyle = 'rgba(191,219,254,.8)'; mlX.lineWidth = 2;
    for (var sp = 0; sp < 3; sp++) { mlX.beginPath(); mlX.moveTo(-54 + sp * 14, -13); mlX.lineTo(-54 + sp * 14, 13); mlX.stroke(); mlX.beginPath(); mlX.moveTo(30 + sp * 14, -13); mlX.lineTo(30 + sp * 14, 13); mlX.stroke(); }
    mlX.fillStyle = '#e2e8f0'; mlRR(-19, -17, 38, 34, 9); mlX.fill();
    mlCirc(0, 0, 8, '#f97316'); mlCirc(14, -20, 4.4, Math.sin(t * 6) > 0 ? '#f87171' : '#7f1d1d');
    mlX.restore();
    // layered mesas
    function mesa(base, col, seed, amp) {
      mlX.fillStyle = col; mlX.beginPath(); mlX.moveTo(-20, base);
      var pts = [[70, -70], [190, -78], [250, -34], [390, -96], [540, -104], [610, -44], [740, -84], [880, -90], [950, -40], [1052, -66]];
      pts.forEach(function (p, i) { mlX.lineTo(p[0], base + p[1] * amp + Math.sin(seed + i) * 7); });
      mlX.lineTo(1052, base); mlX.closePath(); mlX.fill();
      mlX.fillStyle = 'rgba(255,237,213,.20)';
      pts.forEach(function (p) { if (p[1] < -70) mlEll(p[0], base + p[1] * amp, 56, 8, 'rgba(255,237,213,.20)'); });
    }
    mesa(430, '#9a3412', 2, 1); mesa(478, '#7c2d12', 5, 0.82);
    // habitat domes + antenna on horizon sides
    [[104, 472], [928, 472]].forEach(function (dp, i) {
      mlEll(dp[0], dp[1], 74, 46, 'rgba(224,242,254,.5)');
      mlX.strokeStyle = 'rgba(255,255,255,.75)'; mlX.lineWidth = 3.4;
      mlX.beginPath(); mlX.ellipse(dp[0], dp[1], 74, 46, 0, Math.PI, 7); mlX.stroke();
      mlX.beginPath(); mlX.ellipse(dp[0], dp[1], 40, 46, 0, Math.PI, 7); mlX.stroke();
      mlX.fillStyle = '#fef08a'; mlRR(dp[0] - 17, dp[1] - 30, 34, 30, 12); mlX.fill();
      mlLine(dp[0], dp[1] - 46, dp[0], dp[1] - 92, '#e2e8f0', 4);
      mlCirc(dp[0], dp[1] - 96, 6, Math.sin(t * 5 + i * 2) > 0 ? '#f87171' : '#7f1d1d');
    });
    // ground dunes + track trapezoid
    var gg = mlX.createLinearGradient(0, 452, 0, 1000);
    gg.addColorStop(0, '#c2410c'); gg.addColorStop(0.5, '#9a3412'); gg.addColorStop(1, '#5f2408');
    mlX.fillStyle = gg; mlX.fillRect(0, 452, 1032, 548);
    mlEll(150, 560, 330, 62, 'rgba(234,88,12,.55)'); mlEll(900, 600, 330, 70, 'rgba(154,52,18,.6)');
    mlEll(516, 1010, 640, 120, 'rgba(67,20,7,.35)');
    mlPoly([[392, 470], [640, 470], [920, 1000], [112, 1000]], '#3f2a1e');
    mlPoly([[420, 470], [612, 470], [852, 1000], [180, 1000]], '#57402c');
    // track lane lights converging + moving dashes
    for (var li = 0; li < 8; li++) {
      var ph = (li / 8 + (t * 0.14) % 0.125), ly = 486 + ph * 500, spread = 96 + ph * 330;
      mlCirc(516 - spread, ly, 4 + ph * 7, '#fdba74'); mlCirc(516 + spread, ly, 4 + ph * 7, '#fdba74');
      mlEll(516, ly, 5 + ph * 26, 3 + ph * 5, 'rgba(255,237,213,.4)');
    }
    // rocks + dust devils
    for (var ri = 0; ri < 15; ri++) {
      var rx = (ri * 211) % 1000 + 16, ry = 540 + (ri * 97) % 420, rs = 9 + (ri * 13) % 22;
      if (rx > 240 && rx < 792 && ry > 640) continue;
      mlPoly([[rx - rs, ry], [rx - rs * 0.4, ry - rs * 0.8], [rx + rs * 0.5, ry - rs * 0.65], [rx + rs, ry]], ri % 2 ? '#7c2d12' : '#9a3412');
      mlEll(rx - rs * 0.2, ry - rs * 0.45, rs * 0.4, rs * 0.16, 'rgba(255,237,213,.35)');
    }
    [196, 842].forEach(function (dx, i) {
      var sway = Math.sin(t * 1.7 + i * 3) * 22;
      for (var d = 0; d < 5; d++) mlEll(dx + sway * (d / 5) + Math.sin(t * 7 + d * 1.6) * 9, 618 - d * 34, 16 + d * 13, 10 + d * 4, 'rgba(253,186,116,.20)');
    });
    // blowing dust streaks
    mlX.strokeStyle = 'rgba(253,186,116,.4)'; mlX.lineWidth = 3.4; mlX.lineCap = 'round';
    for (var di = 0; di < 9; di++) {
      var dx2 = ((di * 167 + t * (120 + di * 17)) % 1180) - 80, dy2 = 500 + (di * 61) % 430;
      mlX.beginPath(); mlX.moveTo(dx2, dy2); mlX.quadraticCurveTo(dx2 + 34, dy2 - 7, dx2 + 72, dy2); mlX.stroke();
    }
    // craters, planted flags, supply crates
    [[150, 700, 74], [896, 724, 88], [250, 884, 58], [830, 908, 66]].forEach(function (cr) {
      mlEll(cr[0], cr[1], cr[2], cr[2] * 0.26, 'rgba(67,20,7,.4)');
      mlEll(cr[0], cr[1] - 5, cr[2] * 0.72, cr[2] * 0.18, 'rgba(234,88,12,.5)');
    });
    [[138, '#0284c7', '1'], [894, '#ca8a04', '2']].forEach(function (fl) {
      mlLine(fl[0], 812, fl[0], 690, '#e2e8f0', 6);
      var wav = Math.sin(t * 5 + fl[0]) * 7;
      mlPoly([[fl[0], 690], [fl[0] + 74, 702 + wav], [fl[0], 728]], fl[1]);
      mlX.fillStyle = '#fff'; mlX.font = '900 26px system-ui, sans-serif'; mlX.textAlign = 'center'; mlX.textBaseline = 'middle';
      mlX.fillText(fl[2], fl[0] + 24, 706 + wav * 0.4);
      mlCirc(fl[0], 686, 7, '#fbbf24');
    });
    [[884, 842, 0], [884, 790, 1], [936, 842, 2]].forEach(function (cb) {
      mlX.fillStyle = cb[2] % 2 ? '#92400e' : '#b45309'; mlRR(cb[0], cb[1], 72, 52, 8); mlX.fill();
      mlX.strokeStyle = 'rgba(67,20,7,.6)'; mlX.lineWidth = 3.4; mlRR(cb[0], cb[1], 72, 52, 8); mlX.stroke();
      mlLine(cb[0] + 4, cb[1] + 17, cb[0] + 68, cb[1] + 17, 'rgba(67,20,7,.45)', 3.4);
      mlLine(cb[0] + 4, cb[1] + 35, cb[0] + 68, cb[1] + 35, 'rgba(67,20,7,.45)', 3.4);
      mlX.fillStyle = '#fdba74'; mlRR(cb[0] + 8, cb[1] + 6, 26, 9, 4); mlX.fill();
      mlCirc(cb[0] + 36, cb[1] + 26, 9, '#fdba74');
    });
    // little rover foreground corner
    var rvx = 92 + Math.sin(t * 0.5) * 8, rvy = 952;
    mlEll(rvx, rvy + 26, 66, 10, 'rgba(67,20,7,.45)');
    mlX.fillStyle = '#e2e8f0'; mlRR(rvx - 52, rvy - 34, 104, 40, 12); mlX.fill();
    mlX.fillStyle = '#f97316'; mlRR(rvx - 52, rvy - 34, 104, 14, 7); mlX.fill();
    mlCirc(rvx - 24, rvy - 13, 8, '#38bdf8'); mlCirc(rvx + 4, rvy - 13, 8, '#38bdf8');
    mlLine(rvx + 34, rvy - 34, rvx + 48, rvy - 74, '#cbd5e1', 6);
    mlCirc(rvx + 50, rvy - 78, 10, '#334155'); mlCirc(rvx + 53, rvy - 78, 4.4, '#f87171');
    [-38, 0, 38].forEach(function (wx) { mlCirc(rvx + wx, rvy + 14, 15, '#292524'); mlCirc(rvx + wx, rvy + 14, 7, '#a8a29e');
      mlLine(rvx + wx - 7, rvy + 14, rvx + wx + 7, rvy + 14, '#57534e', 3.4); });
  }
  function mlFormation(t, opts) {
    opts = opts || {};
    var named = state.soldiers.filter(function (s) { return s.name; });
    var anon = state.soldiers.filter(function (s) { return !s.name; });
    var shown = named.concat(anon).slice(0, opts.max || 24);
    if (!shown.length) {
      mlSoldier(430, 880, 1.05, { name: 'Solo', gate: 1 }, t, { cheer: true });
      mlSoldier(602, 880, 1.05, { name: 'Vega', gate: 2, gold: true }, t, { cheer: true });
      mlX.fillStyle = 'rgba(67,20,7,.88)'; mlRR(216, 612, 600, 62, 31); mlX.fill();
      mlX.fillStyle = '#fff7ed'; mlX.font = '900 30px system-ui, sans-serif'; mlX.textAlign = 'center'; mlX.textBaseline = 'middle';
      mlX.fillText('Comment JOIN or vote 1 / 2 to enlist!', 516, 644);
      return;
    }
    // back rows first: 6 cols, depth scale
    var cols = 6;
    var rows = Math.ceil(shown.length / cols);
    for (var r = 0; r < rows; r++) {
      var inRow = Math.min(cols, shown.length - r * cols);
      var y = (opts.baseY || 716) + r * (opts.rowGap || 82) + (opts.lift || 0);
      var s = (opts.scaleBase || 0.62) + r * 0.13;
      var spacing = 158 - r * 4;
      for (var c = 0; c < inRow; c++) {
        var idx = r * cols + c;
        var sol = shown[idx];
        var x = 516 + (c - (inRow - 1) / 2) * spacing + (r % 2 ? 18 : -8);
        // front row = named viewers get tags; keep tags on last row only to avoid clutter
        mlSoldier(x, y, s, sol, t, { cheer: opts.cheer, firing: opts.firing, seed: idx });
        if (sol.name && !opts.noTags && r === rows - 1) mlTag(x, y + 26, sol.name, sol.gold, sol.gate);
        else if (sol.name && !opts.noTags && rows <= 2) mlTag(x, y + 24, sol.name, sol.gold, sol.gate);
      }
    }
    var extra = state.soldiers.length - shown.length;
    if (extra > 0) {
      var moreY = (opts.baseY || 716) - 64; mlX.fillStyle = 'rgba(67,20,7,.9)'; mlRR(806, moreY, 196, 46, 23); mlX.fill();
      mlX.strokeStyle = '#fdba74'; mlX.lineWidth = 2.6; mlRR(806, moreY, 196, 46, 23); mlX.stroke();
      mlX.fillStyle = '#fff7ed'; mlX.font = '900 26px system-ui, sans-serif'; mlX.textAlign = 'center'; mlX.textBaseline = 'middle';
      mlX.fillText('+' + extra + ' more 🪖', 904, moreY + 24);
    }
    if (state.shield) { // shield bubble over legion
      var pulse = 0.16 + 0.07 * Math.sin(t * 4);
      mlX.fillStyle = 'rgba(56,189,248,' + pulse + ')';
      mlX.beginPath(); mlX.ellipse(516, 838, 452, 218, 0, Math.PI, 7); mlX.closePath(); mlX.fill();
      mlX.strokeStyle = 'rgba(125,211,252,.9)'; mlX.lineWidth = 5;
      mlX.beginPath(); mlX.ellipse(516, 838, 452, 218, 0, Math.PI, 7); mlX.stroke();
      for (var hi = 0; hi < 6; hi++) { var ha = Math.PI + hi * Math.PI / 5;
        mlCirc(516 + Math.cos(ha) * 452, 838 + Math.sin(ha) * 218, 7, '#bae6fd'); }
      mlX.fillStyle = '#e0f2fe'; mlX.font = '900 27px system-ui, sans-serif'; mlX.textAlign = 'center';
      mlX.fillText('🛡️ SHIELD WALL', 516, 606);
    }
  }
  function mlDraw(t) {
    var now = Date.now();
    // reactions from state diffs (presentation only)
    var votesNow = state.votes['1'].length + state.votes['2'].length;
    if (state.phase !== mlPrev.phase) {
      if (state.phase === 'ceremony' && state.ceremony && state.ceremony.won)
        mlSpawn(516, 420, 150, ['#fbbf24', '#f472b6', '#38bdf8', '#4ade80', '#fff'], 660, 360, 15, 240);
      if (state.phase === 'boss') { mlShakeAt = now; mlSpawn(516, 640, 60, ['#fdba74', '#f97316', '#fff'], 560, 220, 13, 300); }
      mlPrev.phase = state.phase;
    }
    if (state.soldiers.length > mlPrev.soldiers && mlPrev.soldiers > 0 && state.phase !== 'ceremony') {
      for (var pi = 0; pi < Math.min(3, state.soldiers.length - mlPrev.soldiers); pi++)
        mlPods.push({ x: 180 + Math.random() * 670, y: -40 - pi * 70, vy: 230 + Math.random() * 70, sway: Math.random() * 7 });
      mlSpawn(516, 760, 26, ['#fdba74', '#fff', '#38bdf8'], 480, 200, 11, 260);
    }
    mlPrev.soldiers = state.soldiers.length;
    if (state.totalGifts > mlPrev.gifts) { mlSpawn(516, 520, 34, ['#fde047', '#f472b6', '#fff'], 520, 260, 13, 240); mlPrev.gifts = state.totalGifts; }
    if (votesNow > mlPrev.votes) { mlSpawn(state.votes['1'].length >= state.votes['2'].length ? 268 : 764, 430, 22, ['#7dd3fc', '#fde047', '#fff'], 260, 220, 11, 240); mlPrev.votes = votesNow; }
    if (mlPrev.bossHp - state.bossHp > 6) { mlStrikeAt = now; mlShakeAt = now; }
    mlPrev.bossHp = state.bossHp;
    if (state.bossAttacks > mlPrev.attacks) { mlShakeAt = now; mlSpawn(516, 860, 44, ['#fdba74', '#c2410c', '#fff'], 620, 260, 13, 340); mlPrev.attacks = state.bossAttacks; }
    if (state.morale > mlPrev.morale && state.morale % 25 < 5) mlSpawn(516, 700, 10, ['#f472b6', '#fda4af', '#fff'], 420, 220, 12, 160);
    mlPrev.morale = state.morale;
    if (state.phase === 'ceremony' && state.ceremony && state.ceremony.won && Math.random() < 0.5)
      mlSpawn(140 + Math.random() * 750, 400 + Math.random() * 80, 3, ['#fbbf24', '#f472b6', '#38bdf8', '#4ade80'], 140, 70, 13, 210);
    if (Math.random() < 0.3) // ambient dust motes
      mlParts.push({ x: -10, y: 480 + Math.random() * 480, vx: 90 + Math.random() * 110, vy: -8 - Math.random() * 22, life: 1, decay: 0.006, c: 'rgba(253,186,116,.7)', s: 5 + Math.random() * 7, g: -6, rot: 0, vr: 0, rect: false });

    mlX.save();
    if (now - mlShakeAt < 420) { var sh = (1 - (now - mlShakeAt) / 420) * 9; mlX.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh); }
    mlScene(t);
    var dmg = state.bossMax ? 1 - Math.max(0, state.bossHp) / state.bossMax : 0;
    if (state.phase === 'boss') {
      mlTitan(516, 690, 1.06, t, { damage: dmg, stomping: true });
      // tracer fire from legion to Titan
      for (var ti = 0; ti < 7; ti++) {
        var fx = 190 + ti * 108 + Math.sin(t * 3 + ti) * 14, fy = 790 + (ti % 3) * 62;
        var ph2 = (t * 2.4 + ti * 0.37) % 1;
        var tx2 = fx + (516 + Math.sin(ti * 5) * 90 - fx) * ph2, ty2 = fy + (470 - fy) * ph2;
        mlLine(tx2, ty2 + 16, tx2 + 4, ty2 - 12, ti % 2 ? '#7dd3fc' : '#fde047', 5);
        if (ph2 > 0.92 && Math.random() < 0.6) mlSpawn(tx2, ty2, 2, ['#fde047', '#fff'], 150, 90, 8, 300);
      }
      mlFormation(t, { firing: true, lift: 36 });
    } else if (state.phase === 'ceremony') {
      var won = state.ceremony && state.ceremony.won;
      if (won) mlTitan(724, 742, 0.92, t, { damage: 1, fallen: true });
      else mlTitan(516, 680, 1.02, t, { damage: dmg, stomping: true });
      // cheering legion rows behind podium
      mlFormation(t, { cheer: won, max: 12, baseY: 656, rowGap: 78, scaleBase: 0.58, noTags: true });
      if (won && state.ceremony.top3 && state.ceremony.top3.length) {
        var top3 = state.ceremony.top3;
        var spots = [{ x: 516, y: 918, s: 1.18 }, { x: 248, y: 942, s: 1.0 }, { x: 784, y: 942, s: 1.0 }];
        var medals = ['#fbbf24', '#e5e7eb', '#d97706'];
        // podium steps
        mlX.fillStyle = '#92400e'; mlRR(392, 918, 248, 42, 10); mlX.fill();
        mlX.fillStyle = '#f59e0b'; mlRR(392, 918, 248, 14, 7); mlX.fill();
        mlX.fillStyle = '#78350f'; mlRR(140, 942, 216, 34, 10); mlX.fill(); mlRR(676, 942, 216, 34, 10); mlX.fill();
        [1, 2, 0].forEach(function (idx) {
          var p = top3[idx]; if (!p) return;
          var sol = state.soldiers.filter(function (s2) { return s2.name === p.name; })[0] || { name: p.name, gate: 0, gold: idx === 0 };
          var sp = spots[idx];
          mlSoldier(sp.x, sp.y, sp.s, sol, t, { cheer: true, trophy: idx === 0, medal: medals[idx], medalN: String(idx + 1) });
          mlTag(sp.x, sp.y + 30, p.name, idx === 0, sol.gate);
        });
      }
    } else {
      // Titan looming on horizon between gates
      mlTitan(516, 512, 0.52, t, { damage: dmg });
      mlGate(36, 252, 440, 372, 1, t, state.phase === 'run');
      mlGate(556, 252, 440, 372, 2, t, state.phase === 'run');
      mlFormation(t, { lift: 44 });
      /* pass18: vote bar drawn over back-row heads so labels stay readable */
      // split vote bar
      var v1 = state.votes['1'].length, v2 = state.votes['2'].length, tot = v1 + v2;
      var p1 = tot ? v1 / tot : 0.5;
      mlX.fillStyle = 'rgba(67,20,7,.85)'; mlRR(116, 640, 800, 44, 22); mlX.fill();
      if (p1 > 0) { mlX.fillStyle = '#38bdf8'; mlRR(120, 644, Math.max(36, 792 * p1 - 4), 36, 18); mlX.fill(); }
      if (p1 < 1) { mlX.fillStyle = '#facc15'; mlRR(120 + 792 * p1 + 2, 644, Math.max(36, 792 * (1 - p1) - 6), 36, 18); mlX.fill(); }
      mlX.font = '900 25px system-ui, sans-serif'; mlX.textBaseline = 'middle';
      mlX.fillStyle = '#082f49'; mlX.textAlign = 'left'; mlX.fillText('1 · ' + Math.round(p1 * 100) + '% (' + v1 + ')', 140, 663);
      mlX.fillStyle = '#422006'; mlX.textAlign = 'right'; mlX.fillText('2 · ' + Math.round((1 - p1) * 100) + '% (' + v2 + ')', 892, 663);
      mlX.textAlign = 'center';
    }
    // drop pods falling
    for (var di2 = mlPods.length - 1; di2 >= 0; di2--) { var pod = mlPods[di2];
      pod.y += pod.vy / 60; pod.x += Math.sin(t * 3 + pod.sway) * 1.6;
      if (pod.y > 780 || state.phase === 'ceremony') { mlSpawn(pod.x, Math.min(810, pod.y + 30), 20, ['#fdba74', '#fff'], 260, 150, 11, 300); mlPods.splice(di2, 1); continue; }
      mlX.strokeStyle = 'rgba(255,255,255,.85)'; mlX.lineWidth = 3;
      mlX.beginPath(); mlX.moveTo(pod.x - 40, pod.y - 34); mlX.lineTo(pod.x, pod.y); mlX.lineTo(pod.x + 40, pod.y - 34); mlX.stroke();
      mlEll(pod.x, pod.y - 40, 46, 18, '#f97316'); mlEll(pod.x, pod.y - 46, 30, 13, '#fdba74');
      mlX.fillStyle = '#e2e8f0'; mlRR(pod.x - 24, pod.y, 48, 58, 14); mlX.fill();
      mlX.fillStyle = '#0284c7'; mlRR(pod.x - 24, pod.y + 16, 48, 14, 6); mlX.fill();
      mlCirc(pod.x, pod.y + 44, 9, '#fbbf24');
      if (Math.random() < 0.5) mlParts.push({ x: pod.x, y: pod.y + 62, vx: (Math.random() - 0.5) * 40, vy: 60, life: 0.7, decay: 0.03, c: 'rgba(253,186,116,.8)', s: 9, g: 0, rot: 0, vr: 0, rect: false });
    }
    // orbital strike beam
    if (now - mlStrikeAt < 650) {
      var sa = 1 - (now - mlStrikeAt) / 650;
      var bx = state.phase === 'boss' ? 516 : 516, by = state.phase === 'boss' ? 470 : 430;
      var bg2 = mlX.createLinearGradient(bx - 60, 0, bx + 60, 0);
      bg2.addColorStop(0, 'rgba(56,189,248,0)'); bg2.addColorStop(0.5, 'rgba(224,242,254,' + (0.9 * sa) + ')'); bg2.addColorStop(1, 'rgba(56,189,248,0)');
      mlX.fillStyle = bg2; mlPoly([[bx - 16, -10], [bx + 16, -10], [bx + 74, by], [bx - 74, by]], bg2);
      mlCirc(bx, by, 64 * sa + 18, 'rgba(253,224,71,' + (0.75 * sa) + ')');
      if (Math.random() < 0.8) mlSpawn(bx, by, 5, ['#fde047', '#f97316', '#fff'], 420, 300, 13, 380);
    }
    mlDrawParts();
    mlX.restore();
  }
  function mlLoop() { mlDraw((Date.now() - mlT0) / 1000); requestAnimationFrame(mlLoop); }
  requestAnimationFrame(mlLoop);


  // ------------------------------------------------------------ boot
  restore();
  setupLevel(state.level || 1, false);
  feed.push({ viewer: null, text: '🚀 Welcome to Mars Legion! Type 1/2 at gates to vote + enlist, JOIN anytime, gifts = reinforcements!' });

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'join' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: '1' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' }, text: '2' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Noah', photoUrl: '' }, text: '1' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: '2' }, delayMs: 400 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: '2' }, delayMs: 400 },
    { event: { type: 'like', viewer: { name: 'Ava', photoUrl: '' }, count: 100 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Liam', photoUrl: '' }, coins: 10 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Maya', photoUrl: '' }, coins: 199 }, delayMs: 600 },
    { event: { type: 'gift', viewer: { name: 'Ava', photoUrl: '' }, coins: 999 }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: 'me' }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Zoe', photoUrl: '' }, text: '1' }, delayMs: 500 },
    { event: { type: 'comment', viewer: { name: 'Kai', photoUrl: '' }, text: '2' }, delayMs: 500 },
    { event: { type: 'share', viewer: { name: 'Noah', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'follow', viewer: { name: 'Ethan', photoUrl: '' } }, delayMs: 600 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'for mars!' }, delayMs: 500 },
    { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 600 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId, phase: state.phase, level: state.level,
        gateIndex: state.gateIndex, gatesTotal: state.gatesTotal,
        soldiers: state.soldiers.length,
        namedSoldiers: state.soldiers.filter(function (s) { return s.name; })
          .map(function (s) { return s.name; }),
        goldVisors: state.soldiers.filter(function (s) { return s.gold; }).length,
        shield: state.shield, hazardCleared: state.hazardCleared,
        votes: { '1': state.votes['1'].length, '2': state.votes['2'].length },
        winnerGate: state.winnerGate, lastGateResult: state.lastGateResult,
        bossHp: Math.ceil(state.bossHp), bossMax: state.bossMax,
        bossAttacks: state.bossAttacks, lastStrike: state.lastStrike,
        morale: state.morale,
        titansDown: state.titansDown, levelsCleared: state.levelsCleared,
        wipes: state.wipes, campaignWins: state.campaignWins,
        ceremony: state.ceremony,
        topReinforcers: topReinforcers().slice(0, 5).map(function (t) {
          return { name: t.name, points: t.points };
        }),
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins,
        totalVotes: state.totalVotes,
        ion: D.ion, ionClaims: D.ionClaims, overflows: D.overflows,
        meltdownLosses: D.meltdownLosses, lastIgnite: D.lastIgnite,
        blastVotes: D.blastVotes, marchVotes: D.marchVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        brace: D.brace ? D.brace.count : null,
        braceWins: D.braceWins, hazardWins: D.hazardWins,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        stormCalls: D.stormCalls,
        topStormSpotter: (function () { var t = topOf(D.stormSpotters, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        stormLosses: D.stormLosses,
        rally: D.rally ? D.rally.count : null, rallyTarget: D.rallyTarget,
        rallyWins: D.rallyWins, rallyUsed: D.rallyUsed,
        goldenPending: D.goldenPending, aegisClaims: D.aegisClaims,
        giftsSeen: D.giftsSeen, aegisShield: D.shield,
        shieldedPenalties: D.shieldedPenalties,
        crew: (function () { var o = {}; for (var n in D.crew)
          o[n] = { xp: D.crew[n].xp, rank: D.crew[n].rank }; return o; })(),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })()
      };
    },
    reset: function () {
      var keepScore = { titansDown: 0, levelsCleared: 0, wipes: 0, campaignWins: 0 };
      state = freshState();
      Object.keys(keepScore).forEach(function (k) { state[k] = keepScore[k]; });
      store.clear();
      setupLevel(1, false);
      resetDepthAll();
    }
  });
})();


/* ===== PASS-2 JUICE LAYER (visual/audio only — scoring, event mapping,
   persistence and test sequences untouched) ===== */
(function () {
  'use strict';
  var CFG = {"scene": "ml-scene", "lb": "ml-leaderboard", "anchor": [0.5, 0.52], "promptTop": 14, "accent": "#c2410c", "accent2": "#fed7aa", "glow": "rgba(251,146,60,.34)", "card": "rgba(67,20,7,.95)", "vig": "rgba(194,65,12,.6)", "palette": ["#fdba74", "#fb923c", "#facc15", "#ffffff", "#f87171"], "glyphs": ["\ud83d\ude80", "\u2b50", "\ud83e\ude96", "\ud83d\udca5"], "shape": "rect", "gravity": 0.26, "burstUp": 5, "amb": [1, -0.12], "ambGlyph": false, "wave": "sawtooth", "scale": [294, 349, 392, 466, 587], "special": "beam", "stampWord": "STRIKE!", "prompt": "\ud83d\udcac VOTE 1 OR 2 AT EVERY GATE!", "tips": ["\ud83e\ude96 Voting enlists you as a soldier!", "\ud83c\udf81 Large gift = ORBITAL STRIKE!", "\ud83d\udc79 Drop the Titan Walker to win!", "\u2764\ufe0f Likes raise morale!"], "attractTitle": "\ud83d\udd34 MARS LEGION", "mood0": "\ud83e\ude96 Legion: marching", "comboWords": ["MARCHING!", "CHARGING!", "LEGION ROARS!", "MARS FEVER!"], "labels": {"small": "{n} \u2014 reinforcements! \ud83e\ude96", "medium": "{n} \u2014 DROP POD! \ud83d\ude80", "large": "{n} \u2014 ORBITAL STRIKE!! \u2604\ufe0f", "like": "morale + \u2764\ufe0f", "comment": "{n} votes \ud83d\uddf3\ufe0f", "follow": "{n} enlists \ud83e\ude96", "share": "{n} enlists \ud83e\ude96", "join": "{n} landed \ud83d\udd34"}, "mood": "return s.phase==='boss'?(s.bossHp<=s.bossMax*0.25?'\ud83e\ude96 Legion: \ud83e\udd29 TITAN FALLING!':'\ud83e\ude96 Legion: \ud83d\ude24 fighting the Titan!'):s.soldiers<=5?'\ud83e\ude96 Legion: \ud83d\ude31 thin ranks!':'\ud83e\ude96 Legion: \ud83d\ude0e marching';", "tension": "if(s.phase==='boss'&&s.bossHp<=s.bossMax*0.2&&p.bossHp>s.bossHp)return['titan-low','\ud83d\udc79 TITAN AT '+s.bossHp+' HP \u2014 FINISH IT!!','warm']; if(s.soldiers<=4&&s.phase!=='ceremony'&&p.soldiers>s.soldiers)return['thin','\ud83e\ude96 Only '+s.soldiers+' soldiers standing \u2014 gifts = reinforcements!','alarm']; var v=Math.abs(s.votes['1']-s.votes['2']); if(s.phase==='vote'&&v<=1&&(s.votes['1']+s.votes['2'])>=3)return['vote-close','\ud83d\uddf3\ufe0f Gate vote is NECK AND NECK \u2014 '+s.votes['1']+' vs '+s.votes['2']+'!','warm']; return null;", "celebrate": "if(s.titansDown>p.titansDown)return['\ud83d\udc79 TITAN DOWN!','Level '+s.level+' cleared with '+s.soldiers+' soldiers standing \u2014 Titans down: '+s.titansDown+'. Harder level incoming!']; if(s.wipes>p.wipes)return['\ud83d\udc80 LEGION WIPED','Back to level 1 \u2014 Titans down: '+s.titansDown+' \u00b7 wipes: '+s.wipes+'. Vote smarter, soldiers!',true]; return null;"};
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


/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // mars horizon: mesas, dome habitat, antenna
  poly([[320,1645],[430,1545],[610,1545],[690,1645]],'rgba(124,45,18,.9)');
  poly([[820,1645],[900,1575],[1030,1575],[1070,1645]],'rgba(67,20,7,.9)');
  E(920,1628,105,62,'rgba(254,215,170,.9)'); E(920,1628,88,50,'rgba(251,146,60,.55)'); R(895,1605,50,42,16,'#7c2d12');
  L(400,1645,400,1490,8,'#d6d3d1'); L(400,1490,470,1452,6,'#d6d3d1'); C(475,1450,8,(Math.sin(t*4)>0)?'#ef4444':'#7f1d1d');
  C(1015,1468,26,'#fdba74'); C(1002,1460,22,'rgba(43,10,18,.5)');
  ground(1645,'#c2410c','#431407','rgba(254,215,170,.32)');
  crater(520,1765,95); crater(880,1848,120); crater(690,1705,58);
  rock(420,1835,54); rock(1010,1775,44); rock(620,1862,36);
  rover(790,1798,1,t);
  astronaut(610,1818,1,t); astronaut(455,1842,.82,t+2);
  L(685,1818,685,1708,7,'#e7e5e4'); poly([[685,1708],[745,1726],[685,1748]],'#dc2626'); T('★',706,1738,26,'#fff');
  for(var i=0;i<22;i++)E(330+((i*181)%720),1470+((i*47)%120),3,3,'rgba(255,255,255,.5)');
  sign(185,1621,310,66,'🚀 LEGION BASE','#431407','#fed7aa'); // PASS-22 clear-zone sign, drawn last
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
