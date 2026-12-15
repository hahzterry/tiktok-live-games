/* Brick Box — cooperative block-stacking. Every comment drops a block with
   the commenter's photo; fill the glass box to the TOP line (100%). */
(function () {
  'use strict';

  // ------------------------------------------------------------ SETTINGS
  var SETTINGS = {
    gameId: '044-brick-box',
    fillPerComment: 1,        // % fill per normal block (configurable)
    bigWord: 'BIG',           // comment word for a double-size block
    bigBlockFill: 2,          // % fill of a BIG block (2x the normal block)
    bigCooldownMs: 60000,     // BIG once per minute per viewer
    likesPerGolden: 20,       // likes per golden bonus block
    goldenBlockFill: 2,       // % fill of a golden block
    smallGiftBlocks: 3,       // small gift = 3 blocks at once
    mediumGiftBlocks: 5,      // medium gift = crane drop of 5 blocks in a row
    largeGiftBoost: 10,       // large gift = builder boost, +% fill instantly
    shareBlocks: 1,           // share = +1 block
    followBlocks: 2,          // follow = +2 blocks, gold
    maxDropsPerSec: 5,        // global drop cap; excess drops queue
    celebrationMs: 20000,     // celebration before auto-reset (real stream: 20s)
    wobbleEnabled: false,     // wobble hazard: OFF by default
    wobbleTopplePercent: 5,   // fill lost when a wobble topples the top of the pile
    ambientIntervalMs: 15000, // ambient NPC block interval when the room is idle
    ambientWhenIdleMs: 15000, // no human event for this long = idle room
    maxLiveBlocks: 60,        // simulated falling blocks cap; the settled pile
                              // below is frozen as static bands, not simulated
    boxInnerHeightPx: 860,    // must match #bb-box height in style.css
    topLineYPx: 70,           // TOP line offset from the top of the box
    leaderboardRows: 5
  };

  // ------------------------------------------------------------ state
  var state = {
    phase: 'building',        // 'building' | 'celebrating'
    fill: 0,                  // 0-100
    blocks: 0,                // blocks settled this box
    boxNumber: 1,
    boxesCompleted: 0,
    contributors: {},         // name -> {viewer, blocks, gold}
    contribOrder: [],
    bands: [],                // settled pile bands, bottom-up: {color, owner}
    celebrationStartedAt: 0,
    celebrationEndsAt: 0,
    coCompleters: [],
    totalLikes: 0,
    totalGifts: 0,
    totalComments: 0,
    totalShares: 0,
    totalFollows: 0,
    likeAcc: 0,
    lastLiker: null,
    lastHumanAt: Date.now(),
    lastAmbientAt: 0,
    lastWobbleBand: 0
  };
  var store = TikLive.createStore(SETTINGS.gameId);
  var feed = TikLive.feed(5);
  var queueFx = TikLive.createQueue({ minGapMs: 200 });
  var bigCooldowns = TikLive.createCooldowns();
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var likeMeter = TikLive.createLikeMeter(500, function (batch) {
    state.likeAcc += batch;
    while (state.likeAcc >= SETTINGS.likesPerGolden) {
      state.likeAcc -= SETTINGS.likesPerGolden;
      dropBlock({ viewer: state.lastLiker || TikLive.viewerFrom('Likes'), gold: true, fill: D.mode === 'gold' ? 3 : SETTINGS.goldenBlockFill, source: 'golden like block' }); // depth: GOLD plan golden +3
    }
  });

  var falling = [];           // live falling blocks {spec, x, y, vy, rot, vr, el, w, h}
  var pendingDrops = [];      // queued block specs waiting on the 5/sec cap
  var dropsThisSecond = 0;
  var dropWindowStart = Date.now();
  var lastThunkAt = 0;
  var npcIdx = 0;
  var npcNames = ['Bobo', 'Pip', 'Momo', 'Ziggy'];

  var boxEl = document.getElementById('bb-box');
  var pileEl = document.getElementById('bb-pile');
  var fallingEl = document.getElementById('bb-falling');
  var heroEl = document.getElementById('bb-hero');
  var fxEl = document.getElementById('bb-fx');
  var celebrateEl = document.getElementById('bb-celebrate');
  document.getElementById('bb-feed').appendChild(feed.root);
  document.getElementById('bb-top').appendChild(board.root);

  /* ---- DEPTH PASS (bespoke build site): MIXER pressure charged by chat —
     POUR at 60-99 pours concrete (+8% fill), 100 unspent is a MIXER BURST
     (-8% fill topples off); TOWER vs GOLD build-plan vote, first to 3
     (tower: BIG blocks +3% fill; gold: golden blocks +3%, follow gold +2)
     for 45s; periodic TREMOR (also chat-summoned QUAKE) vs BRACE x3 or
     -10% topples; REBUILD x3 comeback (+10%) when a topple knocks the
     pile 8%+ below its peak; a GOLDEN BRICK to claim (BRICK, +6%) every
     5 gifts; Build Crew XP ranks persisted in localStorage. Fill bonuses
     earned during the celebration are banked into the next box. ---- */
  var CREW_KEY = TikLive.roomKey('044-brick-box-build-crew');
  var D = { mixer: 0, pours: 0, bursts: 0, burstUntil: 0, banked: 0, bankedBy: null,
    towerVotes: 0, goldVotes: 0, mode: null, modeUntil: 0, voters: {},
    quakes: 0, lastQuakeAt: 0, hazardUntil: 0, brace: null, braceWins: 0, quakeWins: 0,
    nextQuakeAt: Date.now() + 50000, quakeCallers: {},
    peak: 0, rebuild: null, rebuildSaves: 0, rebuildUsed: false,
    bricksPending: 0, bricksClaimed: 0, crew: {}, rankUps: 0, chargeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.crew = savedCrew; } catch (e) { D.crew = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Apprentice', 'Bricklayer', 'Foreman', 'Site Boss', 'Master Builder'];
  var RANK_SHORT = ['Appr.', 'Brick', 'Fore', 'Boss', 'Master'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.crew)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.crew[viewer.name] || (D.crew[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ viewer: null, text: '🏆 ' + viewer.name + ' is now a ' + RANK_NAMES[b.rank] + ' of the Build Crew!' }); }
    saveCrew();
  }
  function topOf(map, withRank) {
    var best = null;
    for (var n in map) { var v = withRank ? map[n].xp : map[n];
      if (!best || v > best.v) best = { name: n, v: v, rank: withRank ? RANK_NAMES[map[n].rank] : null,
        rankShort: withRank ? RANK_SHORT[map[n].rank] : null }; }
    return best;
  }
  function reduceFill(n) {
    state.fill = Math.max(0, state.fill - n);
    var keep = Math.floor(state.fill / 5);
    if (state.bands.length > keep) state.bands.splice(keep, state.bands.length - keep);
    boxEl.classList.remove('wobble');
    void boxEl.offsetWidth;
    boxEl.classList.add('wobble');
    renderPile(); renderHud();
  }
  function addFillBonus(n, viewer) {
    if (state.phase === 'celebrating') {
      D.banked = Math.max(0, Math.min(55, D.banked + n));
      if (n > 0 && viewer) D.bankedBy = viewer;
    } else if (n > 0) { applyFill(n, viewer || TikLive.viewerFrom('Crew')); renderHud(); }
    else if (n < 0) reduceFill(-n);
  }
  function checkComeback() {
    if (D.rebuild || D.rebuildUsed || state.phase !== 'building') return;
    if (D.peak < 25 || state.fill > D.peak - 8) return;
    D.rebuild = { by: {}, count: 0 };
    feed.push({ viewer: null, text: '🧱 The pile slumped to ' + Math.round(state.fill) +
      '% from its ' + Math.round(D.peak) + '% peak — chat: REBUILD x3 to shore it back up (+10%)!' });
  }
  function addCharge(n) {
    if (D.mixer + n >= 100) {
      D.mixer = 0; D.bursts++; D.burstUntil = Date.now() + 8000;
      addFillBonus(-8, null);
      feed.push({ viewer: null, text: '💥 MIXER BURST! The pressure hit 100 unspent — concrete splatters and 8% topples off!' });
      TikLive.audio.thud();
      checkComeback();
    } else D.mixer += n;
  }
  function startQuake(caller) {
    var now = Date.now();
    D.lastQuakeAt = now; D.hazardUntil = now + 15000; D.quakes++;
    D.nextQuakeAt = now + 60000;
    D.brace = { by: {}, count: 0 };
    if (caller) D.quakeCallers[caller] = (D.quakeCallers[caller] || 0) + 1;
    feed.push({ viewer: null, text: '🫨 TREMOR' + (caller ? ' (summoned by ' + caller + ')' : '') +
      ' — the pile is shaking! Chat: BRACE x3 or 10% topples off!' });
    TikLive.audio.thud();
  }
  function resetDepthAll() {
    D.mixer = 0; D.pours = 0; D.bursts = 0; D.burstUntil = 0; D.banked = 0; D.bankedBy = null;
    D.towerVotes = 0; D.goldVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.quakes = 0; D.lastQuakeAt = 0; D.hazardUntil = 0; D.brace = null; D.braceWins = 0; D.quakeWins = 0;
    D.nextQuakeAt = Date.now() + 50000; D.quakeCallers = {};
    D.peak = 0; D.rebuild = null; D.rebuildSaves = 0; D.rebuildUsed = false;
    D.bricksPending = 0; D.bricksClaimed = 0; D.crew = {}; D.rankUps = 0; D.chargeAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
  }
  var dEls = { mixer: document.getElementById('d-mixer'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.burstUntil) set(dEls.mixer, '💥 BURST!', 'd-bad');
    else set(dEls.mixer, D.mixer >= 60 ? '🌀 POUR ' + D.mixer + '!' : '🌀 mixer ' + D.mixer + '/60',
      D.mixer >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🏗️TOWER ' + D.towerVotes + '·⭐GOLD ' + D.goldVotes +
      (D.mode === 'tower' ? ' 🏗️' : D.mode === 'gold' ? ' ⭐' : ''), D.mode ? 'd-ready' : '');
    if (D.rebuild) set(dEls.context, '🧱 REBUILD ' + D.rebuild.count + '/3!', 'd-ready');
    else if (Date.now() < D.hazardUntil) set(dEls.context,
      '🫨 BRACE ' + (D.brace ? D.brace.count : 0) + '/3', 'd-bad');
    else if (D.bricksPending > 0) set(dEls.context, '🧱 BRICK ×' + D.bricksPending + '!', 'd-ready');
    else set(dEls.context, '🧱 brick ' + (state.totalGifts % 5) + '/5 gifts', '');
    var top = topOf(D.crew, true);
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rankShort + '·' + top.v + 'XP'
      : '🏆 Build Crew XP', '');
  }

  var PILE_MAX_H = SETTINGS.boxInnerHeightPx - SETTINGS.topLineYPx; // 950
  var BAND_H = Math.floor(PILE_MAX_H / 20); // one band per 5% fill

  // ------------------------------------------------------------ helpers
  function viewerObj(ev) {
    var v = TikLive.viewerFrom(ev.viewer.name);
    v.photoUrl = ev.viewer.photoUrl || '';
    return v;
  }
  function markHuman() { state.lastHumanAt = Date.now(); }
  function creditContributor(viewer, gold) {
    var name = viewer.name;
    if (!state.contributors[name]) {
      state.contributors[name] = { viewer: viewer, blocks: 0, gold: 0 };
      state.contribOrder.push(name);
    }
    state.contributors[name].blocks++;
    if (gold) state.contributors[name].gold++;
  }
  function pileHeightPx() { return (state.fill / 100) * PILE_MAX_H; }
  function pileTopY() { return SETTINGS.boxInnerHeightPx - pileHeightPx(); }

  function shade(hex, f) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return hex;
    var n = parseInt(m[1], 16), out = '#';
    [16, 8, 0].forEach(function (sh) {
      var v = Math.max(0, Math.min(255, Math.round(((n >> sh) & 255) * f)));
      out += ('0' + v.toString(16)).slice(-2);
    });
    return out;
  }
  function renderPile() {
    // Static bands: one per 5% of fill, bottom-up, coloured by the dropper.
    // Each band renders as a course of toy bricks (studs, bevels, offset joints).
    var html = '';
    for (var i = 0; i < state.bands.length; i++) {
      var b = state.bands[i];
      html += '<div class="bb-band" style="height:' + BAND_H + 'px">';
      var bricks = 6, off = i % 2;
      for (var k = 0; k < bricks; k++) {
        var f = [1, .86, 1.12, .94, 1.05, .9][(k + off) % 6];
        html += '<span class="bb-brick" style="background-color:' + shade(b.color, f) + '"></span>';
      }
      html += '<span class="bb-band-owner">' + TikLive.escapeHtml((b.owner || '?').charAt(0).toUpperCase()) + '</span></div>';
    }
    pileEl.innerHTML = html;
    pileEl.style.height = (state.bands.length * BAND_H) + 'px';
  }
  function renderHud() {
    document.getElementById('bb-boxnum').textContent = '#' + state.boxNumber;
    document.getElementById('bb-blocks').textContent = String(state.blocks);
    document.getElementById('bb-completed').textContent = String(state.boxesCompleted);
    document.getElementById('bb-fill-num').textContent = Math.round(state.fill) + '%';
    document.getElementById('bb-fill-fill').style.width = Math.round(state.fill) + '%';
    var rows = state.contribOrder
      .map(function (n) { return state.contributors[n]; })
      .sort(function (a, b) { return b.blocks - a.blocks; })
      .slice(0, SETTINGS.leaderboardRows)
      .map(function (c) { return { name: c.viewer.name, photoUrl: c.viewer.photoUrl || '', value: c.blocks, color: c.viewer.color }; });
    board.render(rows);
  }
  function heroTap() {
    heroEl.classList.remove('tap');
    void heroEl.offsetWidth;
    heroEl.classList.add('tap');
    setTimeout(function () { heroEl.classList.remove('tap'); }, 450);
  }
  function heroCheer() {
    heroEl.classList.add('cheer');
    setTimeout(function () { heroEl.classList.remove('cheer'); }, 2500);
  }
  function confetti(n) {
    var colors = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
    for (var i = 0; i < n; i++) {
      (function (i) {
        setTimeout(function () {
          var s = document.createElement('span');
          s.className = 'bb-confetti';
          s.style.left = (5 + Math.random() * 90) + '%';
          s.style.background = colors[i % colors.length];
          s.style.animationDelay = (Math.random() * 0.4) + 's';
          fxEl.appendChild(s);
          setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 3200);
        }, i * 40);
      })(i);
    }
  }
  function save() {
    store.save({
      fill: Math.round(state.fill), boxNumber: state.boxNumber,
      boxesCompleted: state.boxesCompleted, blocks: state.blocks,
      contributors: state.contribOrder.slice(0, 20).map(function (n) {
        return { name: n, blocks: state.contributors[n].blocks };
      })
    });
  }
  function restore() {
    var saved = store.load(60 * 60 * 1000);
    if (!saved) return;
    state.fill = Math.max(0, Math.min(100, Number(saved.fill) || 0));
    state.boxNumber = Number(saved.boxNumber) || 1;
    state.boxesCompleted = Number(saved.boxesCompleted) || 0;
    state.blocks = Number(saved.blocks) || 0;
    (saved.contributors || []).forEach(function (c) {
      var v = TikLive.viewerFrom(c.name);
      state.contributors[c.name] = { viewer: v, blocks: c.blocks || 0, gold: 0 };
      state.contribOrder.push(c.name);
    });
    // Rebuild pile bands from the restored fill (band owners unknown after a
    // reload, so bands render in a neutral toy-block palette).
    var palette = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'];
    var bandCount = Math.floor(state.fill / 5);
    for (var i = 0; i < bandCount; i++) {
      state.bands.push({ color: palette[i % palette.length], owner: '?' });
    }
  }

  // ------------------------------------------------------------ ART (presentation only)
  var art = { mood: 'wave', moodUntil: Date.now() + 2600, parts: [], craneUntil: 0, boostUntil: 0 };
  function setMood(m, ms) { art.mood = m; art.moodUntil = Date.now() + (ms || 2000); }
  function dust(x, y, n, colors) {
    for (var i = 0; i < n; i++) art.parts.push({
      x: x + (Math.random() - .5) * 130, y: y + (Math.random() - .5) * 24,
      vx: (Math.random() - .5) * 4.4, vy: -1 - Math.random() * 3.2,
      r: 3 + Math.random() * 7, life: .8, decay: .02 + Math.random() * .02,
      c: colors[i % colors.length], conf: false, rot: Math.random() * 6.3
    });
  }
  function confettiBurst(n) {
    var colors = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#fde68a'];
    for (var i = 0; i < n; i++) art.parts.push({
      x: 80 + Math.random() * 870, y: -30 - Math.random() * 220,
      vx: (Math.random() - .5) * 2.4, vy: 2.4 + Math.random() * 3,
      r: 6 + Math.random() * 8, life: 1, decay: .0035 + Math.random() * .004,
      c: colors[i % colors.length], conf: true, rot: Math.random() * 6.3
    });
  }
  (function drawSite() {
    var cv = document.getElementById('bb-canvas'); if (!cv) return;
    var ctx = cv.getContext('2d'), W = 1032, H = 980;
    var clouds = [{ x: 140, y: 90, s: 1, v: 7 }, { x: 560, y: 58, s: .75, v: 10 }, { x: 880, y: 130, s: 1.15, v: 6 }, { x: 330, y: 170, s: .6, v: 12 }];
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function ell(x, y, rx, ry, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.3); ctx.fill(); }
    function circ(x, y, r, c) { ell(x, y, r, r, c); }
    function limb(x, y, x2, y2, w, c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); }
    function brickStack(x, y, cols, rows, s) {
      var colsC = ['#ef4444', '#f59e0b', '#3b82f6', '#22c55e', '#a855f7', '#ec4899'];
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        var bx = x + c * 46 * s + (r % 2) * 14 * s, by = y - r * 30 * s;
        rr(bx, by, 42 * s, 27 * s, 5 * s); ctx.fillStyle = colsC[(r * cols + c) % colsC.length]; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.4)'; rr(bx + 4 * s, by + 3 * s, 34 * s, 6 * s, 3 * s); ctx.fill();
        circ(bx + 13 * s, by + 13 * s, 5 * s, 'rgba(255,255,255,.35)'); circ(bx + 29 * s, by + 13 * s, 5 * s, 'rgba(255,255,255,.35)');
      }
    }
    function cone(x, y, s) {
      ell(x, y + 4, 34 * s, 8 * s, 'rgba(0,0,0,.22)');
      ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.moveTo(x - 24 * s, y); ctx.lineTo(x, y - 72 * s); ctx.lineTo(x + 24 * s, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - 15 * s, y - 26 * s); ctx.lineTo(x + 15 * s, y - 26 * s); ctx.lineTo(x + 10 * s, y - 44 * s); ctx.lineTo(x - 10 * s, y - 44 * s); ctx.closePath(); ctx.fill();
      rr(x - 32 * s, y - 4 * s, 64 * s, 10 * s, 4 * s); ctx.fillStyle = '#c2410c'; ctx.fill();
    }
    function builder(x, y, t, mood, opt) {
      var tap = heroEl.classList.contains('tap'), build = heroEl.classList.contains('build') || Date.now() < art.boostUntil;
      var cheer = heroEl.classList.contains('cheer') || mood === 'celebrate';
      var bob = Math.sin(t * 2.4 + (opt.phase || 0)) * 4, jump = cheer ? Math.abs(Math.sin(t * 7)) * -24 : 0;
      ctx.save(); ctx.translate(x, y + bob + jump); ctx.scale(opt.flip ? -1 : 1, 1);
      ell(0, 196 - bob - jump, 92, 17, 'rgba(0,0,0,.28)');
      limb(-28, 96, -40, 166, 38, opt.pants); limb(30, 96, 44, 166, 38, opt.pants2);
      ctx.fillStyle = '#78350f'; rr(-74, 158, 64, 29, 12); ctx.fill(); rr(16, 158, 64, 29, 12); ctx.fill();
      ctx.fillStyle = '#451a03'; rr(-74, 180, 64, 9, 4); ctx.fill(); rr(16, 180, 64, 9, 4); ctx.fill();
      // torso: shirt + hi-vis vest
      var g = ctx.createLinearGradient(-66, 0, 68, 0); g.addColorStop(0, opt.shirt); g.addColorStop(1, opt.shirt2);
      rr(-66, -50, 134, 156, 40); ctx.fillStyle = g; ctx.fill();
      ctx.fillStyle = opt.vest; ctx.beginPath(); ctx.moveTo(-66, -50); ctx.lineTo(-18, -50); ctx.lineTo(-26, 106); ctx.lineTo(-62, 106); ctx.quadraticCurveTo(-70, 30, -66, -50); ctx.fill();
      ctx.beginPath(); ctx.moveTo(68, -50); ctx.lineTo(20, -50); ctx.lineTo(28, 106); ctx.lineTo(64, 106); ctx.quadraticCurveTo(72, 30, 68, -50); ctx.fill();
      ctx.fillStyle = '#e2e8f0'; rr(-64, 22, 40, 15, 5); ctx.fill(); rr(26, 22, 40, 15, 5); ctx.fill();
      rr(-62, 62, 38, 13, 5); ctx.fill(); rr(26, 62, 38, 13, 5); ctx.fill();
      circ(0, -16, 15, '#f8fafc'); ctx.fillStyle = '#dc2626'; ctx.font = '900 17px system-ui'; ctx.textAlign = 'center'; ctx.fillText(opt.badge, 0, -10);
      // tool belt
      ctx.fillStyle = '#92400e'; rr(-68, 92, 138, 24, 9); ctx.fill();
      rr(-52, 108, 34, 38, 7); ctx.fillStyle = '#b45309'; ctx.fill(); rr(24, 108, 34, 38, 7); ctx.fill();
      circ(0, 104, 13, '#fbbf24'); ctx.fillStyle = '#78350f'; rr(-8, 98, 16, 12, 3); ctx.fill();
      limb(-40, 104, -34, 76, 7, '#94a3b8'); circ(-33, 72, 8, '#dc2626');
      // arms: hammer arm (right) animated
      var swing = build ? Math.sin(t * 26) * .9 : tap ? Math.sin(Math.min(1, (t % .45) / .45) * 3.14) * -1.1 : 0;
      var wave = mood === 'wave' || cheer;
      if (opt.hammer) {
        var hx = wave ? 112 : 104, hy = wave ? -112 + Math.sin(t * 9) * 14 : 30 + swing * 44;
        limb(60, -30, hx, hy, 36, opt.shirt); circ(hx, hy, 22, opt.skin);
        if (!wave) { ctx.save(); ctx.translate(hx, hy); ctx.rotate(-.7 + swing * .8);
          rr(-6, -76, 13, 80, 6); ctx.fillStyle = '#b45309'; ctx.fill();
          rr(-30, -104, 62, 34, 8); ctx.fillStyle = '#64748b'; ctx.fill();
          ctx.fillStyle = '#94a3b8'; rr(-30, -104, 62, 11, 5); ctx.fill();
          ctx.restore(); }
        limb(-60, -30, cheer ? -112 : -96, cheer ? -100 + Math.cos(t * 9) * 12 : 56, 36, opt.shirt);
        circ(cheer ? -112 : -96, cheer ? -100 + Math.cos(t * 9) * 12 : 60, 21, opt.skin);
      } else {
        // blueprint worker: both hands hold a plan
        limb(-60, -30, -52, 44, 34, opt.shirt); limb(60, -30, 54, 44, 34, opt.shirt);
        ctx.save(); ctx.translate(0, 52); ctx.rotate(Math.sin(t * 1.8) * .05);
        rr(-76, -34, 152, 96, 8); ctx.fillStyle = '#eff6ff'; ctx.fill();
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 4; rr(-76, -34, 152, 96, 8); ctx.stroke();
        ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 3;
        for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-62, -14 + i * 20); ctx.lineTo(62, -14 + i * 20); ctx.stroke(); }
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 5; rr(-34, -22, 68, 66, 4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-34, 12); ctx.lineTo(34, 12); ctx.stroke();
        ctx.restore();
        circ(-62, 48, 19, opt.skin); circ(62, 48, 19, opt.skin);
      }
      // head + face
      var fg = ctx.createRadialGradient(-20, -138, 12, 0, -106, 70); fg.addColorStop(0, opt.skinL); fg.addColorStop(1, opt.skin);
      circ(0, -104, 60, fg);
      circ(-54, -104, 12, opt.skin); circ(54, -104, 12, opt.skin);
      if (opt.beard) { ctx.fillStyle = '#4a2c17'; ctx.beginPath(); ctx.ellipse(0, -66, 46, 34, 0, 0, 3.14); ctx.fill();
        ctx.fillStyle = opt.skinL; ctx.beginPath(); ctx.ellipse(0, -76, 30, 18, 0, 0, 3.14); ctx.fill(); }
      var blink = (t % 3.1 + (opt.phase || 0)) % 3.1 > 2.94;
      if (blink || cheer || mood === 'happy') {
        ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(-24, -106, 12, 3.3, 6.1); ctx.stroke(); ctx.beginPath(); ctx.arc(24, -106, 12, 3.3, 6.1); ctx.stroke();
        ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.ellipse(0, -74, 18, cheer ? 16 : 11, 0, 0, 3.14); ctx.fill();
        ctx.fillStyle = '#fff'; rr(-16, -76, 32, 8, 3); ctx.fill();
      } else {
        circ(-24, -108, 11.5, '#fff'); circ(24, -108, 11.5, '#fff');
        circ(-21, -106, 6, '#1f2937'); circ(27, -106, 6, '#1f2937');
        circ(-23, -109, 2.3, '#fff'); circ(25, -109, 2.3, '#fff');
        ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-38, -130); ctx.lineTo(-12, -134); ctx.moveTo(12, -134); ctx.lineTo(38, -130); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -84, 19, .25, 2.9); ctx.stroke();
      }
      ell(-40, -86, 12, 7.5, 'rgba(244,114,182,.5)'); ell(40, -86, 12, 7.5, 'rgba(244,114,182,.5)');
      circ(0, -94, 5, '#c97b4a');
      // hard hat
      ctx.fillStyle = opt.hat; ctx.beginPath(); ctx.ellipse(0, -140, 64, 48, 0, 3.14, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(-24, -162, 26, 13, -.5, 0, 6.3); ctx.fill();
      rr(-14, -196, 28, 34, 10); ctx.fillStyle = opt.hat; ctx.fill();
      ell(0, -138, 78, 15, opt.hatD);
      circ(0, -158, 14, '#fff'); ctx.fillStyle = '#dc2626'; ctx.font = '900 16px system-ui'; ctx.textAlign = 'center'; ctx.fillText(opt.badge, 0, -152);
      ctx.restore();
    }
    function frame(now) {
      var t = now / 1000;
      var mood = now < art.moodUntil ? art.mood : (state.phase === 'celebrating' ? 'celebrate' : 'idle');
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#38bdf8'); g.addColorStop(.55, '#bae6fd'); g.addColorStop(.82, '#fef3c7'); g.addColorStop(1, '#fde68a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // sun
      ctx.save(); ctx.translate(942, 92); ctx.rotate(t * .05);
      ctx.fillStyle = 'rgba(253,224,71,.5)';
      for (var i = 0; i < 12; i++) { ctx.rotate(6.283 / 12); ctx.beginPath(); ctx.moveTo(52, -11); ctx.lineTo(92, 0); ctx.lineTo(52, 11); ctx.closePath(); ctx.fill(); }
      ctx.restore(); circ(942, 92, 50, '#fde047'); circ(942, 92, 40, '#fef08a');
      circ(928, 84, 5, '#a16207'); circ(956, 84, 5, '#a16207');
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(942, 96, 17, .3, 2.85); ctx.stroke();
      ell(916, 98, 8, 5, 'rgba(244,114,182,.65)'); ell(968, 98, 8, 5, 'rgba(244,114,182,.65)');
      clouds.forEach(function (c) {
        var cx = ((c.x + t * c.v) % (W + 260)) - 130;
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ell(cx, c.y, 62 * c.s, 30 * c.s, 'rgba(255,255,255,.92)'); ell(cx - 44 * c.s, c.y + 10 * c.s, 42 * c.s, 23 * c.s, 'rgba(255,255,255,.92)');
        ell(cx + 46 * c.s, c.y + 9 * c.s, 46 * c.s, 24 * c.s, 'rgba(255,255,255,.92)'); ell(cx + 4 * c.s, c.y - 20 * c.s, 40 * c.s, 27 * c.s, 'rgba(255,255,255,.95)');
      });
      // birds
      ctx.strokeStyle = 'rgba(30,58,138,.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (var b = 0; b < 4; b++) { var bx = ((b * 270 + t * 34) % (W + 120)) - 60, by = 150 + b * 44 + Math.sin(t * 3 + b) * 8, flap = Math.sin(t * 9 + b * 2) * 9;
        ctx.beginPath(); ctx.moveTo(bx - 17, by + flap); ctx.quadraticCurveTo(bx - 6, by - 8, bx, by); ctx.quadraticCurveTo(bx + 6, by - 8, bx + 17, by + flap); ctx.stroke(); }
      // distant skyline + hills
      ctx.fillStyle = '#93c5fd';
      [[0, 560, 90, 340], [86, 620, 70, 280], [880, 590, 84, 310], [958, 540, 74, 360]].forEach(function (bd) {
        ctx.fillRect(bd[0], bd[1], bd[2], bd[3]);
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        for (var wy = bd[1] + 26; wy < bd[1] + bd[3] - 20; wy += 44) for (var wx = bd[0] + 14; wx < bd[0] + bd[2] - 12; wx += 30) ctx.fillRect(wx, wy, 15, 20);
        ctx.fillStyle = '#93c5fd';
      });
      ctx.fillStyle = '#86c98f'; ctx.beginPath(); ctx.moveTo(0, 900); ctx.quadraticCurveTo(240, 838, 520, 892); ctx.quadraticCurveTo(800, 940, W, 884); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      // PASS-19: full city skyline behind the glass box + water tower + far crane
      (function () {
        var towers = [[196, 470, 86], [292, 392, 74], [376, 520, 92], [478, 428, 80], [568, 548, 96],
                      [674, 408, 76], [760, 500, 88], [150, 580, 62], [842, 586, 58]];
        towers.forEach(function (bd, i) {
          ctx.fillStyle = i % 2 ? 'rgba(125,170,225,.85)' : 'rgba(147,197,253,.9)';
          ctx.fillRect(bd[0], bd[1], bd[2], 900 - bd[1]);
          ctx.fillStyle = 'rgba(59,110,180,.8)'; ctx.fillRect(bd[0], bd[1], bd[2], 12);
          for (var wy = bd[1] + 30; wy < 884; wy += 46) for (var wx = bd[0] + 13; wx < bd[0] + bd[2] - 14; wx += 30) {
            var lit = ((wx * 7 + wy * 13) % 5) < 2;
            ctx.fillStyle = lit ? 'rgba(253,224,171,.95)' : 'rgba(255,255,255,.55)';
            ctx.fillRect(wx, wy, 15, 21);
          }
        });
        // water tower silhouette, centre-left skyline
        limb(430, 560, 408, 452, 9, 'rgba(100,116,139,.9)'); limb(486, 560, 508, 452, 9, 'rgba(100,116,139,.9)');
        ell(458, 438, 54, 40, '#b45309'); ctx.fillStyle = '#92400e';
        ctx.beginPath(); ctx.moveTo(404, 424); ctx.lineTo(458, 384); ctx.lineTo(512, 424); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff7ed'; ctx.font = '900 21px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BRICK', 458, 446);
        // distant second crane, right skyline (slow slew)
        var sway = Math.sin(t * .24) * 26;
        limb(806, 640, 806, 300, 10, 'rgba(180,120,40,.75)');
        limb(806, 300, 806 + 190 + sway, 282, 9, 'rgba(217,119,6,.75)');
        limb(806, 300, 806 - 74, 292, 9, 'rgba(217,119,6,.75)');
        limb(806 + 150 + sway, 286, 806 + 150 + sway, 392 + Math.sin(t * .9) * 10, 4, 'rgba(68,64,60,.8)');
        rr(806 + 128 + sway, 392 + Math.sin(t * .9) * 10, 44, 30, 6); ctx.fillStyle = 'rgba(120,113,108,.9)'; ctx.fill();
        circ(806, 292, 8, Math.sin(t * 4) > 0 ? '#ef4444' : '#991b1b');
      })();
      // crane (left tower, jib over the box)
      var craneOn = now < art.craneUntil;
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 13; ctx.lineCap = 'round';
      limb(96, 920, 96, 120, 15, '#d97706'); limb(148, 920, 148, 120, 15, '#d97706');
      ctx.lineWidth = 7; ctx.strokeStyle = '#b45309';
      for (var cy = 880; cy > 150; cy -= 62) { ctx.beginPath(); ctx.moveTo(96, cy); ctx.lineTo(148, cy - 62); ctx.moveTo(148, cy); ctx.lineTo(96, cy - 62); ctx.stroke(); }
      rr(66, 896, 112, 34, 8); ctx.fillStyle = '#78716c'; ctx.fill();
      limb(40, 118, 880, 118, 16, '#f59e0b'); limb(122, 58, 880, 118, 6, '#92400e'); limb(122, 58, 40, 118, 6, '#92400e');
      limb(122, 118, 122, 58, 14, '#d97706'); circ(122, 50, 13, Math.sin(t * 5) > 0 ? '#ef4444' : '#7f1d1d');
      rr(18, 118, 56, 74, 8); ctx.fillStyle = '#57534e'; ctx.fill();
      rr(78, 126, 84, 72, 12); ctx.fillStyle = '#fef3c7'; ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = 5; rr(78, 126, 84, 72, 12); ctx.stroke();
      rr(92, 138, 56, 40, 8); ctx.fillStyle = '#7dd3fc'; ctx.fill();
      circ(120, 156, 13, '#f2c094'); ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.ellipse(120, 146, 16, 11, 0, 3.14, 6.3); ctx.fill();
      circ(115, 155, 2.6, '#1f2937'); circ(125, 155, 2.6, '#1f2937');
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(120, 160, 7, .3, 2.85); ctx.stroke();
      var hookX = craneOn ? 516 + Math.sin(t * 2.2) * 120 : 330 + Math.sin(t * .8) * 26;
      var hookY = craneOn ? 330 + Math.sin(t * 3.1) * 60 : 252 + Math.sin(t * 1.6) * 12;
      limb(hookX, 118, hookX, hookY, 5, '#44403c');
      rr(hookX - 17, hookY, 34, 26, 6); ctx.fillStyle = '#44403c'; ctx.fill();
      ctx.strokeStyle = '#44403c'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(hookX, hookY + 40, 15, 3.4, 6.0); ctx.stroke();
      if (craneOn) { limb(hookX, hookY + 48, hookX - 56, hookY + 92, 5, '#78716c'); limb(hookX, hookY + 48, hookX + 56, hookY + 92, 5, '#78716c');
        brickStack(hookX - 68, hookY + 128, 3, 2, .92); }
      // PASS-19: scaffold towers flanking the box + festoon lights off the jib
      (function () {
        [158, 874].forEach(function (sx) {
          limb(sx, 918, sx, 196, 11, '#78716c'); limb(sx + 44, 918, sx + 44, 196, 11, '#78716c');
          ctx.strokeStyle = 'rgba(87,83,78,.85)'; ctx.lineWidth = 6;
          for (var sy = 884; sy > 220; sy -= 92) {
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 44, sy - 92);
            ctx.moveTo(sx + 44, sy); ctx.lineTo(sx, sy - 92); ctx.stroke();
            ctx.fillStyle = '#b45309'; ctx.fillRect(sx - 8, sy - 96, 60, 11);
          }
          // paint bucket + roller tray on the top plank
          rr(sx + 2, 168, 30, 28, 5); ctx.fillStyle = '#2563eb'; ctx.fill();
          ell(sx + 17, 168, 15, 6, '#93c5fd');
        });
        // festoon string lights: crane jib -> right scaffold, bulbs twinkle
        for (var seg = 0; seg < 2; seg++) {
          var x0 = seg ? 560 : 150, x1 = seg ? 896 : 560, y0 = 128, y1 = seg ? 196 : 150;
          ctx.strokeStyle = 'rgba(68,64,60,.75)'; ctx.lineWidth = 4; ctx.beginPath();
          for (var q = 0; q <= 20; q++) { var u = q / 20;
            var qx = x0 + (x1 - x0) * u, qy = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 54;
            q ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); }
          ctx.stroke();
          for (var bi = 1; bi < 10; bi++) { var bu = bi / 10;
            var bx = x0 + (x1 - x0) * bu, by = y0 + (y1 - y0) * bu + Math.sin(bu * Math.PI) * 54;
            var glow = .55 + .45 * Math.sin(t * 5 + bi * 1.7 + seg * 3);
            ctx.globalAlpha = glow; circ(bx, by + 13, 13, 'rgba(253,224,71,.4)'); ctx.globalAlpha = 1;
            circ(bx, by + 13, 7, ['#fde047', '#f472b6', '#38bdf8', '#4ade80'][bi % 4]);
            limb(bx, by, bx, by + 7, 4, '#44403c');
          }
        }
      })();
      // ground / dirt / platform
      ctx.fillStyle = '#d6a860'; ctx.fillRect(0, 906, W, 74);
      ctx.fillStyle = '#b98343'; for (var di = 0; di < 46; di++) ell((di * 173) % W, 920 + (di * 37) % 52, 16 + (di % 4) * 7, 5, 'rgba(120,72,20,.35)');
      rr(150, 874, 732, 40, 10); ctx.fillStyle = '#a8a29e'; ctx.fill();
      ctx.fillStyle = '#78716c'; rr(150, 900, 732, 14, 6); ctx.fill();
      for (var px = 176; px < 870; px += 58) { ctx.fillStyle = 'rgba(68,64,60,.5)'; ctx.fillRect(px, 878, 5, 32); }
      // striped barriers + cones + stacks + mixer + sign
      [[8, 946], [884, 946]].forEach(function (bp) {
        rr(bp[0], bp[1] - 58, 140, 34, 8); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.save(); rr(bp[0], bp[1] - 58, 140, 34, 8); ctx.clip(); ctx.fillStyle = '#f97316';
        for (var si = -1; si < 6; si++) { ctx.save(); ctx.translate(bp[0] + si * 34, bp[1] - 58); ctx.rotate(.6); ctx.fillRect(0, -12, 17, 62); ctx.restore(); }
        ctx.restore(); limb(bp[0] + 16, bp[1] - 24, bp[0] + 8, bp[1] + 22, 9, '#57534e'); limb(bp[0] + 124, bp[1] - 24, bp[0] + 132, bp[1] + 22, 9, '#57534e');
      });
      cone(238, 958, .92); cone(806, 962, 1.02); cone(70, 872, .8);
      brickStack(872, 902, 3, 3, .9); brickStack(18, 806, 3, 2, .85);
      // cement mixer (left)
      ctx.save(); ctx.translate(56, 862); ctx.scale(.85, .85);
      limb(-34, 44, -52, 92, 10, '#57534e'); limb(34, 44, 52, 92, 10, '#57534e');
      circ(-52, 96, 17, '#292524'); circ(-52, 96, 8, '#a8a29e'); circ(52, 96, 17, '#292524'); circ(52, 96, 8, '#a8a29e');
      ctx.rotate(Math.sin(t * 2) * .04);
      var mg = ctx.createLinearGradient(-56, 0, 56, 0); mg.addColorStop(0, '#fb923c'); mg.addColorStop(1, '#c2410c');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.ellipse(0, 0, 58, 52, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#7c2d12'; ctx.beginPath(); ctx.ellipse(0, -34, 34, 17, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#d6d3d1'; ctx.beginPath(); ctx.ellipse(0, -36, 26, 12, 0, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(0, 4, 44, 38, 0, .4, 2.4); ctx.stroke();
      ctx.restore();
      // sign board
      ctx.save(); ctx.translate(950, 438); ctx.rotate(Math.sin(t * 1.6) * .02);
      limb(-52, 60, -58, 150, 10, '#92400e'); limb(52, 60, 58, 150, 10, '#92400e');
      rr(-88, -66, 176, 132, 14); ctx.fillStyle = '#fff7ed'; ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = 7; rr(-88, -66, 176, 132, 14); ctx.stroke();
      ctx.fillStyle = '#dc2626'; ctx.font = '900 30px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BUILD', 0, -26); ctx.fillText('SITE', 0, 8);
      /* PASS-6: sign no longer duplicates HUD/hero fill % — hard-hat mark */
      ctx.font = '44px system-ui'; ctx.fillText('⛑️', 0, 52);
      ctx.restore();
      // speech bubble for hero
      var say = mood === 'celebrate' ? ['BOX', 'DONE! 🎉'] : Date.now() < art.boostUntil ? ['BOOST!', '🔨💨'] : craneOn ? ['Crane', 'drop! 🏗️'] : mood === 'happy' ? ['Nice', 'block!'] : mood === 'wave' ? ['Comment', '= block!'] : ['Fill it', 'to TOP!'];
      ctx.save(); ctx.translate(940, 262 + Math.sin(t * 2.4) * 5);
      rr(-86, -52, 172, 104, 23); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = 'rgba(30,58,138,.35)'; ctx.lineWidth = 3; rr(-86, -52, 172, 104, 23); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(30, 50); ctx.lineTo(18, 104); ctx.lineTo(-24, 52); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.fillStyle = '#1e3a8a'; ctx.font = '900 30px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(say[0], 0, -6); ctx.fillText(say[1], 0, 32);
      ctx.restore();
      // PASS-19: foreground yard — dump truck, material piles, barrow, dust motes
      (function () {
        // gravel + sand piles either side of centre
        [[318, '#a8a29e', '#78716c'], [714, '#f0c46c', '#d6a860']].forEach(function (pl) {
          ell(pl[0], 952, 104, 20, 'rgba(90,55,15,.3)');
          ctx.fillStyle = pl[1]; ctx.beginPath();
          ctx.moveTo(pl[0] - 96, 952); ctx.quadraticCurveTo(pl[0], 838, pl[0] + 96, 952); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pl[2]; ctx.beginPath();
          ctx.moveTo(pl[0], 856); ctx.quadraticCurveTo(pl[0] + 52, 906, pl[0] + 96, 952); ctx.lineTo(pl[0], 952); ctx.closePath(); ctx.fill();
          for (var gi = 0; gi < 16; gi++) circ(pl[0] - 70 + (gi * 37) % 140, 952 - (gi * 23) % 62, 4 + gi % 3, 'rgba(255,255,255,.4)');
          // shovel stuck in the pile
          limb(pl[0] + 30, 880, pl[0] + 58, 816, 8, '#92400e');
          ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.ellipse(pl[0] + 26, 892, 15, 20, .5, 0, 6.3); ctx.fill();
        });
        // little dump truck centre-bottom, idling bounce, load of bricks
        var ty = 908 + Math.sin(t * 17) * 1.6;
        ell(516, 968, 168, 17, 'rgba(90,55,15,.35)');
        brickStack(428, ty - 96, 4, 2, .95);
        ctx.fillStyle = '#b45309'; rr(408, ty - 84, 196, 62, 10); ctx.fill();
        ctx.fillStyle = '#92400e'; rr(408, ty - 84, 196, 16, 8); ctx.fill();
        ctx.strokeStyle = 'rgba(69,26,3,.6)'; ctx.lineWidth = 5;
        for (var sl = 0; sl < 5; sl++) { ctx.beginPath(); ctx.moveTo(442 + sl * 38, ty - 80); ctx.lineTo(442 + sl * 38, ty - 26); ctx.stroke(); }
        var cg = ctx.createLinearGradient(604, ty - 110, 700, ty);
        cg.addColorStop(0, '#fbbf24'); cg.addColorStop(1, '#d97706');
        ctx.fillStyle = cg; ctx.beginPath();
        ctx.moveTo(604, ty - 22); ctx.lineTo(604, ty - 104); ctx.lineTo(652, ty - 104);
        ctx.lineTo(696, ty - 52); ctx.lineTo(696, ty - 22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#bae6fd'; rr(614, ty - 96, 34, 38, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(654, ty - 96); ctx.lineTo(684, ty - 58); ctx.lineTo(654, ty - 58); ctx.closePath(); ctx.fill();
        circ(632, ty - 76, 11, '#f2c094'); ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.ellipse(632, ty - 86, 14, 8, 0, 3.14, 6.3); ctx.fill();
        circ(688, ty - 38, 9, '#fef9c3'); circ(688, ty - 38, 14, 'rgba(254,249,195,.4)');
        ctx.fillStyle = '#44403c'; rr(402, ty - 26, 302, 18, 8); ctx.fill();
        [[458], [648]].forEach(function (wh) {
          circ(wh[0], ty + 2, 30, '#292524'); circ(wh[0], ty + 2, 17, '#78716c'); circ(wh[0], ty + 2, 7, '#d6d3d1');
        });
        // exhaust puffs
        for (var ep = 0; ep < 3; ep++) {
          var eph = (t * .7 + ep / 3) % 1;
          ctx.globalAlpha = (1 - eph) * .5;
          circ(404 - eph * 34, ty - 34 - eph * 52, 7 + eph * 13, '#e7e5e4');
        }
        ctx.globalAlpha = 1;
        // wheelbarrow with bricks, left of truck
        ctx.save(); ctx.translate(262, 936); ctx.rotate(Math.sin(t * 2) * .015);
        limb(-52, 6, -78, 30, 8, '#57534e'); limb(30, 10, 44, 34, 8, '#57534e');
        circ(-66, 34, 17, '#292524'); circ(-66, 34, 8, '#a8a29e');
        ctx.fillStyle = '#16a34a'; ctx.beginPath();
        ctx.moveTo(-78, -34); ctx.lineTo(72, -34); ctx.lineTo(44, 14); ctx.lineTo(-44, 14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#15803d'; ctx.fillRect(-78, -40, 150, 12);
        ctx.restore(); brickStack(216, 918, 2, 2, .8);
        // ambient dust motes drifting in the sun
        for (var dm = 0; dm < 20; dm++) {
          var dxp = (dm * 149 + t * (10 + dm % 4 * 5)) % (W + 40) - 20;
          var dyp = 240 + (dm * 83) % 640 + Math.sin(t * 1.8 + dm * 2.3) * 12;
          ctx.globalAlpha = .18 + .3 * Math.abs(Math.sin(t * 2.4 + dm));
          circ(dxp, dyp, 3 + dm % 3, '#fff7ed');
        }
        ctx.globalAlpha = 1;
      })();
      builder(116, 656, t, mood, { hammer: false, phase: 1.4, skin: '#8d5524', skinL: '#c68642', shirt: '#0ea5e9', shirt2: '#0369a1', vest: '#facc15', pants: '#334155', pants2: '#1e293b', hat: '#38bdf8', hatD: '#0284c7', badge: 'B', beard: false });
      builder(928, 706, t, mood, { hammer: true, phase: 0, skin: '#e8a06a', skinL: '#ffe0bd', shirt: '#f97316', shirt2: '#c2410c', vest: '#a3e635', pants: '#1d4ed8', pants2: '#1e3a8a', hat: '#facc15', hatD: '#eab308', badge: '★', beard: true });
      // particles
      art.parts = art.parts.filter(function (p) { return p.life > 0 && p.y < H + 40; });
      art.parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += p.conf ? .045 : -.015; p.life -= p.decay; p.rot += .09;
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        if (p.conf) ctx.fillRect(-p.r / 2, -p.r, p.r, p.r * 1.7); else { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.3); ctx.fill(); }
        ctx.restore();
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();

  // ------------------------------------------------------------ drops
  function dropBlock(spec) {
    // Global cap: 5 drops/sec; excess queue in arrival order.
    var now = Date.now();
    if (now - dropWindowStart >= 1000) { dropWindowStart = now; dropsThisSecond = 0; }
    if (dropsThisSecond >= SETTINGS.maxDropsPerSec || falling.length >= SETTINGS.maxLiveBlocks) {
      pendingDrops.push(spec);
      return;
    }
    dropsThisSecond++;
    spawnFalling(spec);
  }
  function spawnFalling(spec) {
    var big = !!spec.big;
    var w = big ? 150 : 104;
    var h = big ? 96 : 68;
    var maxX = boxEl.clientWidth - w - 8;
    var el = document.createElement('div');
    el.className = 'bb-block' + (spec.gold ? ' gold' : '') + (big ? ' big' : '');
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.innerHTML = '<span class="bb-block-av">' + TikLive.avatarHTML(spec.viewer, big ? 44 : 36) + '</span>' +
      '<span class="bb-block-name">' + TikLive.escapeHtml(spec.viewer.name) + '</span>';
    fallingEl.appendChild(el);
    if (falling.length >= 12) { var p14old = falling[falling.length - 12].el.querySelector('.bb-block-av'); if (p14old) p14old.style.display = 'none'; } // pass14: cap falling-block discs to newest 12
    falling.push({
      spec: spec, el: el, w: w, h: h,
      x: 8 + Math.random() * Math.max(1, maxX),
      y: -h - 10, vy: 1.05 + Math.random() * 0.4,
      rot: (Math.random() - 0.5) * 40, vr: (Math.random() - 0.5) * 0.12
    });
    TikLive.audio.pop();
  }
  function settleBlock(f) {
    if (f.el.parentNode) f.el.parentNode.removeChild(f.el);
    state.blocks++;
    creditContributor(f.spec.viewer, f.spec.gold);
    heroTap();
    setMood('happy', 1400);
    dust(516, 14 + pileTopY(), f.spec.gold ? 16 : 9, f.spec.gold ? ['#fde68a','#f59e0b','#fff7ed'] : ['#e7e5e4','#d6d3d1','#fde68a']);
    var now = Date.now();
    if (now - lastThunkAt >= 200) { lastThunkAt = now; TikLive.audio.thud(); }
    applyFill(f.spec.fill, f.spec.viewer);
    renderHud(); save();
  }
  function applyFill(n, viewer) {
    if (state.phase === 'celebrating') {
      // A block already in flight when the box completed: credit a co-completer.
      if (Date.now() - state.celebrationStartedAt < 1000 && state.coCompleters.indexOf(viewer.name) === -1) {
        state.coCompleters.push(viewer.name);
        document.getElementById('bb-celebrate-sub').textContent =
          'Completed by ' + state.coCompleters.join(' + ') + ' — box #' + state.boxNumber + ' filled to the TOP line!';
      }
      return;
    }
    var before = state.fill;
    state.fill = Math.min(100, state.fill + n);
    if (state.fill > D.peak) D.peak = state.fill; // depth: comeback peak
    // Add a pile band each time fill crosses a 5% boundary.
    var bandsBefore = Math.floor(before / 5);
    var bandsAfter = Math.floor(state.fill / 5);
    for (var i = bandsBefore; i < bandsAfter; i++) {
      state.bands.push({ color: viewer.color || TikLive.colorFor(viewer.name), owner: viewer.name });
    }
    renderPile();
    // Rising chime as the pile nears the TOP line.
    if (before < 90 && state.fill >= 90) TikLive.audio.beep(1047, 200);
    // Wobble hazard (off by default): crossing a 25% line shakes the pile and
    // the top 5% can topple off.
    if (SETTINGS.wobbleEnabled) {
      var band25 = Math.floor(state.fill / 25);
      if (band25 > state.lastWobbleBand) {
        state.lastWobbleBand = band25;
        state.fill = Math.max(0, state.fill - SETTINGS.wobbleTopplePercent);
        var dropBands = Math.floor(SETTINGS.wobbleTopplePercent / 5);
        state.bands.splice(Math.max(0, state.bands.length - dropBands), dropBands);
        boxEl.classList.remove('wobble');
        void boxEl.offsetWidth;
        boxEl.classList.add('wobble');
        feed.push({ viewer: null, text: '😬 WOBBLE! The pile shakes and the top ' + SETTINGS.wobbleTopplePercent + '% topples off!' });
        renderPile();
      }
    }
    if (state.fill >= 100) celebrate(viewer);
  }
  function celebrate(viewer) {
    state.phase = 'celebrating';
    state.fill = 100;
    state.boxesCompleted++;
    state.coCompleters = [viewer.name];
    state.celebrationStartedAt = Date.now();
    state.celebrationEndsAt = state.celebrationStartedAt + SETTINGS.celebrationMs;
    pendingDrops = [];
    D.hazardUntil = 0; D.brace = null; D.rebuild = null; renderDepth(); // depth: no tremor/comeback over the party
    document.getElementById('bb-celebrate-sub').textContent =
      'Completed by ' + viewer.name + ' — box #' + state.boxNumber + ' filled to the TOP line!';
    celebrateEl.classList.remove('hidden');
    document.getElementById('bb-status').textContent = '🎉 BOX #' + state.boxNumber + ' COMPLETE! New box in a moment…';
    confetti(48);
    confettiBurst(130);
    setMood('celebrate', 6000);
    heroCheer();
    TikLive.audio.fanfare();
    feed.push({ viewer: null, text: '🎉 BOX #' + state.boxNumber + ' COMPLETE! ' + viewer.name + ' placed the final block!' });
    renderPile(); renderHud(); save();
  }
  function resetBox() {
    state.phase = 'building';
    state.fill = 0;
    state.blocks = 0;
    state.boxNumber++;
    state.bands = [];
    state.coCompleters = [];
    state.lastWobbleBand = 0;
    celebrateEl.classList.add('hidden');
    document.getElementById('bb-status').textContent = '💬 Box #' + state.boxNumber + ' — comment anything to drop a block!';
    D.peak = 0; D.rebuild = null; D.rebuildUsed = false; // depth: fresh box, fresh comeback
    renderPile(); renderHud(); save();
    if (D.banked > 0) { // depth: bonuses banked during the celebration land now
      var bankedAmt = D.banked, bankedBy = D.bankedBy;
      D.banked = 0; D.bankedBy = null;
      applyFill(bankedAmt, bankedBy || TikLive.viewerFrom('Crew'));
      feed.push({ viewer: null, text: '🧱 Banked bonus lands: +' + bankedAmt + '% into the fresh box!' });
      renderHud(); save();
    }
    renderDepth();
  }
  function builderBoost(viewer, pct) {
    // Large gift: the hero builds % of the box instantly, fast-forward style.
    heroEl.classList.add('build');
    art.boostUntil = Date.now() + 1600;
    dust(516, 14 + pileTopY(), 26, ['#fde68a','#f59e0b','#e7e5e4']);
    setTimeout(function () { heroEl.classList.remove('build'); }, 1200);
    applyFill(pct, viewer);
    feed.push({ viewer: viewer, text: '🎁 BUILDER BOOST! The hero builds +' + pct + '% instantly! 🔨' });
    TikLive.audio.chaChing();
    renderHud(); save();
  }

  // ------------------------------------------------------------ events
  // Depth words are exact-match only ("pour please" stays a normal comment).
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    var viewer = viewerObj(ev);
    if (word === 'POUR') {
      if (D.mixer < 60) feed.push({ viewer: ev.viewer, text: '🌀 mixer at ' + D.mixer + '/60 — comments, likes and gifts build the pressure!' });
      else {
        D.mixer = 0; D.pours++; awardXP(ev.viewer, 10); addFillBonus(8, viewer);
        heroTap(); setMood('happy', 1800);
        dust(516, 14 + pileTopY(), 24, ['#d6d3d1', '#a8a29e', '#fde68a']);
        feed.push({ viewer: null, text: '🌀 CONCRETE POUR! ' + name + ' called it — +8% fill sets hard!' });
        TikLive.audio.fanfare();
      }
    } else if (word === 'TOWER' || word === 'GOLD') {
      var side = word === 'TOWER' ? 'tower' : 'gold';
      var prev = D.voters[name];
      if (prev !== side) {
        if (prev === 'tower') D.towerVotes--; else if (prev === 'gold') D.goldVotes--;
        D.voters[name] = side;
        if (side === 'tower') D.towerVotes++; else D.goldVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (side === 'tower' ? '🏗️ TOWER' : '⭐ GOLD') +
          ' plan — TOWER ' + D.towerVotes + ' · GOLD ' + D.goldVotes + ' (first to 3 sets the plan!)' });
        if (D.towerVotes >= 3 || D.goldVotes >= 3) {
          D.mode = D.towerVotes >= 3 ? 'tower' : 'gold';
          D.modeUntil = Date.now() + 45000;
          D.towerVotes = 0; D.goldVotes = 0; D.voters = {};
          feed.push({ viewer: null, text: D.mode === 'tower'
            ? '🏗️ TOWER PLAN for 45s — BIG blocks fill +3%, stack it tall!'
            : '⭐ GOLD PLAN for 45s — golden blocks fill +3%, follow gold +2!' });
          TikLive.audio.pop();
        }
      }
    } else if (word === 'QUAKE') {
      if (state.phase !== 'building' || state.fill < 10)
        feed.push({ viewer: ev.viewer, text: '🫨 the pile is too low to tremble — build it up first!' });
      else if (Date.now() < D.hazardUntil || Date.now() - D.lastQuakeAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🫨 the ground needs a breather — tremor recharging!' });
      else startQuake(name);
    } else if (word === 'BRACE') {
      if (Date.now() < D.hazardUntil && D.brace && !D.brace.by[name]) {
        D.brace.by[name] = 1; D.brace.count++;
        awardXP(ev.viewer, 5);
        if (D.brace.count >= 3) {
          D.hazardUntil = 0; D.brace = null; D.braceWins++; addFillBonus(3, viewer);
          feed.push({ viewer: null, text: '🫨 BRACED! The crew holds the pile steady — +3% as it settles!' });
          TikLive.audio.pop();
        } else feed.push({ viewer: ev.viewer, text: '🫨 BRACE ' + D.brace.count + '/3 — hold it steady!' });
      }
    } else if (word === 'REBUILD') {
      if (D.rebuild && !D.rebuild.by[name]) {
        D.rebuild.by[name] = 1; D.rebuild.count++;
        awardXP(ev.viewer, 10);
        if (D.rebuild.count >= 3) {
          D.rebuild = null; D.rebuildSaves++; D.rebuildUsed = true; addFillBonus(10, viewer);
          feed.push({ viewer: null, text: '🧱 REBUILT! The crew shores the pile back up — +10% fill!' });
          heroCheer(); TikLive.audio.fanfare();
        } else feed.push({ viewer: ev.viewer, text: '🧱 REBUILD ' + D.rebuild.count + '/3 — shore it up!' });
      }
    } else if (word === 'BRICK') {
      if (D.bricksPending > 0) {
        D.bricksPending--; D.bricksClaimed++;
        awardXP(ev.viewer, 15); addFillBonus(6, viewer);
        confetti(18);
        feed.push({ viewer: null, text: '🧱 ' + name + ' claimed the GOLDEN BRICK — +6% fill, solid gold!' });
        TikLive.audio.chaChing();
      }
    }
    renderDepth(); renderHud(); save();
  }
  TikLive.on('comment', function (ev) {
    if (!ev.text || !ev.text.trim()) return; // empty comments are ignored
    state.totalComments++;
    markHuman();
    var depthWord = String(ev.text || '').trim().toUpperCase();
    if (depthWord === 'POUR' || depthWord === 'TOWER' || depthWord === 'GOLD' ||
        depthWord === 'QUAKE' || depthWord === 'BRACE' || depthWord === 'REBUILD' || depthWord === 'BRICK') {
      handleDepthWord(ev, depthWord);
      return;
    }
    var viewer = viewerObj(ev);
    if (Date.now() - (D.chargeAt[viewer.name] || 0) >= 5000) {
      D.chargeAt[viewer.name] = Date.now(); awardXP(ev.viewer, 1); addCharge(3); renderDepth();
    }
    var words = String(ev.text || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    if (SETTINGS.bigWord && words.indexOf(SETTINGS.bigWord) !== -1) {
      if (bigCooldowns.check('big:' + viewer.name, SETTINGS.bigCooldownMs)) {
        var bigFill = D.mode === 'tower' ? 3 : SETTINGS.bigBlockFill; // depth: TOWER plan BIG +3
        dropBlock({ viewer: viewer, big: true, fill: bigFill, source: 'BIG' });
        feed.push({ viewer: viewer, text: '💬 BIG block! Double-size, +' + bigFill + '%!' });
      } else {
        dropBlock({ viewer: viewer, fill: SETTINGS.fillPerComment, source: 'comment' });
        feed.push({ viewer: viewer, text: '💬 BIG is on cooldown (1/min) — normal block dropped.' });
      }
    } else {
      dropBlock({ viewer: viewer, fill: SETTINGS.fillPerComment, source: 'comment' });
    }
    save();
  });
  TikLive.on('like', function (ev) {
    var n = ev.count || 1;
    state.totalLikes += n;
    state.lastLiker = viewerObj(ev);
    markHuman();
    addCharge(Math.min(25, Math.floor(n / 10))); renderDepth(); // depth: likes pressurise the mixer
    likeMeter.add(n);
    save();
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    markHuman();
    var viewer = viewerObj(ev);
    if (ev.tier === 'large') { awardXP(ev.viewer, 20); addCharge(18); }
    else if (ev.tier === 'medium') { awardXP(ev.viewer, 8); addCharge(12); }
    else { awardXP(ev.viewer, 5); addCharge(8); }
    if (state.totalGifts % 5 === 0 && D.bricksPending < 3) {
      D.bricksPending++;
      feed.push({ viewer: null, text: '🧱 Every 5th gift drops a GOLDEN BRICK on site — first BRICK claims +6%!' });
    }
    renderDepth();
    queueFx.push({
      run: function () {
        if (ev.tier === 'small') {
          for (var i = 0; i < SETTINGS.smallGiftBlocks; i++) {
            dropBlock({ viewer: viewer, fill: SETTINGS.fillPerComment, source: 'small gift' });
          }
          feed.push({ viewer: viewer, text: '🎁 +' + SETTINGS.smallGiftBlocks + ' blocks!' });
        } else if (ev.tier === 'medium') {
          art.craneUntil = Date.now() + 2600;
          // Crane drop: 5 blocks in a neat row, staggered.
          for (var j = 0; j < SETTINGS.mediumGiftBlocks; j++) {
            (function (j) {
              setTimeout(function () {
                dropBlock({ viewer: viewer, fill: SETTINGS.fillPerComment, source: 'crane' });
              }, j * 120);
            })(j);
          }
          feed.push({ viewer: viewer, text: '🎁 CRANE DROP! ' + SETTINGS.mediumGiftBlocks + ' blocks in a row! 🏗️' });
        } else {
          builderBoost(viewer, SETTINGS.largeGiftBoost);
        }
        renderHud(); save();
      }
    });
  });
  TikLive.on('share', function (ev) {
    state.totalShares++;
    markHuman();
    awardXP(ev.viewer, 3); addCharge(5); renderDepth();
    var viewer = viewerObj(ev);
    for (var i = 0; i < SETTINGS.shareBlocks; i++) {
      dropBlock({ viewer: viewer, fill: SETTINGS.fillPerComment, source: 'share' });
    }
    setMood('wave', 2000);
    feed.push({ viewer: viewer, text: '🔁 shared the LIVE! +' + SETTINGS.shareBlocks + ' block!' });
    save();
  });
  TikLive.on('follow', function (ev) {
    state.totalFollows++;
    markHuman();
    awardXP(ev.viewer, 5); addCharge(8); renderDepth();
    var viewer = viewerObj(ev);
    for (var i = 0; i < SETTINGS.followBlocks; i++) {
      dropBlock({ viewer: viewer, gold: true, fill: D.mode === 'gold' ? 2 : SETTINGS.fillPerComment, source: 'follow' }); // depth: GOLD plan follow +2
    }
    setMood('wave', 2000);
    feed.push({ viewer: viewer, text: '➕ followed! +' + SETTINGS.followBlocks + ' GOLD blocks! ⭐' });
    save();
  });
  TikLive.on('join', function (ev) {
    // Join drops no block (only comments drop blocks, per the source).
    feed.push({ viewer: ev.viewer, text: 'joined the build site! 👋 (comment to drop a block)' });
  });

  // ------------------------------------------------------------ loops
  // Falling-block physics (fixed visual step via rAF).
  var lastFrameAt = 0;
  function frame(now) {
    if (!lastFrameAt) lastFrameAt = now;
    var dt = Math.min(50, now - lastFrameAt);
    lastFrameAt = now;
    if (TikLive.isConnected() && state.phase !== 'celebrating') {
      for (var i = falling.length - 1; i >= 0; i--) {
        var f = falling[i];
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        if (f.y + f.h >= pileTopY()) {
          falling.splice(i, 1);
          settleBlock(f);
        } else {
          f.el.style.transform = 'translate(' + f.x + 'px,' + f.y + 'px) rotate(' + f.rot + 'deg)';
        }
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Queue drain, ambient NPC blocks, celebration reset.
  setInterval(function () {
    if (!TikLive.isConnected()) return; // disconnect: freeze physics, queue holds
    var now = Date.now();
    // depth: periodic tremor, hazard expiry, plan expiry
    if (state.phase === 'building' && state.fill >= 15 && now >= D.nextQuakeAt &&
        now >= D.hazardUntil && now - D.lastQuakeAt >= 20000) startQuake(null);
    if (D.brace && now >= D.hazardUntil) {
      D.brace = null; D.quakeWins++; addFillBonus(-10, null);
      feed.push({ viewer: null, text: '🫨 The tremor topples the pile — 10% crashes down!' });
      checkComeback();
    }
    if (D.mode && now >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    renderDepth();
    // Drain the drop queue under the 5/sec cap.
    if (now - dropWindowStart >= 1000) { dropWindowStart = now; dropsThisSecond = 0; }
    while (pendingDrops.length && dropsThisSecond < SETTINGS.maxDropsPerSec && falling.length < SETTINGS.maxLiveBlocks) {
      dropsThisSecond++;
      spawnFalling(pendingDrops.shift());
    }
    // Ambient mode: one NPC block per interval while the room is idle.
    if (state.phase === 'building' && now - state.lastHumanAt >= SETTINGS.ambientWhenIdleMs &&
        now - state.lastAmbientAt >= SETTINGS.ambientIntervalMs) {
      state.lastAmbientAt = now;
      var npc = TikLive.viewerFrom(npcNames[npcIdx % npcNames.length] + ' 🤖');
      npcIdx++;
      dropBlock({ viewer: npc, fill: SETTINGS.fillPerComment, source: 'ambient' });
      feed.push({ viewer: null, text: '🤖 ' + npc.name + ' drops a block while the room is quiet…' });
    }
    // Celebration auto-reset.
    if (state.phase === 'celebrating' && now >= state.celebrationEndsAt) resetBox();
    renderHud();
  }, 200);

  // ------------------------------------------------------------ boot
  restore();
  D.peak = state.fill; // depth: restored pile is its own peak
  renderPile(); renderHud(); renderDepth();
  document.getElementById('bb-status').textContent =
    state.fill > 0 ? '💬 Box #' + state.boxNumber + ' resumed at ' + Math.round(state.fill) + '% — comment anything to drop a block!'
    : '💬 Comment anything to drop a block — fill the box to the TOP line!';

  window.__tikliveDemoSequence = [
    { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 200 },
    { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'first block!' }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'BIG' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Noah', photoUrl: '' }, count: 20 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 10 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 199 }, delayMs: 800 },
    { event: { type: 'gift', viewer: { name: 'Ruby', photoUrl: '' }, coins: 999 }, delayMs: 800 },
    { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 800 },
    { event: { type: 'comment', viewer: { name: 'Ivy', photoUrl: '' }, text: 'stack it up!' }, delayMs: 800 },
    { event: { type: 'like', viewer: { name: 'Ivy', photoUrl: '' }, count: 40 }, delayMs: 800 }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId, phase: state.phase, fill: Math.round(state.fill),
        blocks: state.blocks, boxNumber: state.boxNumber,
        boxesCompleted: state.boxesCompleted,
        coCompleters: state.coCompleters.slice(),
        contributors: state.contribOrder.slice(0, SETTINGS.leaderboardRows).map(function (n) {
          return { name: n, blocks: state.contributors[n].blocks, gold: state.contributors[n].gold };
        }),
        falling: falling.length, queued: pendingDrops.length,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows,
        fillExact: state.fill, mixer: D.mixer, pours: D.pours, bursts: D.bursts,
        burstActive: Date.now() < D.burstUntil, banked: D.banked, peak: D.peak,
        towerVotes: D.towerVotes, goldVotes: D.goldVotes, mode: D.mode,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        quakes: D.quakes, quakeActive: Date.now() < D.hazardUntil,
        quakeInMs: Math.max(0, D.nextQuakeAt - Date.now()),
        brace: D.brace ? D.brace.count : 0, braceWins: D.braceWins, quakeWins: D.quakeWins,
        rebuild: D.rebuild ? D.rebuild.count : null, rebuildSaves: D.rebuildSaves,
        bricksPending: D.bricksPending, bricksClaimed: D.bricksClaimed,
        crew: JSON.parse(JSON.stringify(D.crew)),
        topCrew: (function () { var t = topOf(D.crew, true);
          return t ? { name: t.name, xp: t.v, rank: t.rank } : null; })(),
        topQuakeCaller: (function () { var t = topOf(D.quakeCallers, false);
          return t ? { name: t.name, count: t.v } : null; })(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      falling.forEach(function (f) { if (f.el.parentNode) f.el.parentNode.removeChild(f.el); });
      falling = [];
      pendingDrops = [];
      state.phase = 'building';
      state.fill = 0;
      state.blocks = 0;
      state.boxNumber = 1;
      state.boxesCompleted = 0;
      state.contributors = {};
      state.contribOrder = [];
      state.bands = [];
      state.coCompleters = [];
      state.totalLikes = 0;
      state.totalGifts = 0;
      state.totalComments = 0;
      state.totalShares = 0;
      state.totalFollows = 0;
      state.likeAcc = 0;
      state.lastWobbleBand = 0;
      celebrateEl.classList.add('hidden');
      resetDepthAll();
      store.clear();
      renderPile(); renderHud(); renderDepth();
    }
  });
})();

/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // skyline silhouette + crane arm
  var bx=[330,430,540,660,780,900]; for(var i=0;i<6;i++){var bh=120+((i*67)%110);R(bx[i],1640-bh,86,bh,4,'rgba(30,64,175,.35)');for(var wy=0;wy<4;wy++)for(var wx=0;wx<2;wx++)R(bx[i]+14+wx*36,1640-bh+16+wy*30,18,16,2,'rgba(254,240,138,.75)');}
  L(1010,1640,1010,1450,14,'#b45309'); L(1010,1455,760,1455,10,'#b45309'); L(830,1455,830,1525,5,'#334155'); R(800,1525,60,34,4,'#dc2626');
  ground(1640,'#b45309','#78350f','rgba(254,243,199,.3)');
  for(var j=0;j<30;j++)E(320+((j*211)%740),1680+((j*89)%180),16,6,'rgba(69,26,3,.4)');
  barrier(360,1705); barrier(720,1705);
  cone(430,1805,1); cone(640,1835,.85); cone(985,1795,1.1);
  brickPile(520,1820,1); brickPile(905,1840,.8);
  mixer(790,1785,1,t);
  sign(495,1662,320,60,'⚠️ HARD HAT AREA','#facc15','#713f12');
  person(655,1815,1,'#c68642','#f97316','#1e40af','#111',t,'helmet');
  person(430,1832,.82,'#f2c49b','#facc15','#334155','#3f2d1e',t+3,'helmet');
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
    R(cx-w/2,cy-h/2,w,h,14,bg);x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=4;x.beginPath();x.roundRect(cx-w/2+5,cy-h/2+5,w-10,h-10,10);x.stroke();T(txt,cx,cy+2,Math.min(34,w/Math.max(6,txt.length)*1.55),fg);}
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
