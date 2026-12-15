import {parseCommand,colors} from '../../engine/commands.js';
import {drawParty,drawTrail,drawCheers,fishColor} from './party.js';
import {idleMs,warnMs,netMs,towMs,releaseMs,clamp,touch,trimQueue,patrolStep,patrolPose,jawAt,
  held,canCatch,castStep,restrain,resolveNet} from './encounters.js';

/* Aquarium — every viewer gets their own fish. Gifts grow it from
   goldfish to shark; big fish hunt small ones; eaten fish respawn.
   Continuous ecosystem with periodic feeding frenzies and a biggest-
   fish crowning ceremony. Canvas stand-in for the 3D tank. */
(function () {
  'use strict';

  // PASS9: canvas floats <-> TikLive.floats registry (cross-system vs DOM
  // juice floats; stage-px coords via main canvas rect). Claim at spawn
  // nudges the draw spot to a free rect, update() tracks the rise,
  // release() at death, spawn/draw yield while a recap card is up.
  function tl9Recap() { return !!(window.TikLive && TikLive.floats && TikLive.floats.recapUp()); }
  function tl9Fade() { return (window.TikLive && TikLive.floats && TikLive.floats.fadeFactor) ? TikLive.floats.fadeFactor() : 1; } /*PASS10*/
  function tl9Canvas() { return canvas; }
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
    gameId: '111-aquarium',
    // Growth stages (suggested default — exact list/thresholds are not
    // stated on the source page). growth = points; stage = highest
    // threshold reached. size = emoji px on the canvas.
    stages: [
      { id: 'goldfish',  name: 'Goldfish',   emoji: '🐠', at: 0,  size: 52 },
      { id: 'tropical',  name: 'Tropical',   emoji: '🐟', at: 6,  size: 68 },
      { id: 'angelfish', name: 'Angelfish',  emoji: '🐡', at: 18, size: 88 },
      { id: 'turtle',    name: 'Turtle',     emoji: '🐢', at: 40, size: 118 },
      { id: 'shark',     name: 'SHARK',      emoji: '🦈', at: 75, size: 168 }
    ],
    // Gift growth (suggested default: small = +1 stage step, large =
    // jump a full stage). Plus a small coins bonus so bigger gifts of
    // the same tier still count. Frenzy doubles all of it.
    growthByTier: { small: 8, medium: 20, large: 55 },
    growthPerCoins: 50,           // +1 growth per 50 coins on top
    growthApplyPerSec: 110,       // spam cap: excess banks as credit
    giftGapMs: 450,               // FIFO gift queue, overflow carries
    // Hunting (stated: big fish hunt small ones).
    huntEnabled: true,
    huntStageGap: 2,              // prey must be 2+ stages smaller
    huntMinStage: 3,              // turtle and shark can hunt
    huntCooldownMs: 15000,
    respawnMs: 3000,              // TEST-SHORTENED (real: 10000)
    eatGrowth: 6,                 // predator growth per meal
    sharkCap: 3,                  // max sharks; extra growth banks
    // Tank population.
    tankCap: 40,                  // viewer fish on screen; rest queue
    ambientFish: 6,               // AI fish so the tank is never empty
    // Food (suggested defaults: likes/share feed the tank).
    likesPerFoodDrop: 100,
    pelletsPerLikeDrop: 6,
    pelletsPerShare: 8,
    pelletsPerFrenzy: 14,
    foodGrowth: 2,                // nibble growth for the fastest fish
    // Periodic events — the unattended fallback. Streamer buttons /
    // keys pre-empt them; gifts never trigger them. autoEvents:false
    // = streamer-only.
    autoEvents: true,
    frenzyIntervalMs: 60000,
    frenzyMs: 12000,
    crownIntervalMs: 90000,
    ceremonyMs: 4500,             // TEST-SHORTENED (real: 15000)
    trickCooldownMs: 30000,       // comment trick, once per 30 s
    leaderboardRows: 5,
    rngSeed: 111,
    saveIntervalMs: 8000
  };

  // ------------------------------------------------------------ state
  var params = new URLSearchParams(location.search);
  var standalone = !document.documentElement.hasAttribute('data-reef-live') || params.has('sim') || params.has('offline');
  var owner = standalone, room = '', link, lastSync = 0, lastSequence = 0;
  let liveReady=false, disconnectedAt=0;
  var sprites = new Image();
  sprites.src = 'swimmers.png';
  var state = freshState();
  function freshState() {
    var t = Date.now();
    return {
      phase: 'swim',              // swim -> crowning -> swim …
      cycle: 1,
      pearls: [{x:255,y:375}, {x:747,y:630}, {x:508,y:755}],
      treasure: {keys:0, opened:0, hitAt:0, openedAt:0, readyAt:0, bonus:0},
      catches: 0, dashes: 0, notice: '', noticeUntil: 0, foodUntil: 0,
      fish: [],                   // viewer + ambient fish
      byName: Object.create(null),                 // viewer name -> fish
      resting: Object.create(null),
      waiting: [],                // {name, photoUrl, credit} over cap
      pellets: [],                // {x, y, vy}
      crownHolder: null,          // name of biggest-fish winner
      crownings: 0,
      frenzyEndsAt: 0,
      nextFrenzyAt: t + SETTINGS.frenzyIntervalMs,
      nextCrownAt: t + SETTINGS.crownIntervalMs,
      ceremonyEndsAt: 0,
      likeProgress: 0, pendingLikes: 0, likeAt: 0,
      giftQueue: [], nextGiftAt: 0,
      combo: 0, comboUntil: 0,
      raid:null, raids:0, deferred:[],
      patrol:null,patrolMeals:0,encounters:1,
      likeDrops:0, pendingDrops:0, nextDrop:0, buffetUntil:0, bites:0,
      personal:Object.create(null), topFeeder:null, fedAt:0,
      chat:{votes:[],voteEnd:0,partyEnd:0,nextParty:0,helpAt:0,cheers:[],cheerCount:0,parties:0},
      gifters: Object.create(null), viewers: Object.create(null),
      hunts: 0, foodDrops: 0, tricks: 0,
      lastEvent: null,
      rngState: SETTINGS.rngSeed,
      totalLikes: 0, totalGifts: 0, totalComments: 0,
      totalShares: 0, totalFollows: 0, totalJoins: 0
    };
  }
  var store = TikLive.createStore(SETTINGS.gameId + (standalone ? '-sim' : '-practice'));
  var feed = TikLive.feed(5);
  var board = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var gifterBoard = TikLive.leaderboard(SETTINGS.leaderboardRows);
  var likeBar = TikLive.progressBar('❤️ LIKES TO FOOD DROP');
  var frenzyBar = TikLive.progressBar('🍽️ FEEDING FRENZY');
  var $ = function (id) { return document.getElementById(id); };
  $('aq-feed').appendChild(feed.root);
  $('aq-board').appendChild(board.root);
  $('aq-gifters').appendChild(gifterBoard.root);
  $('aq-like-bar').appendChild(likeBar.root);
  $('aq-frenzy-bar').appendChild(frenzyBar.root);
  var canvas = $('aq-canvas');
  var ctx = canvas.getContext('2d');
  var art = createReefArt(ctx, $('lagoon'));
  var sharkKing=createSharkKing(ctx,drawSprite);
  var speaker=createSpeaker();
  var sharkRules={shark:true,threshold:1000};
  let needsGesture=false;
  function showAudioPrompt(){
    // Host setup only. Never put a permission prompt over a connected LIVE.
    $('unlockVoice').hidden=!(owner && !room && needsGesture && sharkRules.voice);
  }
  async function checkAudio(){
    if(!owner)return;
    const blocked=await speaker.check();
    if(blocked!==undefined)needsGesture=blocked;
    showAudioPrompt();
  }
  document.addEventListener('click',()=>{if(needsGesture)checkAudio()});
  var photoCache = {};            // name -> Image (profile photo)
  // Pass-2 juice state (presentation only; never feeds scoring).
  var shakeUntil = 0, shakeAmp = 0;
  var canvasFloats = [];          // {x,y,vy,text,color,born,life,size}
  var prevBoardOrder = [];
  var shownBoardVals = {};        // name -> displayed (count-up) value
  function addShake(amp, ms) { shakeAmp = Math.max(shakeAmp, amp); shakeUntil = now() + ms; }
  function canvasFloat(text, x, y, color, size) { if (tl9Recap()) return; /*PASS9 recap-yield*/
    canvasFloats = canvasFloats.filter(function (f) { if (f.text === text) { tl9Release(f); return false; } return true; }); /*PASS9*/ for(var _l8=0;_l8<3;_l8++){var _hit8=false;for(var _j8=0;_j8<canvasFloats.length;_j8++){if(Math.abs(canvasFloats[_j8].y-y)<56&&Math.abs(canvasFloats[_j8].x-x)<460){_hit8=true;break;}}if(!_hit8)break;y-=58;} /*PASS8 lane*/ // PASS6
    canvasFloats.push({ text: text, x: Math.max(190, Math.min(842, x)), y: y, vy: -150, born: now(),
      life: 1700, color: color || '#fff', size: size || 40 }); tl9Claim(canvasFloats[canvasFloats.length - 1]); /*PASS9 claim*/
    while (canvasFloats.length > 3) tl9Release(canvasFloats.shift()); /*PASS9*/
  }

  // ------------------------------------------------------------ helpers
  function now() { return Date.now(); }
  function rng() {
    state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
    var t = state.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function setStatus(t) { $('aq-status').textContent = t; }
  function setMoment(t) { $('aq-moment').textContent = t; }
  function setBanner(t, cls) {
    var b = $('aq-banner');
    b.textContent = t;
    b.className = cls || '';
  }
  // Refresh presence on receipt, even for commands that do not spawn fish.
  // Applying an old queued gift or restoring a save is not new activity.
  for(const type of ['comment','like','gift','join','follow','share']){
    TikLive.on(type,ev=>touch(state,ev.viewer.name,now()));
  }
  function rememberViewer(viewer) {
    state.viewers[viewer.name] = { name: viewer.name,
      photoUrl: viewer.photoUrl || '', color: TikLive.colorFor(viewer.name) };
    if (viewer.photoUrl && !photoCache[viewer.name]) {
      var img = new Image();
      img.src = viewer.photoUrl;
      photoCache[viewer.name] = img;
    }
    return state.viewers[viewer.name];
  }
  // PASS15 goal array host-configurable (per-game; no engine helper):
  // config.goalTarget replaces the SHARK threshold (75) and every stage
  // threshold scales proportionally (0 stays 0, strictly increasing).
  // 0 = [0,6,18,40,75] exact.
  function stageThresholds() {
    var base = SETTINGS.stages.map(function (s) { return s.at; });
    var anchor = base[base.length - 1];
    var target = TikLive.goalTarget(anchor);
    if (target === anchor) return base;
    var factor = target / anchor, out = [], prev = -1;
    base.forEach(function (at) {
      var v = at === 0 ? 0 : Math.max(prev + 1, Math.round(at * factor));
      out.push(v); prev = v;
    });
    return out;
  }
  function sharkThreshold() {
    var t = stageThresholds();
    return t[t.length - 1];
  }
  function stageOf(fish) {
    var th = stageThresholds(), s = 0;
    for (var i = 0; i < th.length; i++) {
      if (fish.growth >= th[i]) s = i;
    }
    return s;
  }
  function viewerFish() {
    return state.fish.filter(function (f) { return !f.ambient; });
  }
  window.addEventListener('crowd-power', () => {
    for (const fish of viewerFish()) fish.shieldUntil=Math.max(fish.shieldUntil||0,Date.now()+15000);
    setBanner('Reef guard • 15s of shields!', 'frenzy');
  });
  function sharkCount() {
    return state.fish.filter(function (f) {
      return stageOf(f) === SETTINGS.stages.length - 1;
    }).length;
  }
  function frenzyActive() { return now() < state.frenzyEndsAt; }
  function floatText(text, xPct, yPct) {
    var el = document.createElement('div');
    el.className = 'aq-float';
    el.textContent = text;
    el.style.left = (xPct != null ? xPct : 24 + rng() * 52) + '%';
    el.style.top = (yPct != null ? yPct : 36 + rng() * 28) + '%';
    var olds6 = document.querySelectorAll('.aq-float'); olds6.forEach(function (o) { if (o.textContent === text) o.remove(); }); olds6 = document.querySelectorAll('.aq-float'); for (var oi6 = 0; oi6 < olds6.length; oi6++) olds6[oi6].remove(); /*PASS8 dedupe+cap1*/
    $('aq-scene').appendChild(el);
    setTimeout(function () { el.remove(); }, 3300);
  }
  function bubbleBurst(n) {
    var fx = $('aq-fx');
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      d.className = 'aq-bubble';
      d.textContent = rng() < 0.7 ? '🫧' : '✨';
      d.style.left = (rng() * 94) + '%';
      d.style.bottom = '-30px';
      d.style.animationDelay = (rng() * 0.6) + 's';
      fx.appendChild(d);
      (function (el) { setTimeout(function () { el.remove(); }, 3400); })(d);
    }
  }

  // ------------------------------------------------------------ fish life
  function spawnFish(name, photoUrl, ambient, credit) {
    var fish = {
      name: name, photoUrl: photoUrl || '', ambient: !!ambient, lastActive: now(),
      x: 120 + rng() * 790, y: 220 + rng() * 520,
      vx: (rng() < 0.5 ? -1 : 1) * (30 + rng() * 40), vy: 0,
      dir: 1, growth: 0, credit: credit || 0,
      timesEaten: 0, eats: 0, stage: 0,
      respawnAt: 0, huntReadyAt: 0, trickUntil: 0, sparkleUntil: 0, shieldUntil: 0, // depth golden shell
      squashAt: 0, idleAt: 0, nextIdleAt: 0, lookX: 1, lookY: 0,
      seed: rng() * 1000, target: null
    };
    fish.dir = fish.vx >= 0 ? 1 : -1;
    state.fish.push(fish);
    if (!ambient) state.byName[name] = fish;
    return fish;
  }
  function ensureFish(viewer, via, receivedAt=now()) {
    rememberViewer(viewer);
    var existing = state.byName[viewer.name];
    if (existing) return existing;
    var queued = state.waiting.filter(function (w) {
      return w.name === viewer.name;
    })[0];
    if (queued) return null;
    if (viewerFish().length >= SETTINGS.tankCap) {
      state.waiting.push({ name: viewer.name, lastActive:receivedAt,
        photoUrl: viewer.photoUrl || '', credit: 0 });
      setStatus('⏳ Tank full — ' + viewer.name +
        ' is waiting to swim in (' + state.waiting.length + ' waiting).');
      feed.push({ viewer: viewer, text: '⏳ waiting to swim in' });
      render();
      return null;
    }
    var fish = spawnFish(viewer.name, viewer.photoUrl, false, state.resting[viewer.name] || 0);
    fish.lastActive=receivedAt;
    delete state.resting[viewer.name];
    fish.sparkleUntil = now() + 1800;
    fish.arrived = now();
    state.lastEvent = 'spawn:' + viewer.name;
    setStatus('🐠 ' + viewer.name + '’s fish swims in! Gift to grow it toward 🦈.');
    feed.push({ viewer: viewer, text: '🐠 fish claimed' + (via ? ' (' + via + ')' : '') });
    TikLive.audio.pop();
    render();
    return fish;
  }
  function drainWaiting() {
    while (state.waiting.length &&
           viewerFish().length < SETTINGS.tankCap) {
      var w = state.waiting.shift();
      var fish = spawnFish(w.name, w.photoUrl, false, w.credit+(state.resting[w.name]||0));
      fish.lastActive=w.lastActive||now();
      fish.arrived = now();
      delete state.resting[w.name];
      fish.sparkleUntil = now() + 1800;
      feed.push({ text: '🐠 ' + w.name + ' swam in from the waiting list!' });
      setStatus('🐠 ' + w.name + ' finally swims in — banked growth applied!');
    }
  }
  function addCredit(fish, amount, why) {
    var total = amount * (frenzyActive() ? 2 : 1);
    fish.credit += total;
    if (why) fish.lastWhy = why;
    return total;
  }
  function onStageUp(fish, from, to) {
    var st = SETTINGS.stages[to];
    if (fish.ambient) return;
    fish.evolvedAt = now();
    state.lastEvent = 'stage:' + fish.name + ':' + st.id;
    if (to === SETTINGS.stages.length - 1) {
      setBanner('🦈 ' + fish.name.toUpperCase() + ' IS A SHARK! 🦈', 'frenzy');
      setStatus('🦈 ' + fish.name + ' reached the top of the food chain — small fish, swim!');
      feed.push({ text: '🦈 ' + fish.name + ' became a SHARK!' });
      floatText('🦈 SHARK! ' + fish.name);
      bubbleBurst(18);
      TikLive.audio.fanfare();
      setTimeout(function () {
        if (state.phase === 'swim' && !frenzyActive()) {
          setBanner('🫧 THE TANK IS OPEN — comment “fish” to claim yours!');
        }
      }, 3200);
    } else {
      setStatus(st.emoji + ' ' + fish.name + ' grew into a ' + st.name + '!');
      feed.push({ text: st.emoji + ' ' + fish.name + ' → ' + st.name });
      floatText(st.emoji + ' ' + fish.name + ' grew!');
      TikLive.audio.beep(620 + to * 140, 200);
    }
    fish.sparkleUntil = now() + 1600;
    fish.squashAt = now();
    canvasFloat(st.emoji + ' ' + st.name.toUpperCase() + '!', fish.x, fish.y - 90,
      to === SETTINGS.stages.length - 1 ? '#fde047' : '#bae6fd', 46);
    if (to === SETTINGS.stages.length - 1) addShake(8, 320);
    render();
  }
  function applyCredit(fish, dt) {
    if (fish.credit <= 0 || fish.respawnAt > now()) return;
    var move = Math.min(fish.credit, SETTINGS.growthApplyPerSec * dt);
    var sharkAt = sharkThreshold();
    var isShark = stageOf(fish) === SETTINGS.stages.length - 1;
    if (!isShark && fish.growth + move >= sharkAt &&
        sharkCount() >= SETTINGS.sharkCap) {
      // Shark cap full: hold just below shark, credit stays banked.
      move = Math.max(0, sharkAt - 1 - fish.growth);
      if (move <= 0) return;
    }
    var before = stageOf(fish);
    fish.growth += move;
    fish.credit -= move;
    var after = stageOf(fish);
    fish.stage = after;
    if (after > before) onStageUp(fish, before, after);
  }
  function dropFood(n, why) {
    n += (typeof depthDelta === 'function' ? depthDelta().pelletBonus : 0); // depth FEAST
    for (var i = 0; i < n; i++) {
      const lane=why==='100 likes';
      state.pellets.push({ x: lane?70+(i+rng()*.64)*900/n:90+rng()*850, y: 120 + rng() * 60,
        vy: (lane?67:26) + rng() * 30, gold:now()<state.buffetUntil });
    }
    if (state.pellets.length > 120) state.pellets.splice(0, state.pellets.length - 120);
    state.foodUntil = now() + 2000;
    state.foodDrops++;
    state.lastEvent = 'food:' + why;
    setMoment('🍽️ Food drop (' + why + ') — fastest fish nibbles +' +
      SETTINGS.foodGrowth + ' growth!');
    TikLive.audio.beep(980, 140);
  }
  function startFrenzy(byStreamer) {
    state.frenzyEndsAt = now() + SETTINGS.frenzyMs;
    state.nextFrenzyAt = now() + SETTINGS.frenzyIntervalMs;
    dropFood(SETTINGS.pelletsPerFrenzy, 'feeding frenzy');
    setBanner('🍽️ FEEDING FRENZY — DOUBLE GROWTH! 🍽️', 'frenzy');
    setStatus('🍽️ Feeding frenzy! Every gift grows double until it ends.');
    feed.push({ text: '🍽️ feeding frenzy' + (byStreamer ? ' (streamer)' : '') });
    bubbleBurst(14);
    TikLive.audio.chaChing();
    render();
  }
  function endFrenzy() {
    state.frenzyEndsAt = 0;
    if (state.phase === 'swim') {
      setBanner('🫧 THE TANK IS OPEN — comment “fish” to claim yours!');
    }
    feed.push({ text: '🍽️ frenzy over — growth back to normal' });
    render();
  }
  function biggestFish() {
    var list = viewerFish().slice().sort(function (a, b) {
      return (b.growth - a.growth) || (b.eats - a.eats);
    });
    return list;
  }
  function startCrowning(byStreamer) {
    var list = biggestFish();
    state.nextCrownAt = now() + SETTINGS.crownIntervalMs;
    if (!list.length) {
      feed.push({ text: '👑 crowning skipped — no viewer fish yet' });
      return;
    }
    if (typeof D !== 'undefined' && D) { D.comeback = null; } // depth: no RESCUE in ceremony
    state.phase = 'crowning';
    state.crownings++;
    state.ceremonyEndsAt = now() + SETTINGS.ceremonyMs;
    var winner = list[0];
    state.crownHolder = winner.name;
    state.champion = {stage:stageOf(winner), growth:Math.round(winner.growth)};
    var st = SETTINGS.stages[stageOf(winner)];
    $('aq-ceremony-emoji').textContent = '👑' + st.emoji + '🎉';
    $('aq-ceremony-sub').textContent = winner.name + ' the ' + st.name +
      ' — biggest fish in the tank!';
    $('aq-ceremony-stand').innerHTML = list.slice(0, 3).map(function (f, i) {
      return ['🥇', '🥈', '🥉'][i] + ' ' + TikLive.escapeHtml(f.name) +
        ' — ' + SETTINGS.stages[stageOf(f)].emoji + ' ' +
        Math.round(f.growth) + ' growth · ' + f.eats + ' meal' +
        (f.eats === 1 ? '' : 's') + ' · eaten ' +
        f.timesEaten + '×';
    }).join('<br>');
    $('aq-ceremony').classList.remove('hidden');
    setBanner('👑 BIGGEST FISH: ' + winner.name.toUpperCase() + ' 👑', 'crowning');
    setStatus('👑 ' + winner.name + ' wears the crown until the next crowning!');
    feed.push({ text: '👑 ' + winner.name + ' crowned biggest fish' +
      (byStreamer ? ' (streamer)' : '') });
    bubbleBurst(24);
    addShake(9, 450);
    var topGifter = gifterRows()[0];
    $('aq-ceremony-recap').textContent =
      '📊 Cycle ' + state.cycle + ' recap: ' + state.hunts + ' hunts · ' +
      state.totalGifts + ' gifts · ' + TikLive.fmtNum(state.totalLikes) +
      ' likes' + (topGifter ? ' · top gifter ' + topGifter.name +
      ' (' + TikLive.fmtNum(topGifter.value) + ' coins)' : '');
    TikLive.audio.fanfare();
    save();
    render();
  }
  function endCrowning() {
    if (typeof D !== 'undefined' && D) { D.comeback = null; D.comebackUsed = false; } // depth RESCUE re-arms per crowning cycle
    state.phase = 'swim';
    state.cycle++;
    $('aq-ceremony').classList.add('hidden');
    setBanner('🫧 THE TANK IS OPEN — comment “fish” to claim yours!');
    setStatus('🐠 A new cycle — grow, hunt, and take ' +
      (state.crownHolder || 'the crown') + '’s crown!');
    feed.push({ text: '🫧 cycle ' + state.cycle + ' — tank open' });
    render();
  }
  function eatFish(predator, prey) {
    prey.timesEaten++;
    prey.growth = 0;
    // Pending gift credit survives a respawn.
    prey.stage = 0;
    prey.respawnAt = now() + SETTINGS.respawnMs;
    prey.x = 100 + rng() * 830;
    prey.y = 240 + rng() * 480;
    predator.eats++;
    predator.huntReadyAt = now() + SETTINGS.huntCooldownMs * (typeof depthDelta === 'function' ? depthDelta().huntCooldownMult : 1); // depth FEAST
    predator.target = null;
    addCredit(predator, SETTINGS.eatGrowth + (typeof depthDelta === 'function' ? depthDelta().eatBonus : 0), 'meal'); // depth FEAST
    state.hunts++;
    state.lastEvent = 'eat:' + predator.name + '>' + prey.name;
    setStatus('🦈 GULP! ' + predator.name + ' ate ' + prey.name +
      ' — respawning as a goldfish…');
    setMoment('🦈 ' + predator.name + ' is full — hunt cooldown, tank is safe (for now)');
    feed.push({ text: '🦈 ' + predator.name + ' ate ' + prey.name +
      ' (' + prey.timesEaten + '× eaten)' });
    floatText('🦈 GULP! ' + prey.name + ' eaten!', prey.x / 10.32, prey.y / 10.2);
    predator.squashAt = now();
    addShake(6, 275);
    canvasFloat('GULP! +' + SETTINGS.eatGrowth, predator.x, predator.y - 80, '#fda4af', 44);
    bubbleBurst(10);
    if (typeof checkComeback === 'function') checkComeback(); // depth RESCUE watch
    TikLive.audio.thud();
    TikLive.audio.beep(180, 320);
    render();
  }

  // ------------------------------------------------------------ gifts
  function applyGift(g) {
    var viewer = rememberViewer(g.viewer);
    state.gifters[viewer.name] = (state.gifters[viewer.name] || 0) + g.coins;
    var growth = SETTINGS.growthByTier[g.tier] +
      Math.floor(g.coins / SETTINGS.growthPerCoins) +
      (typeof depthDelta === 'function' ? depthDelta().giftBonus : 0); // depth GROW
    var fish = ensureFish(viewer, 'gift', g.receivedAt);
    advanceTreasure(1);
    if (fish) {
      fish.aura = g.tier;
      fish.auraUntil = now() + 4500;
      fish.shieldUntil = Math.max(fish.shieldUntil, now() + 4500);
      spawnFx(fish.x,fish.y,28,FX_COLORS,220);
    }
    state.lastEvent = 'gift:' + g.tier + ':' + viewer.name;
    if (!fish) {
      // Over tank cap: growth banks on the waiting entry, never drops.
      var w = state.waiting.filter(function (x) {
        return x.name === viewer.name;
      })[0];
      if (w) w.credit += growth * (frenzyActive() ? 2 : 1);
      setStatus('🎁 ' + viewer.name + '’s gift banked — growth applies ' +
        'the moment their fish swims in.');
      feed.push({ viewer: viewer, text: '🎁 ' + g.coins + ' coins (banked)' });
    } else {
      var total = addCredit(fish, growth, 'gift');
      announceReef(viewer.name + '  +' + total + ' growth', 2500);
      setStatus('🎁 ' + viewer.name + ' gifted ' + g.coins + ' — +' +
        Math.round(total) + ' growth' + (frenzyActive() ? ' (frenzy ×2!)' : '') + '!');
      feed.push({ viewer: viewer, text: '🎁 ' + g.coins + ' coins → +' +
        Math.round(total) + ' growth' });
      floatText('🎁 +' + Math.round(total) + ' ' + viewer.name,
        fish.x / 10.32, Math.max(18, fish.y / 10.2 - 8));
      fish.squashAt = now();
      canvasFloat('+' + Math.round(total) + ' growth', fish.x, fish.y - 70,
        g.tier === 'large' ? '#fde047' : '#a7f3d0', g.tier === 'large' ? 48 : 38);
      state.combo = now() < state.comboUntil ? state.combo+1 : 1;
      state.comboUntil = now()+4000;
      if (state.combo >= 3) canvasFloat('COMBO ×' + state.combo, 516, 210, '#fdba74', 54);
      if (g.tier === 'large') {
        TikLive.audio.chaChing();
        TikLive.audio.beep(1047, 240); addShake(7, 300);
      } else if (g.tier === 'medium') TikLive.audio.chaChing();
      else TikLive.audio.beep(700 + Math.min(state.combo, 8) * 60, 150);
    }
    render();
    save();
  }


  /* ---- DEPTH PASS (bespoke aquarium; tank ecosystem unchanged):
     Tide charge — plain chat (+3, 5s per-viewer gate) and SURGE pumps
     (+6, 5s) raise it, gifts (+6/+10/+14 by tier), likes (+1 per 10),
     shares and follows (+5) too; at 60-99 SURGE claims it: the
     claimer's OWN fish gets +12 growth credit and a 6-pellet food
     burst (an unjoined claimer auto-claims a fish first, exactly like
     an unjoined gifter; over tank cap the credit banks on the waiting
     entry, never dropped). At 100 unspent a WHIRLPOOL: pellets wash
     away (floored at 0) and the biggest fish is spooked off hunting
     for 10s — growth and banked credit are NEVER taken (paid growth
     is untouchable; shark cap untouched).
     GROW vs FEAST vote, first to 3 distinct, switchable, 45s (grow:
     every gift +4 bonus growth; feast: food drops +4 pellets, meals
     +4 growth, hunt cooldown halved).
     NET hazard: 3 distinct viewers chanting NET (or the periodic
     armed net, 50s, 2+ viewer fish) vs SNIP x3 distinct in 8s
     (+10 charge) or it bites (charge -15 floored at 0, pellets
     scooped, biggest fish spooked — growth/credit never taken).
     RESCUE x3 comeback: opens when the smallest viewer fish trails
     the biggest by 40+ growth (recently-eaten fish are the usual
     target) — RESCUE x3 distinct gives it +15 growth credit and an
     instant respawn, once per crowning cycle, re-armed each cycle.
     A GOLDEN SHELL to claim (SHELL: claimer's fish — auto-claimed
     like a gift if none — gets a 60s hunt shield: predators ignore
     it entirely, plus +6 growth credit) every 5 gifts.
     Tank Crew XP ranks persisted in localStorage. All depth words
     exact-match (case-insensitive) and are intercepted BEFORE the
     comment handler's ensureFish/trick — critical here because any
     first comment spawns a fish: a depth word never spawns a fish
     and never triggers the flip trick by itself (only a successful
     SURGE/SHELL benefit auto-claims, like a gift); inactive
     SNIP/RESCUE/SHELL are no-ops with no XP. ---- */
  var CREW_KEY = TikLive.roomKey(standalone ? '111-aquarium-crew' : 'reef-crew-practice');
  var D = { charge: 0, surgeClaims: 0, overflows: 0, overflowUntil: 0,
    growVotes: 0, feastVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, snip: null,
    snipWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    goldenPending: 0, shellClaims: 0, giftsSeen: 0,
    fans: {}, rankUps: 0, chatAt: {}, surgeAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans = savedCrew; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Fry', 'Swimmer', 'Reef Keeper', 'Captain', 'Tank Legend'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      feed.push({ text: '🌟 ' + viewer.name + ' rises to ' + RANK_NAMES[b.rank] + ' in the tank crew.' }); }
    saveCrew();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  function depthDelta() {
    var d = { giftBonus: 0, pelletBonus: 0, eatBonus: 0, huntCooldownMult: 1 };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'grow') { d.giftBonus = 4; }
    else if (D.mode === 'feast') { d.pelletBonus = 4; d.eatBonus = 4; d.huntCooldownMult = 0.5; }
    return d;
  }
  function spookBiggest() {
    var big = biggestFish()[0];
    if (big) big.huntReadyAt = Math.max(big.huntReadyAt, Date.now() + 10000);
    return big;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      var washed = state.pellets.length;
      state.pellets = [];
      var big = spookBiggest();
      setBanner('🌀 WHIRLPOOL! The tide hit 100 unspent!', 'frenzy');
      setStatus('🌀 Whirlpool! ' + washed + ' pellets washed away' +
        (big ? ', ' + big.name + ' spooked off hunting' : '') +
        ' — claim SURGE at 60-99! Growth and banked credit safe.');
      feed.push({ text: '🌀 WHIRLPOOL: tide 100 unspent — pellets washed, biggest fish spooked. Paid growth safe.' });
      bubbleBurst(12);
      TikLive.audio.sad();
      render();
    } else D.charge += n;
    renderDepth();
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback || D.comebackUsed) return;
    if (state.phase !== 'swim') return;
    var list = biggestFish();
    if (list.length < 2) return;
    var smallest = list.slice().sort(function (a, b) {
      return (a.growth - b.growth) || (b.timesEaten - a.timesEaten);
    })[0];
    if (list[0].growth - smallest.growth < 40) return;
    D.comeback = { by: {}, count: 0, voters: [], target: smallest.name };
    feed.push({ text: '🛟 ' + smallest.name + ' trails ' + list[0].name +
      ' by ' + Math.round(list[0].growth - smallest.growth) +
      ' growth — chat comeback: RESCUE x3 for +15 growth!' });
    setStatus('🛟 RESCUE x3 to lift ' + smallest.name + '!');
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    if(!viewerFish().some(f=>canCatch(f,t))){
      D.chantBy={};D.chantVotes=0;
      announceReef('No exposed fish to net',2100);
      return;
    }
    D.lastHazardAt = t; D.hazardUntil = t + netMs; D.hazards++;
    D.nextHazardAt = t + 50000;
    D.snip = { by: Object.create(null), count: 0, caught: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    setStatus('🥅 A NET drops over the tank! Chat SNIP x3 in 8s!');
    feed.push({ text: '🥅 NET' +
      (caller ? ' (called in by ' + caller + ')' : '') +
      ' — chat: SNIP x3 in 8s or it scoops the tank!' });
    renderDepth();
  }
  function hazardBite() {
    const caught=resolveNet(state,D,now(),false);
    D.snip = null; D.hazardWins++;
    if(!caught){
      setStatus('All swimmers dodged the net!');
      render();return;
    }
    D.charge = Math.max(0, D.charge - 15);
    var scooped = state.pellets.length;
    state.pellets = [];
    var big = spookBiggest();
    setStatus('🥅 The net scoops — tide -15, ' + scooped + ' pellets gone' +
      (big ? ', ' + big.name + ' spooked' : '') + '! Growth safe.');
    feed.push({ text: '🥅 Net caught '+caught+' for 5s. Tide -15, pellets scooped. Growth safe.' });
    TikLive.audio.sad();
    render();
  }
  function resetDepthAll(keepCrew) {
    D.netCutAt = 0;D.hauledAt=0;D.lastCatch=0;
    D.charge = 0; D.surgeClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.growVotes = 0; D.feastVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.snip = null;
    D.snipWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.goldenPending = 0; D.shellClaims = 0; D.giftsSeen = 0;
    D.fans = {}; D.rankUps = 0; D.chatAt = {}; D.surgeAt = {};
    if (!keepCrew) try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { surge: document.getElementById('d-surge'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.surge, '🌀 WHIRLPOOL!', 'd-bad');
    else set(dEls.surge, D.charge >= 60 ? '🌊 SURGE ' + D.charge + '!' : '🌊 tide ' + D.charge + '/60',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, '🌱GROW ' + D.growVotes + '·🍽️FEAST ' + D.feastVotes +
      (D.mode === 'grow' ? ' 🌱' : D.mode === 'feast' ? ' 🍽️' : ''), D.mode ? 'd-ready' : '');
    var shielded = viewerFish().filter(function (f) { return f.shieldUntil > Date.now(); })[0];
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '✂️ SNIP ' + (D.snip ? D.snip.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context, '🛟 RESCUE ' + D.comeback.count + '/3', 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🥅 NET ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🐚 SHELL ×' + D.goldenPending + '!', 'd-ready');
    else if (shielded) set(dEls.context, '🐚 ' + shielded.name.slice(0, 8) + ' shielded', 'd-ready');
    else set(dEls.context, '🐚 shell ' + (D.giftsSeen % 5) + '/5 gifts', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Tank Crew XP', '');
  }
  // Benefit target: the claimer's own fish; an unjoined claimer
  // auto-claims one exactly like an unjoined gifter. Over tank cap
  // ensureFish queues them and the caller banks the credit instead.
  function claimFish(ev) { return ensureFish(ev.viewer, 'depth'); }
  function bankWaiting(name, amount) {
    var w = state.waiting.filter(function (x) { return x.name === name; })[0];
    if (w) w.credit += amount * (frenzyActive() ? 2 : 1);
    return !!w;
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    rememberViewer(ev.viewer);
    if (word === 'SURGE') {
      if (D.charge >= 60) {
        D.charge = 0; D.surgeClaims++; awardXP(ev.viewer, 10);
        var fish = claimFish(ev);
        if (fish) { addCredit(fish, 12, 'surge'); fish.sparkleUntil = Date.now() + 2000; }
        else bankWaiting(name, 12);
        dropFood(6, 'SURGE');
        bubbleBurst(10);
        feed.push({ text: '🌊 SURGE! ' + name + ' claims the tide — ' +
          (fish ? fish.name + ' +12 growth, food burst!' : 'growth banked until they swim in, food burst!') });
        setStatus('🌊 SURGE! ' + name + ' rides the tide!');
        TikLive.audio.fanfare();
        render();
      } else if (Date.now() - (D.surgeAt[name] || 0) >= 5000) {
        D.surgeAt[name] = Date.now();
        feed.push({ viewer: ev.viewer, text: '🌊 pumps the tide — ' +
          (D.charge + 6) + '/60 (SURGE claims at 60-99).' });
        addCharge(6);
      }
    } else if (word === 'GROW' || word === 'FEAST') {
      var vside = word === 'GROW' ? 'grow' : 'feast';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'grow') D.growVotes--; else if (prev === 'feast') D.feastVotes--;
        D.voters[name] = vside;
        if (vside === 'grow') D.growVotes++; else D.feastVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        feed.push({ viewer: ev.viewer, text: (vside === 'grow' ? '🌱 GROW' : '🍽️ FEAST') +
          ' — GROW ' + D.growVotes + ' · FEAST ' + D.feastVotes +
          ' (first to 3 sets the current).' });
        if (D.growVotes >= 3 || D.feastVotes >= 3) {
          D.mode = D.growVotes >= 3 ? 'grow' : 'feast';
          D.modeUntil = Date.now() + 45000;
          D.growVotes = 0; D.feastVotes = 0; D.voters = {};
          feed.push({ text: D.mode === 'grow'
            ? '🌱 GROW current for 45s — every gift +4 bonus growth!'
            : '🍽️ FEAST current for 45s — food drops +4 pellets, meals +4, hunt cooldown halved!' });
          render();
        }
      }
    } else if (word === 'NET') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 20000)
        feed.push({ viewer: ev.viewer, text: '🥅 the tank stays safe — no net right now.' });
      else if (!Object.hasOwn(D.chantBy,name)) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else feed.push({ viewer: ev.viewer, text: '🥅 NET ' + D.chantVotes +
          '/3 — a shadow falls over the tank…' });
      }
    } else if (word === 'SNIP') {
      if (Date.now() < D.hazardUntil && D.snip && !Object.hasOwn(D.snip.by,name)) {
        D.snip.by[name] = 1; D.snip.count++;
        awardXP(ev.viewer, 5);
        if (D.snip.count >= 3) {
          D.netCutAt = now();
          resolveNet(state,D,D.netCutAt,true);
          D.hazardUntil = 0; D.snip = null; D.snipWins++;
          spawnFx(516,320,34,['#dbffa1','#63ffdd','#fff'],395);
          TikLive.audio.beep(820,180);
          setStatus('✂️ SNIP — the net is cut, tank is safe!');
          feed.push({ text: '✂️ SNIP — chat cuts the net, +10 tide charge.' });
          addCharge(10);
        } else feed.push({ viewer: ev.viewer, text: '✂️ SNIP ' + D.snip.count + '/3 — cut the net!' });
      }
    } else if (word === 'RESCUE') {
      if (D.comeback && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var voters = D.comeback.voters;
          var target = state.byName[D.comeback.target];
          D.comeback = null; D.comebackUsed = true; D.comebackWins++;
          if (target) {
            target.respawnAt = 0;
            addCredit(target, 15, 'rescue');
            target.sparkleUntil = Date.now() + 2200;
          }
          bubbleBurst(10);
          feed.push({ text: '🛟 RESCUE — chat comeback! ' +
            voters.join(', ') + ' lift ' + (target ? target.name : 'the smallest fish') +
            ': +15 growth, back in the swim!' });
          setStatus('🛟 RESCUE! The smallest fish finds a second wind!');
          TikLive.audio.fanfare();
          render();
        } else feed.push({ viewer: ev.viewer, text: '🛟 RESCUE ' + D.comeback.count + '/3 — keep shouting…' });
      }
    } else if (word === 'SHELL') {
      if (D.goldenPending > 0) {
        var sfish = claimFish(ev);
        if (!sfish && !state.waiting.some(function (x) { return x.name === name; })) return;
        D.goldenPending--; D.shellClaims++;
        awardXP(ev.viewer, 15);
        if (sfish) {
          sfish.shieldUntil = Date.now() + 60000;
          addCredit(sfish, 6, 'golden shell');
          sfish.sparkleUntil = Date.now() + 2200;
        } else bankWaiting(name, 6);
        bubbleBurst(10);
        feed.push({ text: '🐚 ' + name +
          ' claims the GOLDEN SHELL — ' + (sfish ? sfish.name +
          ' is shielded from hunters for 60s, +6 growth!' :
          'growth banked until they swim in!') });
        setStatus('🐚 GOLDEN SHELL! ' + name + ' takes the golden shell!');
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
      feed.push({ text: '🐚 A GOLDEN SHELL glints on the sand — chat: SHELL to claim it!' });
    }
    awardXP(ev.viewer, ev.tier === 'small' ? 5 : ev.tier === 'medium' ? 8 : 20);
    addCharge(ev.tier === 'small' ? 6 : ev.tier === 'medium' ? 10 : 14);
    checkComeback();
  }
  renderDepth();
  // depth: periodic net, hazard expiry, mode expiry, comeback watch
  setInterval(function () {
    if (!owner || state.raid || !TikLive.isConnected()) return;
    var t = Date.now();
    if (state.phase === 'swim' && !state.patrol && !D.snip && viewerFish().length >= 2 &&
        state.fish.some(f=>canCatch(f,t)) &&
        t >= D.nextHazardAt && t >= D.hazardUntil && t - D.lastHazardAt >= 20000) startHazard(null);
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 250);

  // ------------------------------------------------------------ events
  function handleSocial({command,arg},fish) {
    const t=now(), chat=state.chat;
    if (command==='rank') {
      if(fish.rankUntil>t)return;
      fish.rankUntil=t+5500;
      fish.sparkleUntil=t+950;
      return;
    }
    if (command==='color') {
      if(!arg){announceReef('Try COLOR pink or COLOR blue',3000);return}
      if(fish.nextColor>t && arg!=='off')return;
      fish.nextColor=t+2600;
      fish.trail=colors[arg];
      fish.squashAt=t;
      spawnFx(fish.x,fish.y,15,[fishColor(fish,t)||'#8fffff','#fff'],140);
      return;
    }
    if (command==='cheer') {
      if(fish.nextCheer>t)return;
      const others=viewerFish().filter(f=>f!==fish);
      const target=arg?others.find(f=>f.name.toLowerCase()===arg):
        others.sort((a,b)=>(a.growth+a.credit)-(b.growth+b.credit))[0];
      if(!target){
        if(!(chat.hintUntil>t)){
          chat.hintUntil=t+6000;
          announceReef('CHEER another player in the reef',2100);
        }
        return;
      }
      fish.nextCheer=t+15000;
      fish.squashAt=t;
      addCredit(fish,1,'cheer');
      const amount=addCredit(target,3,'cheer');
      target.sparkleUntil=t+2400;
      target.cheeredUntil=t+3400;
      awardXP(fish,1);
      chat.cheerCount++;
      chat.cheers=chat.cheers.filter(a=>t-a.start<1400).slice(-11);
      chat.cheers.push({x:fish.x,y:fish.y,to:target.name,start:t});
      canvasFloat('♥ +'+amount,target.x,target.y-46,'#ffbada',44);
      TikLive.audio.pop();
      return;
    }
    if (command==='dance') {
      if(chat.partyEnd>t) {
        if(!(fish.trickUntil>t))fish.trickUntil=t+1400;
        return;
      }
      if(chat.nextParty>t)return;
      if(chat.voteEnd<=t){chat.votes=[];chat.voteEnd=t+20000}
      const voter=fish.name.toLowerCase();
      if(chat.votes.includes(voter))return;
      chat.votes.push(voter);
      fish.trickUntil=t+1400;
      TikLive.audio.beep(420+chat.votes.length*130,115);
      if(chat.votes.length<3)return;
      chat.partyEnd=t+12000;
      chat.nextParty=chat.partyEnd+30000;
      chat.parties++;
      for(const f of viewerFish()){
        const dancer=chat.votes.includes(f.name.toLowerCase());
        addCredit(f,dancer?4:2,'dance');
        f.sparkleUntil=t+1550;
        if(dancer)awardXP(f,2);
      }
      chat.votes=[];chat.voteEnd=0;
      TikLive.audio.fanfare();
    }
  }
  TikLive.on('comment', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalComments++;
    const action=parseCommand(ev.text);
    var depthWord = action?.command.toUpperCase() || '';
    // depth words exact-match, intercepted BEFORE ensureFish/trick, so a
    // depth word never spawns a fish or triggers the flip by itself
    if (['SURGE', 'GROW', 'FEAST', 'NET', 'SNIP', 'RESCUE', 'SHELL'].indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord); render(); return;
    }
    var text = action?.command || '';
    if(text==='help') {
      if(now()-state.chat.helpAt>15000)state.chat.helpAt=now();
      render();
      return;
    }
    var hadFish = !!state.byName[viewer.name];
    var fish = ensureFish(viewer, 'comment');
    if(action && ['rank','dance','cheer','color'].includes(text)) {
      if(fish)handleSocial(action,fish);
      render();
      return;
    }
    if(text==='bite' && fish) {
      const t=now();
      if(t<state.buffetUntil && !(fish.nextBite>t)) {
        fish.nextBite=t+3000;
        fish.biteAt=t;
        fish.sparkleUntil=t+1100;
        fish.shieldUntil=Math.max(fish.shieldUntil,t+2000);
        state.bites++;
        const value=addCredit(fish,6,'buffet');
        canvasFloat('+'+value+' BITE!',fish.x,fish.y-70,'#ffea71',42);
        TikLive.audio.beep(760,140);
      }
      render();
      return;
    }
    if (text === 'open') {
      if (fish) advanceTreasure(1, fish);
      render();
      return;
    }
    if (text === 'dash' && fish) {
      startDash(fish);
      render();
      return;
    }
    if (text === 'fish' || text === 'me') {
      if (!hadFish && fish) awardXP(viewer, 2); // depth crew XP
      state.lastEvent = 'claim:' + viewer.name;
      if (hadFish) setStatus('🐠 ' + viewer.name + ' already has a fish — gift to grow it!');
      feed.push({ viewer: viewer, text: '💬 ' + text + ' — fish claimed' });
    } else if (fish && hadFish) {
      // Plain chat raises tide charge (5s per-viewer gate) + crew XP.
      if (Date.now() - (D.chatAt[viewer.name] || 0) >= 5000) {
        D.chatAt[viewer.name] = Date.now(); awardXP(viewer, 1); addCharge(3);
      }
      // Later comments: a trick, once per cooldown.
      if (!(fish.nextTrick > now())) {
        fish.nextTrick = now() + SETTINGS.trickCooldownMs;
        fish.trickUntil = now() + 1400;
        state.tricks++;
        state.lastEvent = 'trick:' + viewer.name;
        setStatus('🫧 ' + viewer.name + '’s fish does a bubble-ring flip!');
        feed.push({ viewer: viewer, text: '🫧 trick flip!' });
        floatText('🫧 ' + viewer.name + ' flip!', fish.x / 10.32, fish.y / 10.2 - 6);
        TikLive.audio.pop();
      } else {
        feed.push({ viewer: viewer, text: '💬 ' + (ev.text || '').slice(0, 42) });
      }
    } else {
      if (Date.now() - (D.chatAt[viewer.name] || 0) >= 5000) {
        D.chatAt[viewer.name] = Date.now(); awardXP(viewer, 1); addCharge(3);
      }
      feed.push({ viewer: viewer, text: '💬 ' + (ev.text || '').slice(0, 42) });
    }
    render();
  });
  function flushLikes() {
    var batch=state.pendingLikes;
    if (!batch) return;
    state.pendingLikes=0;
    state.totalLikes += batch;
    addCharge(Math.floor(batch / 10)); // depth: likes raise tide charge
    state.likeProgress += batch;
    for (var i = 0; i < Math.min(18, Math.ceil(batch / 5)); i++) {
      hearts.push({ x: 100 + rng()*820, born: now() + i*45 });
    }
    hearts = hearts.slice(-32);
    var drops = Math.floor(state.likeProgress / SETTINGS.likesPerFoodDrop);
    state.likeProgress %= SETTINGS.likesPerFoodDrop;
    if (drops) advanceTreasure(drops);
    state.pendingDrops+=drops;
    render();
  }
  function feedWave(t) {
    state.pendingDrops--;
    state.nextDrop=t+(state.pendingDrops>8 ? 350 : 900);
    state.likeDrops++;
    state.fedAt=t;
    if (state.likeDrops%5===0) {
      state.buffetUntil=Math.max(t,state.buffetUntil)+15000;
      TikLive.audio.fanfare();
    }
    dropFood(SETTINGS.pelletsPerLikeDrop, '100 likes');
    spawnFx(516,159,28,['#ffcb58','#ff5d87','#fff8ba'],360);
    feed.push({text:'100 likes! Food wave '+state.likeDrops});
    render();
  }
  TikLive.on('like', function (ev) {
    const fish=ensureFish(ev.viewer, 'like');
    const name=ev.viewer.name, key='id:'+(ev.viewer.id||name);
    const prev=state.personal[key]||0;
    const total=ev.personLikes??(prev+(ev.count||1));
    const milestones=ev.milestones??(Math.floor(total/100)-Math.floor(prev/100));
    if(ev.personLikes==null)state.personal[key]=total;
    if(total>(state.topFeeder?.likes||0))state.topFeeder={name,likes:total};
    if(milestones>0) {
      const growth=5*milestones;
      if(fish) {
        const bonus=addCredit(fish,growth,'likes');
        fish.sparkleUntil=now()+2100;
        fish.squashAt=now();
        canvasFloat('+'+bonus+' likes bonus',fish.x,fish.y-60,'#ffb6e1',39);
      } else bankWaiting(name,growth);
    }
    if (!state.pendingLikes) state.likeAt=now()+500;
    state.pendingLikes+=ev.count||1;
  });
  TikLive.on('gift', function (ev) {
    state.totalGifts++;
    rememberViewer(ev.viewer);
    if(ev.raid) {
      startRaid(ev);
      return;
    }
    // Unjoined gifters auto-claim a fish in applyGift; FIFO, no drops.
    state.giftQueue.push({ viewer: ev.viewer, coins: ev.coins, tier: ev.tier, receivedAt:now() });
    depthGift(ev); // depth: gifts raise tide, earn XP, drop golden shells
    render();
  });
  TikLive.on('follow', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalFollows++;
    var hadFish = !!state.byName[viewer.name];
    awardXP(viewer, 5); addCharge(5); // depth: follows raise tide charge
    var fish = ensureFish(viewer, 'follow');
    state.lastEvent = 'follow:' + viewer.name;
    if (fish) {
      fish.sparkleUntil = now() + 2400;
      if (hadFish) addCredit(fish, 2, 'follow');
      floatText('✨ ' + viewer.name, fish.x / 10.32, fish.y / 10.2 - 6);
    }
    setMoment('✨ ' + viewer.name + ' followed — sparkle spawn!');
    feed.push({ viewer: viewer, text: '➕ followed — ✨ sparkle fish' });
    TikLive.audio.chaChing();
    render();
  });
  TikLive.on('share', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalShares++;
    awardXP(viewer, 3); addCharge(5); // depth: shares raise tide charge
    ensureFish(viewer, 'share');
    state.lastEvent = 'share:' + viewer.name;
    dropFood(SETTINGS.pelletsPerShare, viewer.name + ' shared');
    setStatus('🔁 ' + viewer.name + ' shared — food burst for the whole tank!');
    feed.push({ viewer: viewer, text: '🔁 shared — 🍽️ food burst' });
    bubbleBurst(8);
    TikLive.audio.pop();
    render();
  });
  TikLive.on('join', function (ev) {
    var viewer = rememberViewer(ev.viewer);
    state.totalJoins++;
    var fish = ensureFish(viewer, 'join');
    state.lastEvent = 'join:' + viewer.name;
    if (fish) floatText('👋 ' + viewer.name, fish.x / 10.32, fish.y / 10.2 - 6);
    feed.push({ viewer: viewer, text: '👋 joined the tank' });
    render();
  });

  // ------------------------------------------------------------ streamer
  function streamerCrown() { if (state.phase === 'swim') startCrowning(true); }
  function streamerFrenzy() { if (!frenzyActive()) startFrenzy(true); }
  function toggleHunt() {
    SETTINGS.huntEnabled = !SETTINGS.huntEnabled;
    $('aq-btn-hunt').textContent = '🦈 Hunt: ' + (SETTINGS.huntEnabled ? 'ON' : 'OFF') + ' (H)';
    setMoment(SETTINGS.huntEnabled
      ? '🦈 Hunting is ON — big fish chase small ones'
      : '🕊️ Hunting is OFF — peaceful tank');
    render();
  }
  function startRaid(ev) {
    if(state.pendingLikes)flushLikes();
    state.phase='raid';
    state.raid={name:ev.viewer.name,coins:ev.coins,start:now(),eaten:0};
    state.raids++;
    state.lastEvent='raid:'+ev.viewer.name;
    state.gifters[ev.viewer.name]=(state.gifters[ev.viewer.name]||0)+ev.coins;
    state.noticeUntil=0;
    state.frenzyEndsAt=0;
    TikLive.audio.thud();
    TikLive.audio.beep(185,360);
    $('aq-fx').replaceChildren();
    render();
  }
  function finishRaid() {
    // The wipe ends this round. Preserve session counts and queued interactions.
    const old=state;
    state=freshState();
    for(const k of ['totalLikes','totalGifts','totalComments','totalShares','totalJoins','totalFollows',
      'gifters','raids','deferred','giftQueue','personal','topFeeder','likeProgress','likeDrops','pendingDrops','foodDrops','bites'])
      state[k]=old[k];
    state.cycle=old.cycle+1;
    state.waiting=old.waiting;
    const fans=D.fans;
    resetDepthAll(true);
    D.fans=fans;
    seedAmbient();
    for (const f of state.fish)f.arrived=now();
    hearts=[];fxParts=[];canvasFloats.forEach(tl9Release);canvasFloats=[];
    store.clear();save();
    TikLive.audio.fanfare();
    announceReef('Fresh reef! Type FISH',3000);
    render();
    publish();
  }
  function resetTank() {
    TikLive.restoreCommentWindow();
    state = freshState();
    hearts = [];
    canvasFloats = [];
    fxParts = [];
    if (typeof resetDepthAll === 'function') resetDepthAll(); // depth + crew XP
    store.clear();
    seedAmbient();
    $('aq-ceremony').classList.add('hidden');
    setBanner('🫧 THE TANK IS OPEN — comment “fish” to claim yours!');
    setStatus('🐠 Fresh tank. Your first comment, gift, like or join spawns your fish.');
    feed.push({ text: '↺ tank reset by streamer' });
    render();
  }
  $('aq-btn-crown').addEventListener('click', streamerCrown);
  $('aq-btn-frenzy').addEventListener('click', streamerFrenzy);
  $('aq-btn-hunt').addEventListener('click', toggleHunt);
  $('aq-btn-reset').addEventListener('click', resetTank);
  var muteBtn = $('aq-btn-mute');
  function syncMute() { muteBtn.textContent = TikLive.audio.isMuted() ? '🔇 Sound off' : '🔊 Sound on'; }
  muteBtn.addEventListener('click', function () {
    TikLive.audio.setMuted(!TikLive.audio.isMuted()); syncMute();
  });
  syncMute();
  window.addEventListener('keydown', function (e) {
    if (!owner) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    var k = (e.key || '').toLowerCase();
    if (k === 'c') streamerCrown();
    else if (k === 'f') streamerFrenzy();
    else if (k === 'h') toggleHunt();
  });

  // ------------------------------------------------------------ simulation
  function nearestPellet(fish) {
    var best = null, bd = 1e9;
    state.pellets.forEach(function (p) {
      var d = (p.x - fish.x) * (p.x - fish.x) + (p.y - fish.y) * (p.y - fish.y);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }
  function ediblePrey(predator) {
    var ps = stageOf(predator);
    var best = null, bd = 1e9;
    state.fish.forEach(function (f) {
      if (f === predator || held(f) || f.respawnAt > now()) return;
      if (f.shieldUntil > now()) return; // depth golden shell: hunters ignore
      if (ps - stageOf(f) < SETTINGS.huntStageGap) return;
      var d = (f.x - predator.x) * (f.x - predator.x) +
              (f.y - predator.y) * (f.y - predator.y);
      if (d < bd) { bd = d; best = f; }
    });
    return best;
  }
  function threatTo(fish) {
    if (held(fish) || fish.shieldUntil > now() || !SETTINGS.huntEnabled || state.phase !== 'swim') return null;
    var fs = stageOf(fish);
    var best = null, bd = 300 * 300;
    state.fish.forEach(function (f) {
      if (f === fish || held(f) || f.respawnAt > now()) return;
      if (stageOf(f) < SETTINGS.huntMinStage) return;
      if (stageOf(f) - fs < SETTINGS.huntStageGap) return;
      if (f.huntReadyAt > now()) return;
      var d = (f.x - fish.x) * (f.x - fish.x) + (f.y - fish.y) * (f.y - fish.y);
      if (d < bd) { bd = d; best = f; }
    });
    return best;
  }
  function stepFish(fish, dt) {
    var t = now();
    if (restrain(fish,t,D,art.netEdge))return;
    if (fish.respawnAt > t) return;
    if (fish.respawnAt && fish.respawnAt <= t) {
      fish.respawnAt = 0;
      fish.sparkleUntil = t + 1800;
      if (!fish.ambient) {
        setStatus('🐠 ' + fish.name + ' respawns as a goldfish — grow again!');
        feed.push({ text: '🐠 ' + fish.name + ' respawned' });
      }
    }
    applyCredit(fish, dt);
    if (fish.dash && moveDash(fish,t)) return;
    fish.target = null;
    var stage = stageOf(fish);
    fish.stage = stage;
    var baseSpeed = 95 - stage * 9;         // bigger = statelier
    var ax = Math.sin(t / 1400 + fish.seed) * 26;
    var ay = Math.cos(t / 1700 + fish.seed * 1.7) * 18;
    var hunting = false;
    // Flee first, then hunt, then food, then wander.
    var threat = threatTo(fish);
    if (threat) {
      var dx = fish.x - threat.x, dy = fish.y - threat.y;
      var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      ax += (dx / d) * 330; ay += (dy / d) * 330;
      baseSpeed = 215;
    } else if (SETTINGS.huntEnabled && state.phase === 'swim' &&
               stage >= SETTINGS.huntMinStage && fish.huntReadyAt <= t) {
      var prey = ediblePrey(fish);
      fish.target = prey ? prey.name : null;
      if (prey) {
        hunting = true;
        var hx = prey.x - fish.x, hy = prey.y - fish.y;
        var hd = Math.max(1, Math.sqrt(hx * hx + hy * hy));
        ax += (hx / hd) * 420; ay += (hy / hd) * 420;
        baseSpeed = 265;
        var bite = SETTINGS.stages[stage].size * 0.42;
        if (hd < bite) { eatFish(fish, prey); return; }
      }
    }
    if (!threat && !hunting && state.pellets.length && (!fish.ambient || state.fish.length===SETTINGS.ambientFish)) {
      var pellet = nearestPellet(fish);
      if (pellet) {
        var px = pellet.x - fish.x, py = pellet.y - fish.y;
        var pd = Math.max(1, Math.sqrt(px * px + py * py));
        ax += (px / pd) * 240; ay += (py / pd) * 240;
        baseSpeed = Math.max(baseSpeed, 165);
        if (pd < 46) {
          state.pellets.splice(state.pellets.indexOf(pellet), 1);
          addCredit(fish, SETTINGS.foodGrowth, 'food');
          if (!fish.ambient && rng() < 0.4) {
            floatText('💙 ' + fish.name + ' nibbled!',
              fish.x / 10.32, fish.y / 10.2 - 5);
          }
        }
      }
    }
    // Give passing swimmers room while allowing a pursuing predator to close in.
    if (!hunting && !threat) {
      for (const peer of state.fish) {
        if (fish===peer || held(peer) || peer.respawnAt>t) continue;
        const dx=fish.x-peer.x, dy=fish.y-peer.y;
        const distance=Math.hypot(dx,dy);
        const spacing=state.fish.length>18 ? 99 : 155;
        if (distance<spacing && distance>0) {
          const close=Math.max(0,spacing*.67-distance);
          const force=((spacing-distance)*(state.pellets.length ? .7 : 1.6)+close*5)/distance;
          ax+=dx*force;ay+=dy*force;
        }
      }
    }
    // Leave a pocket of water above the chest on the left coral shelf.
    if (!hunting && !threat && fish.x < 300 && fish.y > 565) {
      const near = Math.min(1, (300-fish.x)/100) * Math.min(1, (fish.y-565)/100);
      ax += 210 * near;
      ay -= 265 * near;
    }
    fish.vx += ax * dt;
    fish.vy += ay * dt;
    var sp = Math.sqrt(fish.vx * fish.vx + fish.vy * fish.vy);
    if (sp > baseSpeed) {
      fish.vx = fish.vx / sp * baseSpeed;
      fish.vy = fish.vy / sp * baseSpeed;
    }
    fish.x += fish.vx * dt;
    fish.y += fish.vy * dt;
    var padding = 82 + stage * 11;
    if (fish.x < padding) { fish.x = padding; fish.vx = Math.abs(fish.vx); }
    if (fish.x > 1032-padding) { fish.x = 1032-padding; fish.vx = -Math.abs(fish.vx); }
    if (fish.y < 168) { fish.y = 168; fish.vy = Math.abs(fish.vy); }
    if (fish.y > 812) { fish.y = 812; fish.vy = -Math.abs(fish.vy); }
    if (Math.abs(fish.vx) > 14) fish.dir = fish.vx > 0 ? 1 : -1;
    // Eyes track the interesting thing: prey, threat, food, else travel.
    var lookTarget = null;
    if (fish.target && state.byName[fish.target]) lookTarget = state.byName[fish.target];
    else if (threat) lookTarget = threat;
    else if (state.pellets.length) lookTarget = nearestPellet(fish);
    if (lookTarget) {
      var lx = (lookTarget.x - fish.x) * fish.dir, ly = lookTarget.y - fish.y;
      var ld = Math.max(1, Math.sqrt(lx * lx + ly * ly));
      fish.lookX = lx / ld; fish.lookY = ly / ld;
    } else { fish.lookX = 1; fish.lookY = Math.sin(t / 1100 + fish.seed) * 0.4; }
    // Idle variety: calm fish occasionally blow a bubble ring / mini-roll.
    if (!threat && !hunting && t > fish.nextIdleAt) {
      fish.nextIdleAt = t + 7000 + rng() * 9000;
      if (fish.idleAt < t - 1200 && rng() < 0.55) fish.idleAt = t;
    }
  }

  // ------------------------------------------------------------ drawing
  // Presentation only: detailed vector fish + layered tank. No state
  // is mutated here except the cosmetic particle list.
  var fxParts = [];
  var fxLastT = 0;
  var fxLastEvent = null;
  var FX_COLORS = ['#fde047', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fff'];
  function spawnFx(x, y, n, colors, power) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.3 + Math.random() * 0.7) * (power || 160);
      fxParts.push({ x: x, y: y, vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70, life: 0, max: 0.9 + Math.random() * 0.9,
        r: 3 + Math.random() * 6, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 9,
        c: colors[Math.floor(Math.random() * colors.length)],
        rect: Math.random() < 0.45 });
    }
    if (fxParts.length > 420) fxParts.splice(0, fxParts.length - 420);
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  function ell(x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  }
  function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }

  var fishArt = [
    { top: '#ffe9a8', body: '#ff9d2e', belly: '#fff3d6', shade: '#e2543e',
      fin: 'rgba(255,183,77,.75)', height: 25 },
    { top: '#a5f3fc', body: '#14b8c9', belly: '#ecfeff', shade: '#0369a1',
      fin: 'rgba(103,232,249,.7)', height: 20 },
    { top: '#fff7d6', body: '#f7d774', belly: '#fffbeb', shade: '#b45309',
      fin: 'rgba(253,224,71,.65)', height: 36 },
    { top: '#d9f99d', body: '#84cc16', belly: '#fef9c3', shade: '#3f6212',
      fin: '#65a30d', height: 26 },
    { top: '#cbd5e1', body: '#7d99b4', belly: '#f8fafc', shade: '#33506b',
      fin: '#5b7d99', height: 17 }
  ];

  function drawEye(x, y, r, mood, t, seed, lookX, lookY) {
    var blink = (Math.sin(t / 2600 + seed * 7) > 0.985) || mood === 'happy';
    if (blink && mood !== 'flee') {
      ctx.strokeStyle = '#12303f';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.25, r * 0.85, 0.25, Math.PI - 0.25);
      ctx.stroke();
      return;
    }
    var wr = mood === 'flee' ? r * 1.35 : r;
    ctx.fillStyle = '#fff';
    circ(x, y, wr); ctx.fill();
    ctx.strokeStyle = 'rgba(18,48,63,.55)';
    ctx.lineWidth = 1.6; ctx.stroke();
    var pr = mood === 'flee' ? r * 0.34 : r * 0.52;
    var lx2 = (lookX == null ? 0.5 : lookX) * r * 0.42;
    var ly2 = (lookY == null ? 0 : lookY) * r * 0.42 +
      (mood === 'flee' ? -r * 0.18 : 0);
    ctx.fillStyle = mood === 'hunt' ? '#7f1d1d' : '#12303f';
    circ(x + lx2, y + ly2, pr); ctx.fill();
    ctx.fillStyle = '#fff';
    circ(x + lx2 + pr * 0.35, y + ly2 - pr * 0.4, pr * 0.38); ctx.fill();
    if (mood === 'hunt') {
      ctx.strokeStyle = '#12303f';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - r * 1.15, y - r * 1.5);
      ctx.lineTo(x + r * 0.9, y - r * 0.72);
      ctx.stroke();
    }
  }
  function drawCheek(x, y, r) {
    ctx.fillStyle = 'rgba(244,114,182,.5)';
    ell(x, y, r, r * 0.62, -0.2); ctx.fill();
  }

  // One swimmer in unit space (nose +x), scaled by size/100.
  function drawSwimmer(stage, size, t, seed, mood, lookX, lookY) {
    var art = fishArt[stage];
    var h = art.height;
    var wag = Math.sin(t / (stage === 4 ? 150 : stage === 3 ? 260 : 95) + seed);
    var tail = wag * (stage === 3 ? 3 : 10);
    ctx.scale(size / 100, size / 100);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    var outline = 'rgba(10,42,64,.5)';

    if (stage === 3) {
      // Turtle: paddling flippers, patterned shell, smiling head.
      var paddle = Math.sin(t / 300 + seed) * 0.55;
      [[-24, -20, -0.7], [22, -22, 0.7], [-26, 20, -2.4], [24, 22, 2.4]]
        .forEach(function (f, i) {
          ctx.save();
          ctx.translate(f[0], f[1]);
          ctx.rotate(f[2] + paddle * (i % 2 ? 1 : -1) * (i < 2 ? 1 : 0.7));
          var fg = ctx.createLinearGradient(0, 0, 30, 0);
          fg.addColorStop(0, '#a3d65c'); fg.addColorStop(1, '#4d7c0f');
          ctx.fillStyle = fg;
          ell(15, 0, 19, 8.5, 0); ctx.fill();
          ctx.strokeStyle = outline; ctx.lineWidth = 2; ctx.stroke();
          ctx.fillStyle = 'rgba(63,98,18,.5)';
          circ(24, -2, 3); ctx.fill(); circ(15, 3, 2.4); ctx.fill();
          ctx.restore();
        });
      // tail nub
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.moveTo(-40, -4); ctx.lineTo(-54, 2 + tail); ctx.lineTo(-40, 8);
      ctx.closePath(); ctx.fill();
      // head
      var hg = ctx.createRadialGradient(46, -14, 4, 44, -6, 24);
      hg.addColorStop(0, '#d9f99d'); hg.addColorStop(1, '#84cc16');
      ctx.fillStyle = hg;
      ell(44, -6, 19, 15, -0.15); ctx.fill();
      ctx.strokeStyle = outline; ctx.lineWidth = 2.2; ctx.stroke();
      // shell
      var sg = ctx.createRadialGradient(-8, -18, 8, -4, 0, 52);
      sg.addColorStop(0, '#a3c14a'); sg.addColorStop(0.6, '#5d8a2a');
      sg.addColorStop(1, '#365314');
      ctx.fillStyle = sg;
      ell(-4, 0, 44, 31, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(30,58,10,.65)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.save();
      ell(-4, 0, 44, 31, 0); ctx.clip();
      ctx.strokeStyle = 'rgba(254,249,195,.55)';
      ctx.lineWidth = 2.4;
      [-30, -12, 6, 24].forEach(function (x) {
        ctx.beginPath();
        ctx.moveTo(x, -31);
        ctx.quadraticCurveTo(x + 7, 0, x, 31);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(-48, -13); ctx.quadraticCurveTo(-4, -4, 40, -13); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-48, 14); ctx.quadraticCurveTo(-4, 5, 40, 14); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.28)';
      ell(-18, -17, 20, 8, -0.35); ctx.fill();
      ctx.restore();
      // shell rim
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 40, 27.5, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      drawEye(50, -11, 4.6, mood, t, seed, lookX, lookY);
      drawCheek(54, -1, 5.5);
      ctx.strokeStyle = '#365314'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      if (mood === 'hunt') ctx.arc(58, 1, 5, -0.4, 1.7);
      else ctx.arc(55, -2, 6, 0.15, 1.55);
      ctx.stroke();
      return;
    }

    // Tail fin (flowing for goldfish/angel, forked tropical, crescent shark)
    ctx.fillStyle = art.fin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (stage === 4) {
      ctx.moveTo(-34, -2);
      ctx.quadraticCurveTo(-52, -8, -60 + tail, -34);
      ctx.quadraticCurveTo(-50 + tail * 0.6, -8, -52 + tail * 0.5, 4);
      ctx.quadraticCurveTo(-48 + tail * 0.4, 16, -42 + tail * 0.3, 24);
      ctx.quadraticCurveTo(-38, 10, -30, 6);
    } else if (stage === 2) {
      ctx.moveTo(-26, -6);
      ctx.quadraticCurveTo(-46, -26, -56 + tail, -40);
      ctx.quadraticCurveTo(-48 + tail, -6, -54 + tail * 0.8, 34);
      ctx.quadraticCurveTo(-40, 22, -26, 8);
    } else if (stage === 0) {
      ctx.moveTo(-28, -4);
      ctx.quadraticCurveTo(-52, -30, -62 + tail, -26);
      ctx.quadraticCurveTo(-50 + tail * 0.7, -4, -64 + tail * 0.9, 20);
      ctx.quadraticCurveTo(-48, 26, -28, 6);
    } else {
      ctx.moveTo(-30, 0);
      ctx.quadraticCurveTo(-48, -4, -58 + tail, -24);
      ctx.quadraticCurveTo(-50 + tail * 0.6, 0, -58 + tail * 0.7, 22);
      ctx.quadraticCurveTo(-44, 8, -30, 2);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // fin rays
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.lineWidth = 1.6;
    for (var ray = -1; ray <= 1; ray++) {
      ctx.beginPath();
      ctx.moveTo(-30, ray * 3);
      ctx.quadraticCurveTo(-44, ray * 9, -55 + tail * 0.8, ray * 17);
      ctx.stroke();
    }
    // Dorsal fin
    ctx.fillStyle = art.fin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (stage === 4) {
      ctx.moveTo(-16, -h * 0.72);
      ctx.quadraticCurveTo(-4, -h - 22, 4, -h - 24);
      ctx.quadraticCurveTo(8, -h - 6, 16, -h * 0.66);
    } else if (stage === 2) {
      ctx.moveTo(-22, -h * 0.6);
      ctx.quadraticCurveTo(-14, -h - 26, 2, -h - 20);
      ctx.quadraticCurveTo(16, -h - 8, 20, -h * 0.55);
    } else {
      ctx.moveTo(-20, -h * 0.62);
      ctx.quadraticCurveTo(-8, -h - 15, 8, -h - 10);
      ctx.quadraticCurveTo(18, -h * 0.7, 20, -h * 0.5);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Angel trailing ventral fins
    if (stage === 2) {
      ctx.strokeStyle = 'rgba(217,119,6,.8)';
      ctx.lineWidth = 3.4;
      [-2, 8].forEach(function (x, i) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.75);
        ctx.quadraticCurveTo(x - 8 + tail * 0.5, h + 26 + i * 8,
          x - 20 + tail, h + 52 + i * 10);
        ctx.stroke();
      });
    }

    // Body
    var noseX = stage === 4 ? 58 : stage === 2 ? 34 : 42;
    var tailX = stage === 2 ? -30 : -36;
    var coat = ctx.createLinearGradient(0, -h, 0, h);
    coat.addColorStop(0, art.top);
    coat.addColorStop(0.38, art.body);
    coat.addColorStop(0.78, art.belly);
    coat.addColorStop(1, art.shade);
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(tailX, 0);
    ctx.bezierCurveTo(tailX + 4, -h * 1.18, noseX - 26, -h * 1.22, noseX, -h * 0.12);
    ctx.bezierCurveTo(noseX - 4, h * 0.72, tailX + 16, h * 1.12, tailX, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tailX, 0);
    ctx.bezierCurveTo(tailX + 4, -h * 1.18, noseX - 26, -h * 1.22, noseX, -h * 0.12);
    ctx.bezierCurveTo(noseX - 4, h * 0.72, tailX + 16, h * 1.12, tailX, 0);
    ctx.closePath();
    ctx.clip();
    if (stage === 1 || stage === 2) {
      // Bold stripes
      ctx.fillStyle = stage === 1 ? 'rgba(3,105,161,.75)' : 'rgba(69,26,3,.72)';
      var stripes = stage === 1 ? [-22, -4, 14] : [-18, 0, 17];
      stripes.forEach(function (x, i) {
        ctx.beginPath();
        ctx.moveTo(x, -h * 1.3);
        ctx.quadraticCurveTo(x + 9, 0, x - 3, h * 1.3);
        ctx.lineTo(x + (i === 1 ? 11 : 8), h * 1.3);
        ctx.quadraticCurveTo(x + 17, 0, x + 9, -h * 1.3);
        ctx.closePath(); ctx.fill();
      });
      if (stage === 1) {
        ctx.fillStyle = 'rgba(253,224,71,.9)';
        ell(-30, 0, 7, h * 0.8, 0); ctx.fill();
      }
    } else if (stage === 0) {
      // Scale arcs + golden saddle
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 2;
      for (var row = -1; row <= 1; row++) {
        for (var col = 0; col < 4; col++) {
          ctx.beginPath();
          ctx.arc(-20 + col * 15 + (row % 2) * 7, row * 13, 8.5, 0.3, 2.5);
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(226,84,62,.55)';
      ell(-6, -h * 0.82, 26, 10, -0.1); ctx.fill();
    } else if (stage === 4) {
      // White belly + gill slits
      ctx.fillStyle = 'rgba(248,250,252,.95)';
      ctx.beginPath();
      ctx.moveTo(tailX, h * 0.25);
      ctx.bezierCurveTo(0, h * 1.05, noseX - 12, h * 0.55, noseX, -h * 0.05);
      ctx.bezierCurveTo(noseX - 16, h * 0.28, -6, h * 0.5, tailX, h * 0.25);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(51,80,107,.7)';
      ctx.lineWidth = 2.6;
      [16, 23, 30].forEach(function (x) {
        ctx.beginPath();
        ctx.moveTo(x, -h * 0.62);
        ctx.quadraticCurveTo(x - 5, 0, x, h * 0.55);
        ctx.stroke();
      });
    }
    // Glossy highlight
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ell(2, -h * 0.62, 24, 6.5, -0.12); ctx.fill();
    ctx.restore();

    // Pectoral fin, flapping
    ctx.save();
    ctx.translate(stage === 4 ? 8 : 4, h * 0.34);
    ctx.rotate(-0.5 + Math.sin(t / 170 + seed) * 0.42);
    ctx.fillStyle = art.fin;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-16, 4, -24, 18);
    ctx.quadraticCurveTo(-8, 18, 4, 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Face
    var eyeX = stage === 4 ? 40 : stage === 2 ? 20 : 27;
    var eyeY = stage === 2 ? -h * 0.42 : -h * 0.34;
    drawEye(eyeX, eyeY, stage === 4 ? 4.4 : 5.6, mood, t, seed, lookX, lookY);
    if (stage !== 4) drawCheek(eyeX - 3, eyeY + 11, 6);
    ctx.strokeStyle = stage === 4 ? '#33506b' : 'rgba(124,45,18,.85)';
    ctx.lineWidth = 2.8;
    if (stage === 4) {
      // Toothy grin; jaw drops open when hunting
      var open = mood === 'hunt' ? 11 : mood === 'happy' ? 5 : 2.5;
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(30, h * 0.34);
      ctx.quadraticCurveTo(46, h * 0.34 + open, 57, -h * 0.08);
      ctx.quadraticCurveTo(44, h * 0.12, 30, h * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff';
      for (var tooth = 0; tooth < 5; tooth++) {
        var tx = 36 + tooth * 4.6;
        var ty = h * 0.3 - tooth * 1.7 + open * 0.32;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + 2.2, ty + 5.2);
        ctx.lineTo(tx + 4.4, ty - 0.6);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(30, h * 0.34);
      ctx.quadraticCurveTo(46, h * 0.34 + open, 57, -h * 0.08);
      ctx.stroke();
    } else if (stage === 0) {
      // Puckered goldfish mouth, pulsing
      var pucker = 3.6 + Math.sin(t / 240 + seed) * 1.3 +
        (mood === 'flee' ? 2.4 : 0);
      ctx.fillStyle = '#c2410c';
      ell(noseX - 2, h * 0.12, pucker * 0.8, pucker, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(124,45,18,.7)';
      ctx.lineWidth = 1.8; ctx.stroke();
    } else {
      ctx.beginPath();
      if (mood === 'flee') ctx.arc(noseX - 5, h * 0.22, 4.6, 0, Math.PI * 2);
      else ctx.arc(noseX - 9, h * 0.02, 7, 0.25, 1.7);
      ctx.stroke();
    }
    // Nostril dot
    ctx.fillStyle = 'rgba(10,42,64,.5)';
    circ(noseX - 7, -h * 0.3, 1.7); ctx.fill();
  }

  function drawCrown(x, y, s, t) {
    if (art.crown(x, y, 78*s, t)) return;
    ctx.save();
    ctx.translate(x, y + Math.sin(t / 420) * 4);
    ctx.rotate(Math.sin(t / 700) * 0.07);
    ctx.scale(s, s);
    var g = ctx.createLinearGradient(0, -26, 0, 14);
    g.addColorStop(0, '#fef08a'); g.addColorStop(0.55, '#facc15');
    g.addColorStop(1, '#d97706');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(120,53,15,.65)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-26, 12);
    ctx.lineTo(-30, -16); ctx.lineTo(-14, -2);
    ctx.lineTo(0, -26); ctx.lineTo(14, -2);
    ctx.lineTo(30, -16); ctx.lineTo(26, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    rr(-27, 10, 54, 10, 4); ctx.fill(); ctx.stroke();
    [['#ef4444', -15], ['#22c55e', 0], ['#3b82f6', 15]].forEach(function (j) {
      ctx.fillStyle = j[0];
      circ(j[1], 15, 4.4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      circ(j[1] - 1.4, 13.6, 1.5); ctx.fill();
    });
    ctx.fillStyle = '#fef9c3';
    circ(-30, -18, 4); ctx.fill();
    circ(0, -28, 4.6); ctx.fill();
    circ(30, -18, 4); ctx.fill();
    ctx.restore();
  }

  function drawFish(fish, t) {
    var stage = stageOf(fish);
    if(fish.tow && t-fish.tow.at>=towMs)return;
    if(fish.chompAt && state.patrol){
      const at=jawAt(state.patrol,fish.chompAt);
      const u=clamp(1-(fish.chompAt-t)/550);
      const pull=u*u*(3-2*u);
      ctx.save();
      ctx.translate(fish.x+(at.x-fish.x)*pull,fish.y+(at.y-fish.y)*pull-38*Math.sin(u*Math.PI));
      ctx.rotate(.19*Math.sin(t/68+fish.seed)+Math.PI*pull);
      ctx.scale(fish.dir,1);
      drawSprite(stage,(112+stage*27)*(1-pull*.94),t,fish.seed,true);
      ctx.restore();return;
    }
    var st = SETTINGS.stages[stage];
    drawTrail(ctx,fish,t,state.fish.length>18);
    drawAura(fish,t,st.size);
    var respawning = fish.respawnAt > t;
    var bob = Math.sin(t / 480 + fish.seed) * 6;
    var mood = fish.target ? 'hunt'
      : threatTo(fish) ? 'flee'
      : fish.sparkleUntil > t ? 'happy' : 'calm';
    // soft shadow on the sand
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#0c4a6e';
    ell(fish.x, 918, st.size * 0.52, 13, 0); ctx.fill();
    ctx.restore();
    ctx.save();
    const lunge=t-fish.biteAt<600 ? Math.sin((t-fish.biteAt)*Math.PI/600) : 0;
    ctx.translate(fish.x+fish.dir*lunge*46, fish.y+bob-lunge*41);
    if(fish.net)ctx.rotate(.25*Math.sin(t/87+fish.seed));
    if(state.chat.partyEnd>t && !fish.dash && !respawning && !held(fish)) {
      const beat=(t-state.chat.partyEnd)*Math.PI/480;
      ctx.translate(0,-21*Math.abs(Math.sin(beat)));
      ctx.rotate(.22*Math.cos(beat)*fish.dir);
    }
    if(lunge)ctx.scale(1+lunge*.32,1+lunge*.22);
    if (fish.trickUntil > t) {
      var p = 1 - (fish.trickUntil - t) / 1400;
      ctx.rotate(p * Math.PI * 2 * fish.dir);
      // bubble ring around the flip
      ctx.strokeStyle = 'rgba(186,230,253,.9)';
      ctx.lineWidth = 4;
      circ(0, 0, st.size * 0.72); ctx.stroke();
      for (var bb = 0; bb < 8; bb++) {
        var ba = bb / 8 * Math.PI * 2 + t / 300;
        ctx.fillStyle = 'rgba(224,242,254,.85)';
        circ(Math.cos(ba) * st.size * 0.72,
          Math.sin(ba) * st.size * 0.72, 6); ctx.fill();
      }
    } else {
      var tilt = Math.max(-0.32, Math.min(0.32, fish.vy / 420)) * fish.dir;
      ctx.rotate(tilt + (fish.sparkleUntil > t ? Math.sin(t / 90) * 0.1 : 0));
    }
    if (fish.idleAt && t - fish.idleAt < 1100 && fish.trickUntil <= t) {
      var ip = (t - fish.idleAt) / 1100;
      ctx.rotate(Math.sin(ip * Math.PI) * 0.9 * fish.dir);
      ctx.translate(0, -Math.sin(ip * Math.PI) * 26);
    }
    ctx.globalAlpha = respawning ? 0.35 : (fish.ambient ?
      Math.max(.26,1-(state.fish.length-SETTINGS.ambientFish)*.105) : 1);
    if (t-fish.arrived<600) {
      const u = Math.min(1,(t-fish.arrived)/600);
      const entrance = 1-Math.pow(1-u,3)*Math.cos(u*6);
      ctx.scale(entrance,entrance);
    }
    ctx.scale(fish.dir, 1);
    // Squash & stretch: pop on gift/stage/eat, stretch on hunt lunge.
    var sq = 0;
    if (fish.squashAt && t - fish.squashAt < 520) {
      var sp2 = (t - fish.squashAt) / 520;
      sq = Math.sin(sp2 * Math.PI * 2.2) * (1 - sp2) * 0.22;
    }
    if (mood === 'hunt') sq += 0.10 + Math.sin(t / 130) * 0.03;
    if (mood === 'flee') sq += 0.14;
    ctx.scale(1 + sq, 1 - sq * 0.8);
    if (sprites.naturalWidth) {
      var scale = Math.max(0.66, 1 - Math.max(0,state.fish.length - 11) * 0.016);
      var size = (fish.ambient ? 156 + stage * 21 : 124 + stage * 36) * scale;
      drawSprite(stage, size, t, fish.seed, !!fish.dash);
    } else drawSwimmer(stage, st.size * 1.42, t, fish.seed, mood, fish.lookX, fish.lookY);
    ctx.restore();
    if (fish.sparkleUntil > t && !respawning) {
      for (var sp = 0; sp < 5; sp++) {
        var sa = t / 320 + sp * 1.256 + fish.seed;
        var sx = fish.x + Math.cos(sa) * st.size * 0.62;
        var sy = fish.y + bob + Math.sin(sa) * st.size * 0.42;
        ctx.fillStyle = 'rgba(254,240,138,.95)';
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sa);
        ctx.beginPath();
        ctx.moveTo(0, -9); ctx.lineTo(2.6, -2.6); ctx.lineTo(9, 0);
        ctx.lineTo(2.6, 2.6); ctx.lineTo(0, 9); ctx.lineTo(-2.6, 2.6);
        ctx.lineTo(-9, 0); ctx.lineTo(-2.6, -2.6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  function drawLabel(fish,t,occupied) {
    if(fish.tow || (fish.chompAt && fish.chompAt-t<535))return;
    var stage = stageOf(fish);
    var respawning = fish.respawnAt > t;
    var bob = Math.sin(t / 480 + fish.seed) * 6;
    ctx.save();
    ctx.globalAlpha = respawning ? 0.65 : 1;
    var labelY = Math.max(112,fish.y + bob - 78 - stage * 14);
    if (!fish.ambient && !fish.net && state.fish.length>18 && !fish.dash && !(fish.auraUntil > t) &&
        !(fish.rankUntil>t || fish.cheeredUntil>t) && state.crownHolder!==fish.name && !activeLabels.has(fish.name)) {
      ctx.restore();
      return;
    }
    if (!fish.ambient) {
      ctx.font = '900 25px system-ui';
      var label = (fish.name.length > 14 ? fish.name.slice(0,13)+'…' : fish.name) + (fish.credit > 1
        ? ' +' + Math.round(fish.credit) : '');
      if(fish.rankUntil>t)label='#'+(biggestFish().indexOf(fish)+1)+'  '+fish.name.slice(0,11)+' · '+Math.round(fish.growth);
      const warning=t-fish.lastActive>=idleMs-warnMs;
      if(fish.net)label='NET • '+fish.name.slice(0,12);
      else if(warning)label=fish.name.slice(0,11)+' · '+(fish.chompAt?'!':Math.max(0,Math.ceil((fish.lastActive+idleMs-t)/1000))+'s');
      var w = ctx.measureText(label).width + 62;
      var labelX=Math.max(w/2 + 8,Math.min(1024-w/2,fish.x));
      var crown=state.crownHolder===fish.name;
      labelY=Math.max(crown?164:112,labelY);
      for (const candidate of [labelY,labelY-55,fish.y+85+stage*10,labelY+55,labelY-110,fish.y+140+stage*10]){
        if(candidate<110 || candidate>877)continue;
        if(!occupied.some(box=>Math.abs(box.y-candidate)<52 && Math.abs(box.x-labelX)<(box.w+w)/2+4)){
          labelY=candidate;
          break;
        }
      }
      occupied.push({x:labelX,y:labelY,w});
      ctx.translate(labelX-fish.x,0);
      if(crown) drawCrown(fish.x,labelY-52,1.05,t);
      ctx.shadowColor = 'rgba(8,47,73,.5)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = fish.net?'#8f2144':warning?'#833243':'rgba(8,47,73,.84)';
      rr(fish.x - w / 2, labelY - 21, w, 42, 21); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      const feeder=state.topFeeder?.name===fish.name;
      ctx.strokeStyle = fish.net || warning?'#ffda83':fish.rankUntil>t?'#ffe87b':feeder || fish.cheeredUntil>t?'#ff83af':fishColor(fish,t)||'rgba(186,230,253,.75)';
      ctx.lineWidth = 2.4;
      rr(fish.x - w / 2, labelY - 21, w, 42, 21); ctx.stroke();
      var ax = fish.x - w / 2 + 23;
      var crown14 = state.crownHolder === fish.name; ctx.globalAlpha = (respawning ? 0.65 : 1) * (crown14 ? 1 : 0.8);
      TikLive.drawAvatar(ctx, fish, ax, labelY, crown14 ? 20 : 16); ctx.globalAlpha = respawning ? 0.65 : 1;
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2.2;
      circ(ax, labelY, crown14 ? 20 : 16); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 25px system-ui';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, ax + 23, labelY + 1);
      var goals=stageThresholds();
      var pct=stage===4 ? 1 : (fish.growth-goals[stage])/(goals[stage+1]-goals[stage]);
      ctx.fillStyle='#082c54';
      rr(fish.x-w/2+12,labelY+18,w-24,8,4);ctx.fill();
      ctx.fillStyle=feeder?'#ff79ad':fishColor(fish,t)||(stage===4?'#ffe86c':'#4ef6be');
      rr(fish.x-w/2+12,labelY+18,Math.max(6,(w-24)*pct),8,4);ctx.fill();
      if (respawning) {
        ctx.textAlign = 'center';
        ctx.font = '900 27px system-ui';
        ctx.fillStyle = '#fef9c3';
        ctx.shadowColor = 'rgba(8,47,73,.8)';
        ctx.shadowBlur = 6;
        ctx.fillText('respawning ' +
          Math.ceil((fish.respawnAt - t) / 1000) + '…', fish.x, fish.y + 58);
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Pearl race. Multiple fish may chase one pearl. The first arrival wins it.
  var hearts = [], activeLabels = new Set();
  function announceReef(text,ms) {
    state.notice = text;
    state.noticeUntil = now()+ms;
  }
  // Only a viewer's OPEN can start a chest. Likes and gifts help once it is active.
  function advanceTreasure(keys, fish) {
    const c=state.treasure, t=now();
    if (c.readyAt>t || (!fish && !c.keys)) return;
    if (fish) {
      if (fish.nextOpen>t) return;
      fish.nextOpen=t+3000;
      fish.sparkleUntil=t+900;
      fish.squashAt=t;
    }
    c.hitAt=t;
    c.keys=Math.min(3,c.keys+keys);
    spawnFx(122,745,16,['#fff1ad','#ffb631','#74fff0'],190);
    if (c.keys<3) {
      TikLive.audio.beep(540+c.keys*145,140);
      return;
    }
    c.keys=0;
    c.opened++;
    c.openedAt=t;
    c.readyAt=t+30000;
    for (const swimmer of viewerFish()) {
      c.bonus=addCredit(swimmer,4,'treasure');
      swimmer.shieldUntil=Math.max(swimmer.shieldUntil,t+8000);
      swimmer.sparkleUntil=t+2400;
      swimmer.treasureAt=t;
    }
    state.lastEvent='treasure:'+c.opened;
    feed.push({text:'Treasure! +'+c.bonus+' growth and an 8s shield for every fish'});
    TikLive.audio.chaChing();
    addShake(5,240);
    save();
  }
  function startDash(fish) {
    var t = now();
    if(held(fish))return;
    if (fish.respawnAt > t || fish.dash || t < fish.nextDash) return;
    var best = state.pearls.filter(p => !(p.ready > t)).sort((a,b) =>
      Math.hypot(a.x-fish.x,a.y-fish.y) - Math.hypot(b.x-fish.x,b.y-fish.y))[0];
    if (!best) {
      fish.trickUntil = t+1400;
      return;
    }
    state.dashes++;
    fish.nextDash = t+5000;
    fish.shieldUntil = Math.max(fish.shieldUntil,t+2200);
    fish.dash = {fromX:fish.x,fromY:fish.y,index:state.pearls.indexOf(best),
      x:best.x,y:best.y,start:t,duration:420+Math.hypot(best.x-fish.x,best.y-fish.y)*0.95};
    fish.target = null;
    fish.trickUntil = 0;
    fish.idleAt = 0;
    fish.dir = best.x > fish.x ? 1 : -1;
    TikLive.audio.beep(530,110);
  }
  function moveDash(fish,t) {
    var dash=fish.dash;
    var p=Math.min(1,(t-dash.start)/dash.duration);
    var fraction = p*p*(3-2*p);
    fish.x=dash.fromX+(dash.x-dash.fromX)*fraction;
    fish.y=dash.fromY+(dash.y-dash.fromY)*fraction-75*Math.sin(p*Math.PI);
    if (p < 1) return true;
    fish.dash=null;
    var pearl=state.pearls[dash.index];
    if (pearl.ready>t || pearl.x!==dash.x) {
      addCredit(fish,1,'race');
      canvasFloat('+1',fish.x,fish.y-55,'#abfffa',35);
      return true;
    }
    pearl.ready=t+5500;
    pearl.x=140+rng()*735;
    pearl.y=200+rng()*565;
    if (pearl.x<260) pearl.y=Math.min(pearl.y,585);
    state.catches++;
    var bonus=addCredit(fish,5,'pearl');
    fish.sparkleUntil=t+1600;
    fish.squashAt=t;
    awardXP(fish,2);
    announceReef(fish.name+' caught a pearl!  +'+bonus,2200);
    spawnFx(fish.x,fish.y,24,['#fff','#ffdc88','#faaefa','#70fffe'],270);
    canvasFloat('+'+bonus,fish.x,fish.y-82,'#fff196',50);
    TikLive.audio.beep(920,180);
    if (state.catches%3===0) startFrenzy(false);
    return true;
  }

  function drawSprite(stage,width,t,seed,fast) {
    if(!sprites.naturalWidth)return;
    var cellW=sprites.naturalWidth/3, cellH=sprites.naturalHeight/2;
    var sx=(stage%3)*cellW, sy=Math.floor(stage/3)*cellH;
    var beat=t/(fast?62:170)+seed;
    var height=width*(1+0.022*Math.cos(beat));
    var strips=stage===5 ? 1 : (state.fish.length>18?7:12);
    var segment=width/strips;
    for (var n=0;n<strips;n++) {
      var tail=1-n/strips;
      var sway=Math.sin(beat+tail*3)*tail*tail*width*0.055;
      ctx.drawImage(sprites,sx+n*cellW/strips,sy,cellW/strips,cellH,
        -width/2+n*segment,-height/2+sway,segment+0.5,height);
    }
  }
  function bubble(x,y,r,alpha) {
    ctx.globalAlpha=alpha;
    ctx.strokeStyle='#b4faff';
    ctx.lineWidth=1.7;
    circ(x,y,r);ctx.stroke();
    ctx.fillStyle='#fff';
    circ(x-r*.34,y-r*.45,r*.21);ctx.fill();
    ctx.globalAlpha=1;
  }
  function drawAura(fish,t,size) {
    art.power(fish,t,size,state.fish.length>18);
    if (fish.dash) {
      var d=fish.dash;
      for(var n=1;n<14;n++) {
        var p=Math.max(0,Math.min(1,(t-d.start)/d.duration)-n*.025);
        var k=p*p*(3-2*p);
        bubble(d.fromX+(d.x-d.fromX)*k,d.fromY+(d.y-d.fromY)*k-75*Math.sin(p*Math.PI),16-n,.9-n*.06);
      }
    }
    if (fish.shieldUntil>t) {
      ctx.save();
      ctx.translate(fish.x,fish.y);
      var r=size*.69+37+Math.sin(t/190)*4;
      bubble(0,0,r,.6);
      var colours={small:'#7cfad7',medium:'#ff9bff',large:'#ffe56a'};
      if (fish.auraUntil>t) {
        ctx.strokeStyle=colours[fish.aura];
        ctx.shadowBlur=18;ctx.shadowColor=ctx.strokeStyle;
        ctx.lineWidth=6;
        for (var i=0;i<3;i++) {
          var a=t*.005+i*Math.PI*2/3;
          ctx.beginPath();ctx.arc(0,0,r+6,a,a+1.25);ctx.stroke();
        }
      }
      ctx.restore();
    }
  }
  function drawReef(t) {
    ctx.save();
    art.water(t, frenzyActive(), state.fish.length>18);
    art.weather(t,D);
    drawParty(ctx,state.chat.partyEnd,t,state.fish.length>18);
    for (var i=0;i<42;i++) {
      var x=35+(i*233%960)+25*Math.sin(i+t/2100);
      var y=1060-((t*(.024+.005*(i%7))+i*83)%1120);
      bubble(x,y,3+i%11,.15+.08*(i%5));
    }
    if (sprites.naturalWidth) {
      ctx.save();
      ctx.translate(827+73*Math.sin(t/5200),704+79*Math.cos(t/2100));
      ctx.globalAlpha=.78;ctx.scale(1+.05*Math.sin(t/450),1-.065*Math.sin(t/450));
      drawSprite(5,185,t,1,false);
      ctx.restore();
    }
    state.pearls.forEach(function(pearl,i){
      if (pearl.ready>t) return;
      ctx.save();
      ctx.translate(pearl.x,pearl.y+Math.sin(t/450+i*3)*8);
      var halo=ctx.createRadialGradient(0,0,10,0,0,71);
      halo.addColorStop(0,'#fc9ffc');halo.addColorStop(1,'#b384ff00');
      ctx.fillStyle=halo;circ(0,0,71);ctx.fill();
      var sheen=ctx.createRadialGradient(-10,-12,1,0,0,27);
      ['#fff','#ffedfd','#ffa6ec','#ac7aff','#d2ffff'].forEach((c,j)=>sheen.addColorStop(j/4,c));
      ctx.fillStyle=sheen;circ(0,0,26);ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();
      ctx.rotate(t/1160+i);
      for (var s=0;s<3;s++) {
        ctx.rotate(2.094);
        ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(32,0);ctx.lineTo(41,-3);
        ctx.lineTo(44,-13);ctx.lineTo(47,-3);ctx.lineTo(55,0);ctx.lineTo(47,3);
        ctx.lineTo(44,13);ctx.lineTo(41,3);ctx.closePath();ctx.fill();
      }
      ctx.restore();
    });
    hearts=hearts.filter(h=>t-h.born<1850);
    hearts.forEach(function(h){
      var k=(t-h.born)/1850;
      if(k<0)return;
      ctx.globalAlpha=(1-k*k)*.88;
      art.heart(h.x+Math.sin(k*6)*36,953-k*800,42+12*Math.cos(k*9));
    });
    ctx.restore();
  }
  function renderReef(rows) {
    var t=now();
    var sec=Math.max(0,Math.ceil((state.nextCrownAt-t)/1000));
    $('clock').textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
    $('likes').textContent=state.likeProgress+' / '+SETTINGS.likesPerFoodDrop;
    $('likeFill').style.width=(state.likeProgress/SETTINGS.likesPerFoodDrop*100)+'%';
    $('leader').textContent=rows.length ? rows[0].name+' · '+rows[0].value : 'Take the lead!';
    let icon='pearl', counter=state.catches%3+' / 3';
    var title='Type DASH to grab a pearl';
    var detail='3 pearls unlock double growth';
    const chest=state.treasure, celebrating=t-chest.openedAt<6000;
    const showChest=celebrating || (chest.readyAt<=t &&
      (t-chest.hitAt<5800 || (chest.keys ? t%12000<6000 : t%20000>14500)));
    const buffet=t<state.buffetUntil && !state.raid;
    const seconds=Math.ceil((state.buffetUntil-t)/1000);
    $('stage').classList.toggle('buffet',buffet);
    $('stage').classList.toggle('raiding',!!state.raid);
    $('invite').hidden=!!state.raid;
    $('raidTitle').hidden=!state.raid;
    const netActive=!!D.snip && t<D.hazardUntil;
    const atRisk=state.fish.filter(f=>!f.ambient && t-f.lastActive>=idleMs-warnMs);
    const inviteMode=netActive?'snip':buffet?(frenzyActive()?'double':'bite'):atRisk.length?'stay':'join';
    if ($('invite').dataset.mode!==inviteMode) {
      $('invite').dataset.mode=inviteMode;
      $('invite').innerHTML=netActive?'Type <b>SNIP</b> to save!':buffet?'Type <b>BITE</b> for +'+(frenzyActive()?12:6)+'!':
        atRisk.length?'Type <b>FISH</b> to stay!':'Type <b>FISH</b> to join!';
    }
    const goal='Gold buffet  '+(state.likeDrops%5)+' / 5 drops';
    const chat=state.chat;
    const party=chat.partyEnd>t, voting=chat.voteEnd>t;
    const hints=['100 likes drop food',goal,'Gifts grow your fish','100 of your likes = +5','Type HELP for commands','Try COLOR rainbow','Type RANK for your score','Stay active every 60s','3 NET votes cast a net'];
    if(chat.nextParty<=t) hints.push('3 DANCE votes = disco');
    const instructions=['FISH to join · DASH to race','COLOR pink · COLOR gold','CHEER @name to help','RANK to see your score','DANCE to start a disco'];
    const help=instructions[Math.floor((t-chat.helpAt)/2950)];
    if(state.topFeeder) hints.splice(1,0,'Top feeder · '+state.topFeeder.name.slice(0,14));
    if(sharkRules.shark)hints.push(sharkRules.threshold.toLocaleString('en-US')+' coins = Shark King');
    $('tip').textContent=state.raid?'A fresh reef in '+Math.max(1,Math.ceil((sharkKing.duration-t+state.raid.start)/1000))+'s':
      help || (party?'Reef disco · '+Math.ceil((chat.partyEnd-t)/1000)+'s':
      voting?'DANCE · '+chat.votes.length+' / 3 votes':buffet?'Gold buffet  •  '+seconds+'s':
      t-state.fedAt<3900?goal:hints[Math.floor(t/4800)%hints.length]);
    if (state.raid) {
      title=state.raid.name.slice(0,20)+' called the king!';
      detail='Every fish is on the menu';
      icon='shark';counter=state.raid.eaten+' / '+state.fish.length;
    } else if (netActive) {
      const caught=D.snip.caught||0;
      title=caught?caught+' caught! Cut the net!':'Net incoming! Type SNIP';
      detail='3 different players • '+Math.ceil((D.hazardUntil-t)/1000)+'s left';
      icon='lifering';counter=D.snip.count+' / 3';
    } else if(t-D.netCutAt<2300){
      title=D.lastCatch?'Net cut! '+D.lastCatch+' saved!':'Net cut! The reef is safe';
      detail='Chat earned 10 tide charge';
      icon='lifering';counter='3 / 3';
    } else if(t-D.hauledAt<releaseMs && D.lastCatch){
      title='Net hauled up '+D.lastCatch+' fish!';
      detail='Back in '+Math.ceil((releaseMs-t+D.hauledAt)/1000)+'s • Growth is safe';
      icon='lifering';counter='NET';
    } else if(state.patrol){
      title='Shark patrol!';
      detail='Only idle fish • Chat or like to stay';
      icon='shark';counter=state.patrol.eaten+' eaten';
    } else if(atRisk.length && !buffet && !celebrating){
      const left=Math.max(0,Math.ceil((Math.min(...atRisk.map(f=>f.lastActive))+idleMs-t)/1000));
      title=atRisk.length+' idle • Shark patrol';
      detail='Chat or like to save your fish';
      icon='shark';counter=left?left+'s':'Soon';
    } else if (celebrating) {
      title='Treasure for everyone!';
      detail='+'+chest.bonus+' growth and an 8s shield';
      icon='key';counter='3 / 3';
    } else if (buffet) {
      title='Gold buffet!  '+seconds+'s';detail='Type BITE every 3s for bonus growth';
      icon='bolt';counter='+'+(frenzyActive()?12:6);
    } else if (party) {
      title='Reef disco! Type DANCE';
      detail='Dance together and show off a flip';
      icon='bolt';counter=Math.ceil((chat.partyEnd-t)/1000)+'s';
    } else if (voting) {
      title='Type DANCE for a disco';
      detail='3 players unlock growth for all • '+Math.ceil((chat.voteEnd-t)/1000)+'s';
      icon='bolt';counter=chat.votes.length+' / 3';
    } else if (t-state.fedAt<2600) {
      title='100 likes! Food drop!';
      detail='5 food drops unlock the gold buffet';
      icon='feed';counter=(state.likeDrops%5)+' / 5';
    } else if (D.overflowUntil-t>4100) {
      title='Whirlpool! Tide reset';detail='Type SURGE at 60% to avoid it';
      icon='vortex';counter='TIDE';
    } else if (D.chantVotes && t%10000<5200) {
      title='Type NET to cast a net';
      detail='3 different players • SNIP to rescue';
      icon='lifering';counter=D.chantVotes+' / 3';
    } else if (D.goldenPending) {
      title='Type SHELL for a shield';detail='Stay safe from hunters for 60s';
      icon='shell';counter='×'+D.goldenPending;
    } else if ((D.growVotes || D.feastVotes) && t%10000<5700) {
      title='Vote GROW or FEAST';
      detail='Gift boost '+D.growVotes+'/3   •   Extra food '+D.feastVotes+'/3';
      icon='bolt';counter='VOTE';
    } else if (showChest && (!frenzyActive() || chest.keys)) {
      title=chest.keys?'Type OPEN for the next key':'Type OPEN to find treasure';
      detail=chest.keys?'100 likes or a gift adds a key':'3 keys give everyone growth + a shield';
      icon='key';counter=chest.keys+' / 3';
    } else if (frenzyActive()) {
      title='Double growth!  '+Math.ceil((state.frenzyEndsAt-t)/1000)+'s';detail='Catch food or gift to grow twice as fast';
      icon='bolt';counter='×2';
    } else if (D.charge>=60) {
      title='Type SURGE for +12 growth';detail='Claim the tide before it hits 100';
      icon='vortex';counter=D.charge+'%';
    } else if (D.comeback && t%16000<4500) {
      title='Type RESCUE to help out';detail='3 players give the smallest fish +15';
      icon='lifering';counter=D.comeback.count+' / 3';
    } else if (D.mode && t<D.modeUntil && t%15000<4500) {
      title=D.mode==='grow'?'GROW won! +4 per gift':'FEAST won! Extra food';
      detail=Math.ceil((D.modeUntil-t)/1000)+'s remaining';
    } else if (rows.length && t%20000<5000) {
      title='Vote GROW or FEAST';detail='Bigger gifts '+D.growVotes+'/3   •   More food '+D.feastVotes+'/3';
    }
    $('rush').classList.toggle('treasure',icon==='key');
    $('rush').classList.toggle('danger',!!state.raid || netActive || icon==='shark');
    $('pearlIcon').dataset.icon=icon;
    $('shells').textContent=counter;
    if (state.noticeUntil>t && !buffet && (icon==='pearl' || icon==='bolt' || (icon==='key' && !celebrating))) {
      detail=title;
      title=state.notice;
    }
    $('mission').textContent=title;
    $('mission').style.fontSize=$('mission').textContent.length>26?'36px':'45px';
    $('detail').textContent=detail;
    $('rush').classList.toggle('frenzy',frenzyActive());
    const comboActive=state.combo>=3 && t<state.comboUntil;
    $('foodLabel').textContent=buffet?'Gold buffet!':comboActive ? 'Gift combo ×'+state.combo : state.foodUntil>t ? 'Food drop!' : 'Likes to feed';
    $('foodLabel').classList.toggle('combo',comboActive);
    $('aq-ceremony').classList.toggle('hidden',state.phase!=='crowning');
    $('aq-scene').classList.toggle('ceremony',state.phase==='crowning');
    if(state.phase==='crowning') {
      $('aq-ceremony-sub').textContent=state.crownHolder;
      $('podium').textContent='Reef champion • Round '+state.cycle;
      const champion=state.champion || {stage:0,growth:0};
      $('winning-fish').style.backgroundPosition=(champion.stage%3*50)+'% '+(champion.stage>=3?100:0)+'%';
      $('winning-score').textContent=SETTINGS.stages[champion.stage].name+'  •  '+champion.growth+' growth';
      $('aq-ceremony-sub').style.fontSize=Math.min(85,1280/Math.max(1,state.crownHolder.length))+'px';
    }
  }

  // The overlay owns the simulation when open. A preview follows its snapshots.
  function publish() {
    if (!link || link.readyState!==1 || link.bufferedAmount>128000) return;
    var {byName,viewers,...tank}=state;
    var data={room,lastSequence,tank,comments:TikLive.commentWindow(),depth:D,hunt:SETTINGS.huntEnabled,muted:TikLive.audio.isMuted(),
      floats:canvasFloats.map(f=>({x:f.x,y:f.y,vy:f.vy,color:f.color,size:f.size,text:f.text,born:f.born,life:f.life})),hearts};
    link.send(JSON.stringify({type:'snapshot',data}));
  }
  let blendAt=0;
  const origins=new WeakMap();
  function interpolate(t) {
    const k=Math.max(0,Math.min(1,(t-blendAt)/132));
    for (const item of [...state.fish,...state.pellets]) {
      const frame=origins.get(item);
      if(!frame)continue;
      item.x=frame.x+(frame.tx-frame.x)*k;
      item.y=frame.y+(frame.ty-frame.y)*k;
    }
  }
  function acceptSnapshot(data) {
    if (data.room!==room) return;
    if(!owner && !data.tank.raid && !state.raid && blendAt){
      const prior=new Map(state.fish.map(f=>[f.seed,f]));
      const follow=(f,p)=>{
        if(p && Math.hypot(f.x-p.x,f.y-p.y)<325)origins.set(f,{x:p.x,y:p.y,tx:f.x,ty:f.y});
      };
      for(const f of data.tank.fish)follow(f,prior.get(f.seed));
      if(data.tank.pellets.length===state.pellets.length)
        data.tank.pellets.forEach((p,i)=>follow(p,state.pellets[i]));
    }
    blendAt=now();
    lastSequence=data.lastSequence;
    TikLive.restoreCommentWindow(data.comments);
    Object.assign(state,data.tank);
    state.resting=Object.assign(Object.create(null),state.resting);
    if(!data.tank.encounters){
      // A live upgrade gives existing viewers a full warning before the sweep.
      const oldest=now()-idleMs+warnMs;
      for(const f of [...state.fish,...state.waiting])f.lastActive=Math.max(oldest,f.lastActive||0);
      state.encounters=1;
    }
    state.byName=Object.create(null);
    state.fish.forEach(f=>{
      if (!f.ambient) {state.byName[f.name]=f;state.viewers[f.name]=f;}
    });
    D=data.depth;
    SETTINGS.huntEnabled=data.hunt;
    if(TikLive.audio.isMuted()!==data.muted) TikLive.audio.setMuted(data.muted);
    canvasFloats=data.floats;
    hearts=data.hearts;
    render();
  }
  function connectReef() {
    link=new WebSocket('ws://'+location.host+(params.has('clean')?'/overlay':'/preview'));
    link.onopen=reportVisibility;
    link.onmessage=function(message){
      var {type,data}=JSON.parse(message.data);
      if (type==='speech' && owner) {
        speaker.play(data,failed=>{
          needsGesture=failed;
          showAudioPrompt();
          if(owner && link.readyState===1)link.send(JSON.stringify({type:'spoken',data:{id:data.id,failed}}));
        });
      } else if(type==='silence')speaker.stop();
      else if(type==='room' && data.settings){
        sharkRules=data.settings;showAudioPrompt();
        liveReady=data.status==='Live';
      }
      else if (type==='tank') {
        speaker.stop();
        blendAt=0;
        if(owner)save();
        room=data;
        disconnectedAt=0;
        owner=false;
        showAudioPrompt();
        lastSequence=0;
        TikLive.restoreCommentWindow();
        hearts=[]; canvasFloats=[]; fxParts=[];
        state=freshState();
        seedAmbient();
        store=TikLive.createStore('111-aquarium-'+(room?'live-'+room:'practice'));
        CREW_KEY='reef-crew-'+(room?'live-'+room:'practice');
        resetDepthAllForRoom();
        restoreTank();
        render();
      } else if (type==='owner') {
        if(data && !owner)interpolate(Infinity);
        if(!data)speaker.stop();
        owner=data;
        showAudioPrompt();
        if(owner)checkAudio();
        lastTick=now();
        // Commit the handoff promptly, even if the old preview is backgrounded.
        if (owner) setTimeout(function(){ if (owner) publish(); },0);
      }
      else if (type==='snapshot') acceptSnapshot(data);
      else if (type==='event' && owner && data.sequence>lastSequence) {
        lastSequence=data.sequence;
        if(state.raid || state.deferred.length)state.deferred.push(data.event);
        else TikLive.emit(data.event);
        if (data.event.type==='gift') publish();
      }
      else if (type==='control' && owner) {
        if(!state.raid || ['reset','mute','hunt'].includes(data))$('aq-btn-'+data).click();
        publish();
      }
    };
    link.onclose=function(){owner=false;showAudioPrompt();speaker.stop();setTimeout(connectReef,1500);};
  }
  function reportVisibility(){
    if(link?.readyState===1)link.send(JSON.stringify({type:'visibility',data:{version:2,hidden:document.hidden}}));
  }
  document.addEventListener('visibilitychange',reportVisibility);
  function resetDepthAllForRoom() {
    resetDepthAll(true);
    try {D.fans=JSON.parse(localStorage.getItem(CREW_KEY)||'{}');} catch {D.fans={};}
  }


  function draw() {
    var w = canvas.width, h = canvas.height, t = now();
    var dt = Math.min(0.1, (t - fxLastT) / 1000 || 0.016);
    fxLastT = t;
    if (state.raid) {
      ctx.clearRect(0,0,w,h);
      art.water(t,false,false);
      sharkKing.draw(t,state,owner);
      return;
    }
    // cosmetic bursts keyed off the existing event stream
    if (state.lastEvent !== fxLastEvent) {
      fxLastEvent = state.lastEvent;
      var ev = fxLastEvent || '';
      var who = ev.split(':')[1];
      var f0 = who ? state.byName[who] : null;
      if (ev.indexOf('eat:') === 0) {
        var pred = state.byName[ev.split(':')[1].split('>')[0]];
        if (pred) spawnFx(pred.x, pred.y, 26,
          ['#bae6fd', '#fff', '#fde047'], 220);
      } else if (ev.indexOf('stage:') === 0 && f0) {
        spawnFx(f0.x, f0.y, 34, FX_COLORS, 260);
      } else if (ev.indexOf('gift:') === 0) {
        var gf = state.byName[ev.split(':')[2]];
        if (gf) spawnFx(gf.x, gf.y - 40, 16, FX_COLORS, 170);
      } else if (ev.indexOf('trick:') === 0 && f0) {
        spawnFx(f0.x, f0.y, 18, ['#bae6fd', '#e0f2fe', '#fff'], 190);
      }
    }
    if (state.phase === 'crowning' && Math.random() < 0.55) {
      spawnFx(Math.random() * w, 90, 3, FX_COLORS, 60);
    }
    if (frenzyActive() && Math.random() < 0.4) {
      spawnFx(Math.random() * w, h - 130, 2,
        ['#fde047', '#fbbf24', '#fff7ed'], 90);
    }

    // Screen shake (decaying) + slow parallax camera drift.
    if (t < shakeUntil) {
      var shP = (shakeUntil - t) / 500;
      ctx.save();
      ctx.translate(0, (Math.random() - 0.5) * 2 * shakeAmp * 0.6 * Math.min(1, shP));
    } else { shakeAmp = 0; ctx.save(); }
    ctx.clearRect(-50,-50,w+100,h+100);
    drawReef(t);
    // Food pellets: glowing orbs with a halo
    state.pellets.forEach(function (p) {
      var pulse = 1 + Math.sin(t / 200 + p.x) * 0.14;
      if(p.gold){art.gold(p.x,p.y,t);return;}
      ctx.fillStyle='#ffecab66';
      for(let tail=1;tail<=3;tail++){
        circ(p.x+Math.sin(t/177+tail+p.x)*3,p.y-tail*12,5-tail);ctx.fill();
      }
      var halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 30);
      halo.addColorStop(0, 'rgba(251,191,36,.75)');
      halo.addColorStop(1, 'rgba(251,191,36,0)');
      ctx.fillStyle = halo;
      circ(p.x, p.y, 30); ctx.fill();
      var pg = ctx.createRadialGradient(p.x - 3, p.y - 4, 2, p.x, p.y, 12);
      pg.addColorStop(0, '#fef3c7');
      pg.addColorStop(0.55, '#f59e0b');
      pg.addColorStop(1, '#92400e');
      ctx.fillStyle = pg;
      circ(p.x, p.y, 11 * pulse); ctx.fill();
      ctx.strokeStyle = 'rgba(120,53,15,.6)';
      ctx.lineWidth = 1.8; ctx.stroke();
    });

    // Fish smallest-first so sharks draw on top.
    activeLabels.clear();
    if(state.fish.length>18){
      var visible=viewerFish().sort((a,b)=>b.lastActive-a.lastActive);
      var offset=Math.floor(t/3000)*7;
      visible.slice(0,3).forEach(f=>activeLabels.add(f.name));
      for(var tag=0;tag<7;tag++) activeLabels.add(visible[(tag+offset)%visible.length].name);
    }
    // Captured fish sit behind the mesh. Free fish swim in front of it.
    for(const f of state.fish)if(f.net || f.tow)drawFish(f,t);
    if(D.lastHazardAt && t-D.lastHazardAt<netMs+towMs+300)art.net(t,D);
    state.fish.filter(f=>!f.net && !f.tow).sort(function (a, b) {
      return Number(b.ambient)-Number(a.ambient) || stageOf(a) - stageOf(b);
    }).forEach(function (fish) { drawFish(fish, t); });
    art.treasure(t,state.treasure,state.fish.length>18);
    art.rain(t,state.fedAt,state.buffetUntil>t);
    drawCheers(ctx,state,t,art);
    if(state.patrol){
      const open=state.fish.some(f=>f.chompAt && f.chompAt-t<180);
      sharkKing.swim(patrolPose(state.patrol,t),t-state.patrol.start,open);
    }
    var occupied=[{x:124,y:815,w:245},{x:124,y:863,w:245}];
    if (state.phase!=='crowning') {
      viewerFish().sort((a,b)=>Number(!!b.net)-Number(!!a.net)||b.lastActive-a.lastActive).forEach(f=>drawLabel(f,t,occupied));
    }

    // Particles on top
    fxParts = fxParts.filter(function (p) { return p.life < p.max; });
    fxParts.forEach(function (p) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.rect ? 210 : -46) * dt;   // confetti falls, sparks rise
      p.vx *= 0.985;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.rect) ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
      else { circ(0, 0, p.r * 0.72); ctx.fill(); }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    // Floating score text with gravity + pop-in scale.
    canvasFloats = canvasFloats.filter(function (f) { if (t - f.born >= f.life) { tl9Release(f); return false; } return true; }); /*PASS9*/
    canvasFloats.forEach(function (f) {
      var age = (t - f.born) / 1000;
      var fy = Math.max(122, f.y + f.vy * age + 130 * age * age);
      tl9Update(f, fy); /*PASS10 fade*/
      var pop = age < 0.16 ? 0.6 + (age / 0.16) * 0.55 : 1.15 - Math.min(0.15, (age - 0.16) * 0.2);
      ctx.save();
      ctx.globalAlpha = (Math.max(0, 1 - Math.pow(age / (f.life / 1000), 2))) * tl9Fade(); /*PASS10*/
      ctx.translate(f.x, fy);
      ctx.scale(pop, pop);
      ctx.font = f.size + 'px Lilita';
      ctx.textAlign = 'center';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(8,47,73,.85)';
      ctx.strokeText(f.text, 0, 0, 320);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0, 320);
      ctx.restore();
    });
    ctx.restore(); // shake layer
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------ render/tick
  function boardRows() {
    return biggestFish().map(function (f) {
      return { name: f.name, photoUrl: f.photoUrl,
        value: Math.round(f.growth) };
    });
  }
  function gifterRows() {
    return Object.keys(state.gifters).map(function (name) {
      var v = state.viewers[name] || { name: name, photoUrl: '' };
      return { name: name, photoUrl: v.photoUrl, value: state.gifters[name] };
    }).sort(function (a, b) { return b.value - a.value; });
  }
  function render() {
    if (!params.has('sim')) {
      if(now()-lastRender<60)return;
      lastRender=now();
      renderReef(boardRows());
      return;
    }
    var vf = viewerFish();
    $('aq-count').textContent = vf.length + ' / ' + SETTINGS.tankCap;
    $('aq-crown').textContent = state.crownHolder
      ? '👑 ' + state.crownHolder : '—';
    $('aq-food').textContent = state.pellets.length + ' pellets';
    var remain = state.phase === 'crowning'
      ? Math.max(0, state.ceremonyEndsAt - now())
      : Math.max(0, state.nextCrownAt - now());
    $('aq-timer').textContent = state.phase === 'crowning'
      ? '👑 crowning!'
      : Math.ceil(remain / 1000) + 's';
    $('aq-waiting').textContent = state.waiting.length
      ? '⏳ waiting: ' + state.waiting.map(function (x) { return x.name; }).join(', ')
      : 'nobody waiting to swim in';
    likeBar.set(Math.round(state.likeProgress), SETTINGS.likesPerFoodDrop);
    likeBar.setValueText(Math.round(state.likeProgress) + ' / ' +
      SETTINGS.likesPerFoodDrop + ' likes');
    if (frenzyActive()) {
      var left = state.frenzyEndsAt - now();
      frenzyBar.set(Math.round(left / 100) / 10, SETTINGS.frenzyMs / 1000);
      frenzyBar.setValueText('🍽️ DOUBLE GROWTH ' +
        Math.ceil(left / 1000) + 's');
    } else {
      frenzyBar.set(0, SETTINGS.frenzyMs / 1000);
      frenzyBar.setValueText(!SETTINGS.autoEvents ? 'streamer-triggered'
        : state.phase === 'crowning' ? 'after the crowning'
        : 'next in ' + Math.max(0, Math.ceil((state.nextFrenzyAt - now()) / 1000)) + 's');
    }
    board.render(boardRows());
    gifterBoard.render(gifterRows());
    // Count-up counters + rank-change flash on the biggest-fish board.
    var rows = boardRows();
    var order = rows.map(function (r) { return r.name; });
    var rowEls = $('aq-board').querySelectorAll('.tl-lb-row');
    rows.forEach(function (r, i) {
      var shown = shownBoardVals[r.name];
      if (shown == null) shown = r.value;
      shown += (r.value - shown) * 0.35;
      if (Math.abs(r.value - shown) < 1) shown = r.value;
      shownBoardVals[r.name] = shown;
      var el = rowEls[i];
      if (!el) return;
      var valEl = el.querySelector('.tl-lb-value');
      if (valEl) valEl.textContent = TikLive.fmtNum(Math.round(shown));
      var prevIdx = prevBoardOrder.indexOf(r.name);
      if (prevIdx > i) {
        el.style.background = 'rgba(253,224,71,.45)';
        var rankEl = el.querySelector('.tl-lb-rank');
        if (rankEl) rankEl.textContent = (i + 1) + '▲';
      }
    });
    if (order.join('|') !== prevBoardOrder.join('|')) prevBoardOrder = order;
    renderDepth();
    renderReef(rows);
  }
  var lastTick = now();
  var lastRender = 0;
  let lastChomp=0;
  function onPatrolBite(f,at){
    delete photoCache[f.name];
    spawnFx(at.x,at.y,9,['#96f7ff','#fff','#ffdd85'],205);
    if(now()-lastChomp>150){TikLive.audio.pop();lastChomp=now()}
  }
  function encounters(t){
    if(D.snip){
      if(t>=D.hazardUntil)hazardBite();
      else castStep(state,D,t,art.netEdge);
    }
    // Time without a TikTok connection gives no evidence of viewer inactivity.
    if((room && !liveReady)||!TikLive.isConnected()){
      disconnectedAt ||= t;
      if(state.patrol){
        state.patrol=null;
        for(const f of state.fish)delete f.chompAt;
      }
      return;
    }
    if(disconnectedAt){
      for(const f of [...state.fish,...state.waiting]){
        f.lastActive=Math.min(t,(f.lastActive||t)+t-disconnectedAt);
      }
      disconnectedAt=0;
    }
    trimQueue(state,t);
    const prior=state.patrol;
    patrolStep(state,D,t,onPatrolBite);
    if(!prior && state.patrol)TikLive.audio.beep(195,180);
    if(prior && !state.patrol && prior.eaten){
      announceReef(prior.eaten+' idle fish cleared',2300);
      save();
    }
  }
  function tick() {
    var t = now();
    if (!owner) { lastTick = t; return; }
    for(let n=0;n<16 && !state.raid && state.deferred.length;n++)TikLive.emit(state.deferred.shift());
    if(state.raid){
      lastTick=t;
      if(t-state.raid.start>=sharkKing.duration)finishRaid();
      else if(t-lastSync>=125){lastSync=t;render();publish()}
      return;
    }
    if (state.pendingLikes && t>=state.likeAt) flushLikes();
    if (state.pendingDrops && t>=state.nextDrop) feedWave(t);
    var dtMs = Math.max(0,Math.min(80, t - lastTick));
    var dt = dtMs / 1000;
    lastTick = t;
    if (state.giftQueue.length && t >= state.nextGiftAt) {
      state.nextGiftAt = t + SETTINGS.giftGapMs;
      applyGift(state.giftQueue.shift());
    }
    encounters(t);
    drainWaiting();
    // Unattended fallback timers; streamer input pre-empts by firing
    // the same events early and pushing the timer out.
    if (SETTINGS.autoEvents && state.phase === 'swim') {
      if (viewerFish().length && !frenzyActive() && t >= state.nextFrenzyAt) startFrenzy(false);
      if (t >= state.nextCrownAt && !state.patrol && !D.snip && viewerFish().length) startCrowning(false);
      if (!viewerFish().length) state.nextCrownAt=t+SETTINGS.crownIntervalMs;
    }
    if (frenzyActive() === false && state.frenzyEndsAt && t >= state.frenzyEndsAt) {
      endFrenzy();
    }
    if (state.phase === 'crowning' && t >= state.ceremonyEndsAt) {
      endCrowning();
    }
    state.pellets.forEach(function (p) {
      p.y += p.vy * dt;
      p.x += Math.sin(t / 600 + p.y / 40) * 12 * dt;
    });
    state.pellets = state.pellets.filter(function (p) { return p.y < 880; });
    state.fish.forEach(function (fish) { stepFish(fish, dt); });
    if (!standalone && t-lastSync >= 125) { lastSync=t; publish(); }
    if (t - lastRender > 180) { render(); lastRender=t; }
  }
  // Drive motion and presentation from the same clock. Keep receiving events
  // when Chromium suspends animation frames in a background source.
  setInterval(()=>{ if(owner && now()-lastTick>120) tick(); },100);
  function animate() {
    if(owner)tick();
    else if(!state.raid)interpolate(now());
    draw();
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  // ------------------------------------------------------------ persistence
  function save() {
    if (!owner) return;
    store.save({
      crownHolder: state.crownHolder,
      crownings: state.crownings,
      cycle: state.cycle,
      hunts: state.hunts,
      gifters: state.gifters, waiting: state.waiting, giftQueue: state.giftQueue,
      resting: state.resting, catches: state.catches, treasure: state.treasure,
      fish: viewerFish().map(function (f) {
        return { name: f.name, photoUrl: f.photoUrl, growth: f.growth,trail:f.trail,nextCheer:f.nextCheer,lastActive:f.lastActive,
          credit: f.credit, timesEaten: f.timesEaten, eats: f.eats, shieldUntil: f.shieldUntil };
      })
    });
  }
  setInterval(save, SETTINGS.saveIntervalMs);
  function seedAmbient() {
    var names = ['Bubbles', 'Coral', 'Pebble', 'Waves', 'Sandy', 'Pearl'];
    for (var i = 0; i < SETTINGS.ambientFish; i++) {
      var f = spawnFish(names[i % names.length], '', true, 0);
      f.growth = [0, 8, 18, 0, 8, 18][i % 6];
      f.x = [190,715,410,820,280,570][i];
      f.y = [225,280,475,540,700,805][i];
      f.stage = stageOf(f);
    }
  }
  seedAmbient();
  function restoreTank() {
  var saved = store.load(30 * 60 * 1000);
  if (saved && Array.isArray(saved.fish)) {
    state.crownHolder = saved.crownHolder || null;
    state.crownings = saved.crownings || 0;
    state.cycle = saved.cycle || 1;
    state.hunts = saved.hunts || 0;
    state.gifters = saved.gifters || {};
    state.waiting = saved.waiting || [];
    state.giftQueue = saved.giftQueue || [];
    state.resting = Object.assign(Object.create(null),saved.resting);
    state.catches = saved.catches || 0;
    if (saved.treasure) state.treasure=saved.treasure;
    saved.fish.slice(0, SETTINGS.tankCap).forEach(function (sf) {
      var f = spawnFish(sf.name, sf.photoUrl, false, sf.credit || 0);
      f.growth = sf.growth || 0;
      f.trail=sf.trail;
      f.nextCheer=sf.nextCheer||0;
      f.timesEaten = sf.timesEaten || 0;
      f.eats = sf.eats || 0;
      f.stage = stageOf(f);
      f.shieldUntil = sf.shieldUntil || 0;
      rememberViewer({ name: sf.name, photoUrl: sf.photoUrl || '' });
      f.lastActive=sf.lastActive||now();
    });
    setStatus('🐠 Welcome back — ' + viewerFish().length +
      ' fish restored, crown held by ' + (state.crownHolder || 'nobody') + '.');
  }
  }
  if (standalone) restoreTank();
  else connectReef();
  render();
  draw();
  window.addEventListener('pagehide',function(){
    if (owner && !standalone) publish();
    save();
  });

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    reset: resetTank,
    getState: function () {
      var list = biggestFish();
      return {
        game: SETTINGS.gameId,
        phase: state.phase,
        cycle: state.cycle,
        dashes: state.dashes, pearlsCaught: state.catches, hunting: SETTINGS.huntEnabled,
        raids:state.raids,eaten:state.raid?.eaten||0,likeDrops:state.likeDrops,foodDue:state.pendingDrops,
        topFeeder:state.topFeeder,
        cheers:state.chat.cheerCount,partyActive:now()<state.chat.partyEnd,parties:state.chat.parties,
        danceVotes:now()<state.chat.voteEnd?state.chat.votes.length:0,
        buffet:state.buffetUntil>now(),bites:state.bites,backlog:state.deferred.length,
        treasureKeys: state.treasure.keys, chestsOpened: state.treasure.opened,
        treasureReadyAt: state.treasure.readyAt, treasureBonus: state.treasure.bonus,
        fishCount: viewerFish().length,
        patrolActive:!!state.patrol,patrolMeals:state.patrolMeals,
        netCaught:state.fish.filter(f=>f.net).length,netHauled:state.fish.filter(f=>f.tow).length,
        ambientCount: state.fish.length - viewerFish().length,
        waiting: state.waiting.length,
        sharks: sharkCount(),
        biggest: list.length ? list[0].name : null,
        biggestGrowth: list.length ? Math.round(list[0].growth) : 0,
        biggestStage: list.length
          ? SETTINGS.stages[stageOf(list[0])].id : null,
        stageThresholds: stageThresholds(),
        crownHolder: state.crownHolder,
        crownings: state.crownings,
        hunts: state.hunts,
        pellets: state.pellets.length,
        foodDrops: state.foodDrops,
        frenzyActive: frenzyActive(),
        giftQueue: state.giftQueue.length,
        likeProgress: Math.round(state.likeProgress),
        fish: list.map(function (f) {
          return { name: f.name, stage: SETTINGS.stages[stageOf(f)].id,trail:f.trail,showRank:f.rankUntil>now(),
            growth: Math.round(f.growth), credit: Math.round(f.credit),
            idleFor:now()-f.lastActive,marked:!!f.chompAt,netted:!!f.net,hauled:!!f.tow,
            eats: f.eats, timesEaten: f.timesEaten,
            shield: f.shieldUntil > now(),
            huntReadyInMs: Math.max(0, f.huntReadyAt - now()),
            respawning: f.respawnAt > now() };
        }),
        tricks: state.tricks,
        charge: D.charge, surgeClaims: D.surgeClaims, overflows: D.overflows,
        growVotes: D.growVotes, feastVotes: D.feastVotes,
        mode: D.mode && Date.now() < D.modeUntil ? D.mode : null,
        modeRemainingMs: Math.max(0, D.modeUntil - Date.now()),
        depthDelta: depthDelta(),
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        chantVotes: D.chantVotes, snip: D.snip ? D.snip.count : null,
        snipWins: D.snipWins, hazardWins: D.hazardWins,
        comeback: D.comeback ? D.comeback.count : null,
        comebackTarget: D.comeback ? D.comeback.target : null,
        comebackWins: D.comebackWins, comebackUsed: D.comebackUsed,
        goldenPending: D.goldenPending, shellClaims: D.shellClaims,
        giftsSeen: D.giftsSeen,
        shieldedFish: viewerFish().filter(function (f) {
          return f.shieldUntil > Date.now(); }).map(function (f) { return f.name; }),
        fanXP: (function () { var o = {}; for (var n in D.fans)
          o[n] = { xp: D.fans[n].xp, rank: D.fans[n].rank }; return o; })(),
        topFan: topFan(),
        lastEvent: state.lastEvent,
        totalLikes: state.totalLikes, totalGifts: state.totalGifts,
        totalComments: state.totalComments, totalShares: state.totalShares,
        totalFollows: state.totalFollows, totalJoins: state.totalJoins
      };
    }
  });
})();
