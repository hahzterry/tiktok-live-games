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
// Live Printer — every LIVE interaction prints a slip. Ambient game, no fail state.
// Milestone every N prints: pile is "collected" with a celebration.
'use strict';

var SETTINGS = {
  likesPerPrint: 100,           // one like-tally slip per N likes
  joinsPerMinute: 10,           // welcome slips printed per minute (rest counted silently)
  spamWindowMs: 10000,          // identical text from one viewer within this window prints once
  milestoneInterval: 100,       // prints per milestone celebration
  printerCount: 3,              // cute printers on the desk
  maxQueue: 20,                 // print queue cap (disconnect backlog capped at latest 20)
  queueGapMs: 40,               // ms between prints so floods stay readable
  minTextSizePx: 34,            // minimum readable text size
  muted: false,
  // ---- DEPTH 006 ----
  jamFirstAt: 18,               // session print that first jams a printer
  jamEveryPrints: 24,           // prints between jams (poster can jam sooner, see below)
  jamPosterAfter: 12,           // a large poster jams if this many prints since last jam
  jamTapsNeeded: 8,             // TAP/FIX/UNJAM comments to unjam
  jamAutoFixMs: 40000,          // technician auto-unjams so an idle chat never sticks
  tapCooldownMs: 700,           // per-viewer TAP cooldown during a jam
  themeVotesToWin: 5,           // first paper theme to this many votes wins
  themeDurationMs: 60000,       // winning paper tint lasts this long
  loyaltyEvery: 5,              // every Nth comment slip from a viewer = gold foil + title
  wordCooldownMs: 3000,         // global gap between word-of-the-moment hits
  rushCooldownMs: 15000         // per-viewer RUSH cooldown (successful rushes only)
};
if (typeof TikLive !== 'undefined' && typeof TikLive.goalTarget === 'function') SETTINGS.milestoneInterval = TikLive.goalTarget(100); // pass14: host goal target (config 0 = default milestoneInterval)

var GAME_ID = '006-live-printer';
var stampEnd = 0;
window.addEventListener('crowd-power', function (e) {
  stampEnd = e.detail.end;
  if (state.jammed) fixJam('The stamp crew', false);
  spawnConfetti();
});
var state = {
  prints: 0,                    // prints this session (resets at milestone collection)
  sessionTotal: 0,
  pile: 0,
  milestones: 0,
  queue: [],                    // pending print jobs
  recent: [],                   // pinboard items (last 4)
  spamSeen: {},                 // viewer|text -> timestamp
  joinsThisMinute: 0,
  joinMinuteStart: Date.now(),
  likeTop: new Map(),                  // liker -> count in current batch
  likeBatchCount: 0,
  events: 0,
  lastPrintAt: 0,
  lastMinutePrints: [],
  // ---- DEPTH 006 ----
  jammed: false, jamPrinter: 0, jamProgress: 0, jams: 0, jamFixes: 0,
  lastFixer: '', nextJamAt: SETTINGS.jamFirstAt, lastJamAtPrint: 0, tapAt: {},
  theme: '', themeUntil: 0, themeVotes: { PINK: 0, MINT: 0, SKY: 0, LEMON: 0 },
  themeVoters: {}, themesWon: 0, themeVotesRejected: 0,
  wordIdx: 0, wordHits: 0, lastWordFinder: '', wordReadyAt: 0,
  loyalty: {}, loyaltyGold: 0, topLoyalName: '', topLoyalStamps: 0, lastLoyaltyTitle: '',
  rushes: 0, lastRusher: '', rushRejected: 0, rushAt: {}, giftJumps: 0,
  lastPrintedName: '', lastPrintedKind: '', lastPrintedCls: '', lastPrintedStamp: '',
  recentPrintNames: []
};
var DEPTH_WORDS = ['INK', 'PAPER', 'POPPY', 'RIBBON', 'POSTER', 'STAMP', 'GOLD', 'MINTY'];
var DEPTH_THEMES = ['PINK', 'MINT', 'SKY', 'LEMON'];
var PRINTER_NAMES = ['POPPY', 'INKY', 'MINTY'];

var printsEl = document.getElementById('prints');
var sessionEl = document.getElementById('session');
var ppmEl = document.getElementById('ppm-val');
var pileEl = document.getElementById('pile');
var queueEl = document.getElementById('queue-count');
var milestoneFill = document.getElementById('milestone-fill');
var milestoneText = document.getElementById('milestone-text');
var activeSlip = document.getElementById('active-slip');
var activeLabel = document.getElementById('active-label');
var pinboardEl = document.getElementById('pinboard');
var celebrationEl = document.getElementById('celebration');
var celebrationText = document.getElementById('celebration-text');
var printerEls = Array.prototype.slice.call(document.querySelectorAll('.printer'));
var printerIdx = 0;
var pumpTimer = null;
var posterTimer = null;
var celebrationTimer = null;
var paperMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
var printerAnimations = new Map();

function makeLikeSlip() {
  var top = null;
  var high = -1;
  state.likeTop.forEach(function (entry) {
    if (entry.count > high) { high = entry.count; top = entry.viewer; }
  });
  enqueue({ kind: 'like', kindLabel: 'Likes', viewer: top, cls: 'like',
    text: SETTINGS.likesPerPrint + ' likes · top tapper: ' + top.name });
  state.likeTop.clear();
  state.likeBatchCount = 0;
}

function addLikes(viewer, count) {
  var threshold = Math.max(1, SETTINGS.likesPerPrint);
  // The queue can only retain its latest tally slips.
  count = Math.min(count, threshold * (SETTINGS.maxQueue + 1));
  while (count > 0) {
    var portion = Math.min(count, threshold - state.likeBatchCount);
    var entry = state.likeTop.get(viewer.name) || { count: 0, viewer: viewer };
    entry.count += portion;
    state.likeTop.set(viewer.name, entry);
    state.likeBatchCount += portion;
    count -= portion;
    if (state.likeBatchCount >= threshold) makeLikeSlip();
  }
}

function enqueue(job) {
  // queue cap: keep the latest N jobs; drop the oldest low-priority (like/join) job first
  if (state.queue.length >= SETTINGS.maxQueue) {
    var dropIdx = -1;
    for (var i = 0; i < state.queue.length; i++) {
      if (state.queue[i].kind === 'like' || state.queue[i].kind === 'join') { dropIdx = i; break; }
    }
    if (dropIdx >= 0) state.queue.splice(dropIdx, 1);
    else state.queue.shift();
  }
  if (job.priority) {
    // DEPTH: gifts jump ahead of ordinary queued slips (behind earlier gifts)
    var ins = 0;
    while (ins < state.queue.length && state.queue[ins].priority) ins++;
    if (ins < state.queue.length) state.giftJumps++;
    state.queue.splice(ins, 0, job);
  } else state.queue.push(job);
  pump();
}
function pump() {
  if (pumpTimer) return;
  pumpTimer = setTimeout(function () {
    pumpTimer = null;
    if (state.jammed) { updateHud(); return; } // DEPTH: jam holds the queue; fixJam() re-pumps
    var job = state.queue.shift();
    if (job) { doPrint(job); pump(); }
    updateHud();
  }, SETTINGS.queueGapMs);
}

function slipHTML(job) {
  var cls = 'slip' + (job.cls ? ' ' + job.cls : '');
  var stamp = job.stamp ? '<span class="slip-stamp">' + TikLive.escapeHtml(job.stamp) + '</span>' : '';
  return '<div class="' + cls + '">' +
    '<div class="slip-avatar">' + TikLive.avatarHTML(job.viewer, job.kind === 'gift' && job.tier === 'large' ? 110 : 88) + '</div>' +
    '<div class="slip-body"><div class="slip-head"><span class="slip-kind">' + TikLive.escapeHtml(job.kindLabel || job.kind) + '</span>' +
    '<span class="slip-no">#' + (job.printNumber || '') + '</span></div>' +
    '<div class="slip-name">' + TikLive.escapeHtml(job.viewer.name) + '</div>' +
    '<div class="slip-text">' + TikLive.escapeHtml(job.text || '') + '</div>' + stamp +
    '<div class="slip-barcode"></div></div></div>';
}
function showSlip(job) {
  activeSlip.innerHTML = slipHTML(job);
  activeLabel.textContent = 'Printer ' + job.printerNumber + ' · ' + (job.kindLabel || job.kind) + ' · ' + job.viewer.name;
  activeSlip.classList.toggle('featured-poster', job.tier === 'large');
  var slipEl = activeSlip.firstElementChild;
  if (slipEl) { slipEl.classList.remove('pop'); void slipEl.offsetWidth; slipEl.classList.add('pop'); }
}

function feedPaper(job) {
  var printer = printerEls[job.printerNumber - 1];
  var tray = printer.querySelector('.paper-out');
  var previous = printerAnimations.get(printer);
  if (previous) previous.cancel();
  tray.textContent = '#' + job.printNumber + '  ' + (job.kindLabel || job.kind);
  tray.dataset.paper = job.cls || job.kind;
  printer.classList.add('busy');
  var display = printer.querySelector('.p-display');
  if (display) {
    if (!display.dataset.ready) display.dataset.ready = display.textContent;
    display.textContent = job.tier === 'large' ? 'POSTER!!' : 'PRINTING…';
  }
  spawnFloater(printer, job);
  var duration = state.queue.length > 3 ? 320 : 575;
  var frames = paperMotion.matches
    ? [{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }]
    : [{ height: '0px', opacity: 1 }, { height: '74px', opacity: 1, offset: .57 }, { height: '82px', opacity: 0 }];
  var motion = tray.animate(frames, { duration: duration });
  printerAnimations.set(printer, motion);
  motion.finished.catch(function () {}).finally(function () {
    if (printerAnimations.get(printer) !== motion) return;
    printerAnimations.delete(printer);
    printer.classList.remove('busy');
    var disp = printer.querySelector('.p-display');
    if (disp && state.jammed && printerEls[state.jamPrinter - 1] === printer)
      disp.textContent = state.jamProgress ? 'FIX ' + state.jamProgress + '/' + SETTINGS.jamTapsNeeded : 'JAMMED!!';
    else if (disp && disp.dataset.ready) disp.textContent = disp.dataset.ready;
  });
}

// Presentation only: floating reaction glyphs + milestone confetti.
function spawnFloater(printer, job) {
  if (paperMotion.matches || printer.querySelectorAll('.print-floater').length > 2) return;
  var glyphs = { gift: '🎁', follow: '💚', like: '❤️', share: '🔁', join: '👋', comment: '💬' };
  var el = TikLive.el('div', 'print-floater');
  el.textContent = glyphs[job.kind] || '✨';
  el.style.setProperty('--drift', Math.round((Math.random() - .5) * 190) + 'px');
  printer.appendChild(el);
  setTimeout(function () { el.remove(); }, 1600);
}
function spawnConfetti() {
  var box = document.getElementById('confetti');
  if (!box || paperMotion.matches) return;
  var cols = ['#f472b6', '#38bdf8', '#facc15', '#4ade80', '#c084fc', '#fb923c'];
  for (var i = 0; i < 80; i++) {
    var bit = TikLive.el('div', 'confetti-bit');
    bit.style.left = Math.random() * 1040 + 'px';
    bit.style.background = cols[i % cols.length];
    bit.style.setProperty('--x', Math.round((Math.random() - .5) * 420) + 'px');
    bit.style.setProperty('--r', Math.round(360 + Math.random() * 720) + 'deg');
    bit.style.setProperty('--d', (2.1 + Math.random() * 1.6) + 's');
    bit.style.animationDelay = (Math.random() * .5) + 's';
    if (i % 3 === 0) bit.style.borderRadius = '50%';
    box.appendChild(bit);
  }
  setTimeout(function () { box.innerHTML = ''; }, 4600);
}

// ---------------------------------------------------------------- DEPTH 006
var jamTimer = null, themeTimer = null;
function depthWord() { return DEPTH_WORDS[state.wordIdx % DEPTH_WORDS.length]; }
function themeLeader() {
  var best = '', n = 0;
  DEPTH_THEMES.forEach(function (t) { if (state.themeVotes[t] > n) { n = state.themeVotes[t]; best = t; } });
  return best;
}
function updateDepthStrip() {
  var strip = document.getElementById('depth-strip');
  if (!strip) return;
  var jam = document.getElementById('d-jam'), th = document.getElementById('d-theme'),
      wd = document.getElementById('d-word'), lo = document.getElementById('d-loyal');
  strip.classList.toggle('jam-alert', state.jammed);
  if (state.jammed) {
    jam.textContent = '⚠️ ' + PRINTER_NAMES[state.jamPrinter - 1] + ' JAMMED! TAP/FIX ' +
      state.jamProgress + '/' + SETTINGS.jamTapsNeeded + ' · queue ' + state.queue.length;
    jam.classList.add('d-ready');
  } else {
    jam.textContent = '🖨️ next jam ~' + Math.max(0, state.nextJamAt - state.sessionTotal) + ' prints';
    jam.classList.remove('d-ready');
  }
  if (state.theme) th.textContent = '🎨 ' + state.theme + ' paper ' +
    Math.max(0, Math.ceil((state.themeUntil - Date.now()) / 1000)) + 's';
  else if (themeLeader()) th.textContent = '🎨 ' + themeLeader() + ' ' +
    state.themeVotes[themeLeader()] + '/' + SETTINGS.themeVotesToWin + ' votes';
  else th.textContent = '🎨 vote PINK/MINT/SKY/LEMON';
  wd.textContent = '⭐ WORD: ' + depthWord() + (state.wordHits ? ' · hits ' + state.wordHits : '');
  lo.textContent = state.topLoyalName
    ? '🎟️ ' + state.topLoyalName + ' ×' + state.topLoyalStamps + ' stamps'
    : '🎟️ ' + SETTINGS.loyaltyEvery + ' slips = gold foil';
}
function startJam(printerNumber) {
  state.jammed = true;
  state.jamPrinter = printerNumber;
  state.jamProgress = 0;
  state.jams++;
  state.lastJamAtPrint = state.sessionTotal;
  state.nextJamAt = state.sessionTotal + SETTINGS.jamEveryPrints;
  state.tapAt = {};
  var pr = printerEls[printerNumber - 1];
  if (pr) {
    pr.classList.add('jammed');
    var disp = pr.querySelector('.p-display');
    if (disp) disp.textContent = 'JAMMED!!';
  }
  activeLabel.textContent = '⚠️ PAPER JAM on ' + PRINTER_NAMES[printerNumber - 1] +
    '! Spam TAP / FIX (' + SETTINGS.jamTapsNeeded + ' taps)!';
  TikLive.audio.beep(140, 320);
  clearTimeout(jamTimer);
  jamTimer = setTimeout(function () { fixJam('the technician', true); }, SETTINGS.jamAutoFixMs);
  updateDepthStrip();
}
function fixJam(name, auto) {
  if (!state.jammed) return;
  state.jammed = false;
  state.jamFixes++;
  state.lastFixer = name;
  state.jamProgress = 0;
  clearTimeout(jamTimer); jamTimer = null;
  var pr = printerEls[state.jamPrinter - 1];
  if (pr) {
    pr.classList.remove('jammed');
    var disp = pr.querySelector('.p-display');
    if (disp && disp.dataset.ready) disp.textContent = disp.dataset.ready;
  }
  activeLabel.textContent = auto
    ? '🔧 Technician unjammed the printer — printing resumes!'
    : '✅ ' + name + ' unjammed ' + PRINTER_NAMES[state.jamPrinter - 1] + '! Printing resumes!';
  TikLive.audio.fanfare();
  updateDepthStrip();
  pump();
}
function loyaltyTitle(stamps) {
  if (stamps >= 20) return 'SHOP LEGEND';
  if (stamps >= 15) return 'PAPER PRO';
  if (stamps >= 10) return 'INK REGULAR';
  return 'PRINT PAL';
}
// Runs inside doPrint before the slip is shown: loyalty stamps + paper tint.
function depthOnPrint(job) {
  if (job.kind === 'comment') {
    var name = job.viewer.name;
    if (!(name in state.loyalty) && Object.keys(state.loyalty).length >= 250) {
      Object.keys(state.loyalty).forEach(function (k) {
        if (state.loyalty[k] < SETTINGS.loyaltyEvery) delete state.loyalty[k];
      });
    }
    var prior = state.loyalty[name] || 0;
    var double = Date.now() < stampEnd;
    state.loyalty[name] = prior + (double ? 2 : 1);
    if (double) {
      job.cls = ((job.cls || '') + ' double-stamp').trim();
      job.stamp = (job.stamp ? job.stamp + ' · ' : '') + '2× STAMPS';
    }
    if (state.loyalty[name] > state.topLoyalStamps) {
      state.topLoyalStamps = state.loyalty[name]; state.topLoyalName = name;
    }
    if (Math.floor(state.loyalty[name] / SETTINGS.loyaltyEvery) > Math.floor(prior / SETTINGS.loyaltyEvery)) {
      var title = loyaltyTitle(state.loyalty[name]);
      state.loyaltyGold++;
      state.lastLoyaltyTitle = title;
      job.cls = ((job.cls || '') + ' loyalty-foil').trim();
      job.kindLabel = (job.kindLabel || '💬 Comment') + ' · ' + title;
      job.stamp = (job.stamp ? job.stamp + ' · ' : '') + '★ ' + title + ' GOLD ★';
    }
  }
  if (state.theme && job.tier !== 'large' && !(job.cls || '').match(/gold|loyalty-foil/)) {
    job.cls = ((job.cls || '') + ' theme-' + state.theme.toLowerCase()).trim();
  }
  state.lastPrintedName = job.viewer.name;
  state.lastPrintedKind = job.kind;
  state.lastPrintedCls = job.cls || '';
  state.lastPrintedStamp = job.stamp || '';
  state.recentPrintNames.push(job.viewer.name);
  if (state.recentPrintNames.length > 10) state.recentPrintNames.shift();
}

function doPrint(job) {
  state.prints++;
  state.sessionTotal++;
  state.pile++;
  state.lastPrintAt = Date.now();
  state.lastMinutePrints.push(Date.now());
  job.printerNumber = printerIdx++ % printerEls.length + 1;
  job.printNumber = state.sessionTotal;
  depthOnPrint(job);
  if (job.tier === 'large') {
    clearTimeout(posterTimer);
    showSlip(job);
    posterTimer = setTimeout(function () {
      posterTimer = null;
      if (state.recent.length) showSlip(state.recent[0]);
    }, 2800);
  } else if (!posterTimer) showSlip(job);
  // pinboard: newest first, keep 4
  state.recent.unshift(job);
  if (state.recent.length > 4) state.recent.pop();
  pinboardEl.innerHTML = '';
  state.recent.forEach(function (j) {
    var pin = TikLive.el('div', 'pin' + (j.cls ? ' ' + j.cls : ''));
    pin.innerHTML = '<div class="pin-name">' + TikLive.escapeHtml(j.viewer.name) + '</div>' +
      '<div class="pin-text">' + TikLive.escapeHtml((j.kindLabel || j.kind) + (j.text ? ': ' + j.text : '')) + '</div>';
    pinboardEl.appendChild(pin);
  });
  feedPaper(job);
  if (job.kind === 'gift') TikLive.audio.chaChing();
  else if (job.kind === 'follow') TikLive.audio.pop();
  else TikLive.audio.beep(990, 90);
  // milestone
  if (state.prints >= SETTINGS.milestoneInterval) {
    state.milestones++;
    state.prints = 0;
    state.pile = 0;
    celebrationText.textContent = TikLive.fmtNum(SETTINGS.milestoneInterval) + ' PRINTS! Pile collected 📚';
    celebrationEl.classList.remove('hidden');
    spawnConfetti();
    TikLive.audio.fanfare();
    clearTimeout(celebrationTimer);
    celebrationTimer = setTimeout(function () { celebrationEl.classList.add('hidden'); }, 3500);
  }
  // DEPTH: paper jam — on schedule, or a big poster strains a well-used printer
  if (!state.jammed && (state.sessionTotal >= state.nextJamAt ||
      (job.tier === 'large' && state.sessionTotal - state.lastJamAtPrint >= SETTINGS.jamPosterAfter))) {
    startJam(job.printerNumber);
  }
  updateHud();
}

function updateHud() {
  printsEl.textContent = TikLive.fmtNum(state.prints);
  sessionEl.textContent = TikLive.fmtNum(state.sessionTotal);
  pileEl.textContent = TikLive.fmtNum(state.pile);
  var pileStack = document.getElementById('pile-stack');
  if (pileStack) pileStack.style.height = Math.min(128, 14 + state.pile * 1.6) + 'px';
  queueEl.textContent = state.queue.length;
  var pct = Math.min(100, (state.prints / SETTINGS.milestoneInterval) * 100);
  milestoneFill.style.width = pct + '%';
  milestoneText.textContent = state.prints + ' / ' + SETTINGS.milestoneInterval + ' to next milestone';
  var now = Date.now();
  state.lastMinutePrints = state.lastMinutePrints.filter(function (t) { return now - t < 60000; });
  ppmEl.textContent = state.lastMinutePrints.length;
  document.getElementById('idle-note').style.display = (now - state.lastPrintAt > 20000 && state.sessionTotal === 0) ? 'block' : 'none';
  updateDepthStrip();
}

function spamOk(viewer, text) {
  var key = viewer.name + '|' + (text || '').trim().toLowerCase();
  var now = Date.now();
  if (state.spamSeen[key] && now - state.spamSeen[key] < SETTINGS.spamWindowMs) return false;
  state.spamSeen[key] = now;
  return true;
}

// ---------------------------------------------------------------- events
TikLive.on('comment', function (ev) {
  state.events++;
  var raw = (ev.text || '').trim();
  var cmd = raw.toUpperCase().replace(/[!.\s]+$/, '');
  var now = Date.now();
  // DEPTH: TAP/FIX/UNJAM unjams (only intercepted while jammed; otherwise it prints)
  if (state.jammed && (cmd === 'TAP' || cmd === 'FIX' || cmd === 'UNJAM')) {
    if (state.tapAt[ev.viewer.name] && now - state.tapAt[ev.viewer.name] < SETTINGS.tapCooldownMs) return;
    state.tapAt[ev.viewer.name] = now;
    state.jamProgress++;
    TikLive.audio.beep(520 + state.jamProgress * 60, 80);
    var pr = printerEls[state.jamPrinter - 1];
    if (pr) { var disp = pr.querySelector('.p-display');
      if (disp) disp.textContent = 'FIX ' + state.jamProgress + '/' + SETTINGS.jamTapsNeeded; }
    if (state.jamProgress >= SETTINGS.jamTapsNeeded) fixJam(ev.viewer.name, false);
    else updateDepthStrip();
    return;
  }
  // DEPTH: paper-theme vote (exact theme word, optionally "VOTE PINK")
  var vote = cmd.replace(/^VOTE\s+/, '');
  if (DEPTH_THEMES.indexOf(vote) >= 0) {
    if (state.theme) { state.themeVotesRejected++; return; } // tint running: votes closed
    var prev = state.themeVoters[ev.viewer.name];
    if (prev === vote) return;
    if (prev) state.themeVotes[prev]--;
    state.themeVoters[ev.viewer.name] = vote;
    state.themeVotes[vote]++;
    TikLive.audio.pop();
    if (state.themeVotes[vote] >= SETTINGS.themeVotesToWin) {
      state.theme = vote;
      state.themesWon++;
      state.themeUntil = now + SETTINGS.themeDurationMs;
      state.themeVotes = { PINK: 0, MINT: 0, SKY: 0, LEMON: 0 };
      state.themeVoters = {};
      activeLabel.textContent = '🎨 ' + vote + ' paper wins! Slips print ' + vote.toLowerCase() +
        ' for ' + Math.round(SETTINGS.themeDurationMs / 1000) + 's!';
      TikLive.audio.fanfare();
      clearTimeout(themeTimer);
      themeTimer = setTimeout(function () { state.theme = ''; state.themeUntil = 0; updateDepthStrip(); },
        SETTINGS.themeDurationMs);
    }
    updateDepthStrip();
    return;
  }
  // DEPTH: RUSH bumps your own queued slip to the front
  if (cmd === 'RUSH') {
    var idx = -1;
    for (var i = state.queue.length - 1; i >= 0; i--) {
      if (state.queue[i].viewer.name === ev.viewer.name) { idx = i; break; }
    }
    var cooling = state.rushAt[ev.viewer.name] && now - state.rushAt[ev.viewer.name] < SETTINGS.rushCooldownMs;
    if (idx > 0 && !cooling) {
      state.queue.unshift(state.queue.splice(idx, 1)[0]);
      state.rushes++;
      state.lastRusher = ev.viewer.name;
      state.rushAt[ev.viewer.name] = now;
      TikLive.audio.pop();
      updateDepthStrip();
    } else state.rushRejected++;
    return;
  }
  if (!spamOk(ev.viewer, ev.text)) return; // duplicate spam collapses to one print
  var job = { kind: 'comment', kindLabel: '💬 Comment', viewer: ev.viewer, text: ev.text || '(no text)' };
  // DEPTH: word of the moment — slip containing it earns the bonus stamp, word rotates
  var word = depthWord();
  if (now >= state.wordReadyAt && new RegExp('\\b' + word + '\\b', 'i').test(raw)) {
    job.stamp = '⭐ WORD BONUS: ' + word;
    state.wordHits++;
    state.lastWordFinder = ev.viewer.name;
    state.wordIdx++;
    state.wordReadyAt = now + SETTINGS.wordCooldownMs;
    TikLive.audio.chaChing();
  }
  enqueue(job);
  updateDepthStrip();
});
TikLive.on('gift', function (ev) {
  state.events++;
  var tier = ev.tier || TikLive.tier(ev.coins);
  var job = { kind: 'gift', viewer: ev.viewer, priority: true, // DEPTH: gifts jump the queue
    text: 'sent a gift (' + TikLive.fmtNum(ev.coins) + ' coins)' };
  if (tier === 'small') { job.kindLabel = '🎁 Gift'; }
  else if (tier === 'medium') { job.kindLabel = '🎁✨ Gift — gold'; job.cls = 'gold'; }
  else { job.kindLabel = '🎁🌟 BIG GIFT — POSTER'; job.cls = 'poster'; job.tier = 'large'; }
  enqueue(job);
});
TikLive.on('follow', function (ev) {
  state.events++;
  enqueue({ kind: 'follow', kindLabel: '💚 New follower', viewer: ev.viewer, text: 'welcome to the LIVE!', cls: 'follow' });
});
TikLive.on('like', function (ev) {
  state.events++;
  addLikes(ev.viewer, Math.max(0, Math.floor(ev.count || 1)));
});
TikLive.on('share', function (ev) {
  state.events++;
  enqueue({ kind: 'share', kindLabel: '🔁 Shared', viewer: ev.viewer, text: 'shared the LIVE!', cls: 'share', stamp: 'SHARED!' });
});
TikLive.on('join', function (ev) {
  state.events++;
  var now = Date.now();
  if (now - state.joinMinuteStart >= 60000) { state.joinMinuteStart = now; state.joinsThisMinute = 0; }
  if (state.joinsThisMinute >= SETTINGS.joinsPerMinute) return; // rest counted silently
  state.joinsThisMinute++;
  enqueue({ kind: 'join', kindLabel: '👋 Welcome', viewer: ev.viewer, text: 'just joined the LIVE!', cls: 'join' });
});

window.__tikliveDemoSequence = [
  { event: { type: 'join', viewer: { name: 'Ava', photoUrl: '' } }, delayMs: 150 },
  { event: { type: 'comment', viewer: { name: 'Ava', photoUrl: '' }, text: 'print this!' }, delayMs: 150 },
  { event: { type: 'comment', viewer: { name: 'Liam', photoUrl: '' }, text: 'hello printer' }, delayMs: 150 },
  { event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 120 }, delayMs: 200 },
  { event: { type: 'gift', viewer: { name: 'Noah', photoUrl: '' }, coins: 10 }, delayMs: 200 },
  { event: { type: 'gift', viewer: { name: 'Zoe', photoUrl: '' }, coins: 199 }, delayMs: 200 },
  { event: { type: 'gift', viewer: { name: 'Ethan', photoUrl: '' }, coins: 999 }, delayMs: 200 },
  { event: { type: 'follow', viewer: { name: 'Omar', photoUrl: '' } }, delayMs: 150 },
  { event: { type: 'share', viewer: { name: 'Luna', photoUrl: '' } }, delayMs: 150 }
];

TikLive.registerGame(GAME_ID, {
  settings: SETTINGS,
  getState: function () {
    return {
      prints: state.prints, sessionTotal: state.sessionTotal, pile: state.pile,
      milestones: state.milestones, queued: state.queue.length,
      pinboard: state.recent.length, events: state.events,
      // DEPTH 006
      doubleStamps: Date.now() < stampEnd,
      jammed: state.jammed, jamPrinter: state.jamPrinter, jamProgress: state.jamProgress,
      jamNeeded: SETTINGS.jamTapsNeeded, jams: state.jams, jamFixes: state.jamFixes,
      lastFixer: state.lastFixer, nextJamAt: state.nextJamAt,
      theme: state.theme, themeInSec: state.theme ? Math.max(0, Math.ceil((state.themeUntil - Date.now()) / 1000)) : 0,
      themeVotes: Object.assign({}, state.themeVotes), themeLeader: themeLeader(),
      themesWon: state.themesWon, themeVotesRejected: state.themeVotesRejected,
      word: depthWord(), wordHits: state.wordHits, lastWordFinder: state.lastWordFinder,
      loyaltyGold: state.loyaltyGold, loyaltyStamps: Object.assign({}, state.loyalty),
      topLoyal: state.topLoyalName ? { name: state.topLoyalName, stamps: state.topLoyalStamps } : null,
      lastLoyaltyTitle: state.lastLoyaltyTitle,
      rushes: state.rushes, lastRusher: state.lastRusher, rushRejected: state.rushRejected,
      giftJumps: state.giftJumps,
      queueNames: state.queue.map(function (j) { return j.viewer.name; }),
      lastPrintedName: state.lastPrintedName, lastPrintedKind: state.lastPrintedKind,
      lastPrintedCls: state.lastPrintedCls, lastPrintedStamp: state.lastPrintedStamp,
      recentPrintNames: state.recentPrintNames.slice()
    };
  },
  reset: function () {
    stampEnd = 0;
  if (typeof TikLive !== 'undefined' && typeof TikLive.goalTarget === 'function') SETTINGS.milestoneInterval = TikLive.goalTarget(100); // pass14: host goal target (config 0 = default milestoneInterval)
    state.prints = 0; state.sessionTotal = 0; state.pile = 0; state.milestones = 0;
    state.queue = []; state.recent = []; state.events = 0;
    state.likeTop.clear(); state.likeBatchCount = 0;
    state.spamSeen = {}; state.lastMinutePrints = [];
    // DEPTH 006 reset
    state.jammed = false; state.jamPrinter = 0; state.jamProgress = 0; state.jams = 0;
    state.jamFixes = 0; state.lastFixer = ''; state.nextJamAt = SETTINGS.jamFirstAt;
    state.lastJamAtPrint = 0; state.tapAt = {};
    state.theme = ''; state.themeUntil = 0;
    state.themeVotes = { PINK: 0, MINT: 0, SKY: 0, LEMON: 0 }; state.themeVoters = {};
    state.themesWon = 0; state.themeVotesRejected = 0;
    state.wordIdx = 0; state.wordHits = 0; state.lastWordFinder = ''; state.wordReadyAt = 0;
    state.loyalty = {}; state.loyaltyGold = 0; state.topLoyalName = '';
    state.topLoyalStamps = 0; state.lastLoyaltyTitle = '';
    state.rushes = 0; state.lastRusher = ''; state.rushRejected = 0; state.rushAt = {};
    state.giftJumps = 0;
    state.lastPrintedName = ''; state.lastPrintedKind = ''; state.lastPrintedCls = '';
    state.lastPrintedStamp = ''; state.recentPrintNames = [];
    clearTimeout(jamTimer); jamTimer = null;
    clearTimeout(themeTimer); themeTimer = null;
    printerEls.forEach(function (pr) { pr.classList.remove('jammed'); });
    clearTimeout(pumpTimer); pumpTimer = null;
    clearTimeout(posterTimer); posterTimer = null;
    clearTimeout(celebrationTimer);
    celebrationEl.classList.add('hidden');
    activeSlip.classList.remove('featured-poster');
    printerAnimations.forEach(function (animation) { animation.cancel(); });
    pinboardEl.innerHTML = ''; activeSlip.innerHTML = '';
    var confettiBox = document.getElementById('confetti');
    if (confettiBox) confettiBox.innerHTML = '';
    printerEls.forEach(function (pr) {
      pr.classList.remove('busy');
      pr.querySelectorAll('.print-floater').forEach(function (f) { f.remove(); });
      var disp = pr.querySelector('.p-display');
      if (disp && disp.dataset.ready) disp.textContent = disp.dataset.ready;
    });
    activeLabel.textContent = '🖨️ Do anything — it gets printed!';
    updateHud();
  }
});

if (SETTINGS.muted) TikLive.audio.setMuted(true);
setInterval(updateHud, 1000);
updateHud();

/* ==== PASS2-JUICE (presentation only; mechanics untouched) ==== */
(function () {
  'use strict';
  var CFG = {
  heroTop: 1002, shape: 'paper', physics: 'flutter', likeY: 640,
  colors: ['#f9a8d4','#93c5fd','#86efac','#fde047','#ffffff'],
  mascot: null, reactSel: '#printer-row', muteBtn: true,
  teach: ['Comment = YOUR slip prints live!','Medium gift = GOLD slip!','Big gift = giant POSTER print!','100 likes = tally slip!'],
  target: function(){ return {x:540,y:760}; },
  label: function(ev){
    if (ev.type==='gift') return ev.tier==='large'?'🖨️ POSTER PRINT!':ev.tier==='medium'?'✨ GOLD SLIP!':'🖨️ PRINTING…';
    if (ev.type==='follow') return '💚 NEW FOLLOWER SLIP!';
    if (ev.type==='share') return '📣 SHARED! STAMPED!';
    if (ev.type==='comment'){ var c=(ev.text||'').trim().toUpperCase().replace(/[!./\s]+$/,'').replace(/^VOTE\s+/,'');
      if (['PINK','MINT','SKY','LEMON','RUSH'].indexOf(c)>=0) return null;
      try{ if (window.__tiklive.state().jammed) return null; }catch(e){}
      return '💬 '+ev.viewer.name+' printed!'; }
    if (ev.type==='join') return '👋 WELCOME SLIP!';
    return null; },
  hero: function(s){ return null; }, // pass6: prints+milestone are the DOM header
  tension: function(s){ var m=(s.prints||0)%100;
    if (m>=90) return '📚 '+(100-m)+' PRINTS TO PILE COLLECTION!';
    if ((s.queued||0)>=5) return '🖨️ QUEUE x'+s.queued+' — PRINTERS ARE COOKING!';
    return null; },
  rank: null,
  watch: function(s,p){
    if ((s.milestones||0)>(p.milestones||0))
      return {celebrate:['📚 100 PRINTS COLLECTED!','Session total: '+(s.sessionTotal||0)+
        ' prints · '+(s.events||0)+' interactions. Keep them coming!']};
    return null; }
};
  var stage = document.getElementById('stage');
  if (!stage || !window.TikLive) return;
  function $(s){ return document.querySelector(s); }
  function clamp(v,a,b){ return v<a?a:v>b?b:v; }
  function rnd(a,b){ return a+Math.random()*(b-a); }
  function fmt(n){ return Math.round(n).toLocaleString('en-US'); }
  function state(){ try { return window.__tiklive.state()||{}; } catch(e){ return {}; } }

  /* ---------- DOM: hero pill, combo badge, rank toast, recap, flash, mute ---------- */
  var cv = document.createElement('canvas'); cv.width=1080; cv.height=1920; cv.className='p2-cv';
  stage.appendChild(cv);
  var ctx = cv.getContext('2d');
  var pill = document.createElement('div'); pill.className='p2-pill'; pill.style.top=CFG.heroTop+'px';
  pill.innerHTML='<span class="p2-pill-dot"></span><span class="p2-pill-txt"></span>';
  stage.appendChild(pill);
  var pillTxt = pill.querySelector('.p2-pill-txt');
  var comboEl = document.createElement('div'); comboEl.className='p2-combo'; comboEl.style.top=(CFG.heroTop+92)+'px';
  comboEl.innerHTML='<div class="p2-combo-n"></div><div class="p2-combo-bar"><i></i></div>';
  stage.appendChild(comboEl);
  var toast = document.createElement('div'); toast.className='p2-toast'; toast.style.top=(CFG.heroTop+92)+'px';
  stage.appendChild(toast);
  var recap = document.createElement('div'); recap.className='p2-recap'; recap.hidden=true;
  stage.appendChild(recap);
  var flash = document.createElement('div'); flash.className='p2-flash'; stage.appendChild(flash);
  if (CFG.muteBtn) {
    var mb=document.createElement('button'); mb.className='p2-mute'; mb.type='button';
    mb.textContent = TikLive.audio.isMuted() ? '🔇' : '🔊'; mb.title='Sound on/off';
    mb.addEventListener('click',function(){ TikLive.audio.setMuted(!TikLive.audio.isMuted());
      mb.textContent=TikLive.audio.isMuted()?'🔇':'🔊'; if(!TikLive.audio.isMuted()) TikLive.audio.pop(); });
    stage.appendChild(mb);
  }

  /* ---------- particles / floaters / windup rings ---------- */
  var parts=[], floats=[], rings=[], ambient=[];
  var PHYS = CFG.physics; // gravity|flutter|bounce|magnet|rise
  for (var i=0;i<20;i++) ambient.push({x:rnd(0,1080),y:rnd(CFG.heroTop,CFG.heroTop+980),s:rnd(4,13),v:rnd(8,26),
    ph:rnd(0,6.28),far:i<13,col:CFG.colors[i%CFG.colors.length]});
  function burst(x,y,n,power,shape){
    for (var i=0;i<n && parts.length<340;i++){
      var a=rnd(0,6.283), sp=rnd(power*0.25,power);
      parts.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-power*0.35,s:rnd(5,14),
        rot:rnd(0,6.28),vr:rnd(-6,6),life:rnd(0.7,1.5),age:0,ph:rnd(0,6.28),
        col:CFG.colors[(Math.random()*CFG.colors.length)|0],shape:shape||CFG.shape});
    }
  }
  function confettiRain(n){
    for (var i=0;i<n;i++) parts.push({x:rnd(0,1080),y:rnd(-420,-20),vx:rnd(-40,40),vy:rnd(60,220),
      s:rnd(8,18),rot:rnd(0,6.28),vr:rnd(-8,8),life:rnd(2.2,3.6),age:0,ph:rnd(0,6.28),
      col:CFG.colors[(Math.random()*CFG.colors.length)|0],shape:'confetti',rain:true});
  }
  function floatText(x,y,text,col,size){
    for (var di=0;di<floats.length;di++) if ((floats[di]._tlBase||floats[di].text)===text){floats[di].age=0;window._tlBumpFloat(floats[di],text);return;} // pass6: no identical float stack
    floats.push({x:clamp(x,300,780),y:(function(){var cand=[y,y-115,y+115,y-230,y+230];for(var ci=0;ci<cand.length;ci++){var ok=true;for(var li=0;li<floats.length;li++){var f=floats[li];var fy=f.y-f.age/f.life*150;if(Math.abs(fy-cand[ci])<105){ok=false;break;}}if(ok)return cand[ci];}return cand[3];})() /*pass8 lane v2*/ /*pass8 lane*/,text:text,col:col||'#fff',size:Math.round((size||46)*(text.length>16?0.78:1)),age:0,life:1.45}); // pass7 lanes
    if(!window._tlClaimFloat(floats[floats.length-1],null,1450,150)){floats.pop();return;}
    if (floats.length>3) window._tlReleaseFloat(floats.shift());
  }
  function drawShape(p,alpha){
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot); ctx.globalAlpha=alpha;
    ctx.fillStyle=p.col; ctx.strokeStyle=p.col; var s=p.s;
    ctx.beginPath();
    if (p.shape==='star'){ for(var k=0;k<10;k++){var r=k%2?s*0.45:s,a=k*Math.PI/5-Math.PI/2;
        k?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);} ctx.closePath(); ctx.fill(); }
    else if (p.shape==='coin'){ ctx.ellipse(0,0,s*Math.abs(Math.cos(p.rot*2))*0.9+2,s,0,0,6.29); ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(-s*0.3,-s*0.35,s*0.22,s*0.34,0,0,6.29); ctx.fill(); }
    else if (p.shape==='bill'||p.shape==='paper'||p.shape==='confetti'||p.shape==='flag'){
      ctx.fillRect(-s,-s*0.58,s*2,s*1.16);
      if(p.shape==='bill'){ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.arc(0,0,s*0.34,0,6.29);ctx.fill();}
      if(p.shape==='paper'){ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(-s*0.7,-s*0.3,s*1.4,3);ctx.fillRect(-s*0.7,0,s*1.1,3);} }
    else if (p.shape==='leaf'){ ctx.moveTo(-s,s*0.5); ctx.quadraticCurveTo(-s,-s,s*1.3,-s*0.5);
      ctx.quadraticCurveTo(s*0.8,s*1.1,-s,s*0.5); ctx.fill(); }
    else if (p.shape==='heart'){ ctx.moveTo(0,s*0.9); ctx.bezierCurveTo(-2.2*s,-s*0.6,-s*0.6,-1.7*s,0,-s*0.65);
      ctx.bezierCurveTo(s*0.6,-1.7*s,2.2*s,-s*0.6,0,s*0.9); ctx.fill(); }
    else if (p.shape==='streak'){ ctx.ellipse(0,0,s*2.6,s*0.34,0,0,6.29); ctx.fill(); }
    else { ctx.arc(0,0,s,0,6.29); ctx.fill(); // ball / bubble / dot
      ctx.fillStyle='rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-s*0.34,-s*0.36,s*0.28,0,6.29); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- reactor mascot: expressions, look-at, idle variety, squash ---------- */
  var M = CFG.mascot; // {x,y,r,body,accent,kind,label} or null
  var mood='idle', moodUntil=0, lookX=0, lookY=0, lookTX=0, lookTY=0, squash=0, squashV=0;
  var nextIdleAct=Date.now()+rnd(3500,7000), idleAct='', idleActUntil=0;
  function setMood(m,ms){ mood=m; moodUntil=Date.now()+(ms||1400); }
  function drawMascot(now){
    if (!M) return;
    var t=now/1000, bob=Math.sin(t*2.1)*5;
    if (now>moodUntil && mood!=='idle') mood='idle';
    if (mood==='idle' && now>nextIdleAct){ idleAct=['yawn','lookL','lookR','hop','spin'][(Math.random()*5)|0];
      idleActUntil=now+1100; nextIdleAct=now+rnd(4000,8000); }
    var acting = mood==='idle' && now<idleActUntil;
    if (acting && idleAct==='hop') bob-=Math.abs(Math.sin((idleActUntil-now)/1100*Math.PI))*26;
    lookX+=(lookTX-lookX)*0.08; lookY+=(lookTY-lookY)*0.08;
    if (acting && idleAct==='lookL'){lookTX=-1;lookTY=0;} else if (acting && idleAct==='lookR'){lookTX=1;lookTY=0;}
    else if (now-lastEventAt>2600){ lookTX=Math.sin(t*0.5)*0.7; lookTY=Math.cos(t*0.37)*0.4; }
    squashV += (-squash*0.22 - squashV*0.16); squash += squashV; // spring follow-through
    var sy=1+squash, sx=1-squash*0.62, r=M.r;
    ctx.save(); ctx.translate(M.x,M.y+bob); ctx.scale(sx,sy);
    if (acting && idleAct==='spin') ctx.rotate(Math.sin((idleActUntil-now)/1100*Math.PI)*0.35);
    if (mood==='dizzy') ctx.rotate(Math.sin(t*14)*0.09);
    ctx.fillStyle='rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0,r*1.04,r*0.86,r*0.2,0,0,6.29); ctx.fill();
    // body
    ctx.fillStyle=M.body; ctx.strokeStyle='rgba(0,0,0,.35)'; ctx.lineWidth=4;
    ctx.beginPath();
    if (M.kind==='phone'||M.kind==='printer') { var w=r*1.35,h=r*1.7;
      ctx.roundRect(-w/2,-h/2,w,h,r*0.32); ctx.fill(); ctx.stroke();
      ctx.fillStyle='rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect(-w/2+9,-h/2+14,w-18,h-44,r*0.22); ctx.fill();
    } else { ctx.arc(0,0,r,0,6.29); ctx.fill(); ctx.stroke();
      ctx.fillStyle='rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(0,r*0.18,r*0.68,r*0.6,0,0,6.29); ctx.fill(); }
    // themed accessory
    ctx.fillStyle=M.accent; ctx.strokeStyle=M.accent;
    if (M.kind==='headband'){ ctx.fillRect(-r,-r*0.78,r*2,r*0.34);
      ctx.beginPath(); ctx.moveTo(r*0.8,-r*0.62); ctx.lineTo(r*1.35,-r*0.3); ctx.lineTo(r*0.85,-r*0.28); ctx.fill(); }
    else if (M.kind==='helmet'){ ctx.beginPath(); ctx.arc(0,-r*0.18,r*1.02,Math.PI,0); ctx.fill();
      ctx.fillRect(-r*1.05,-r*0.24,r*2.1,r*0.18); }
    else if (M.kind==='ears'){ [-0.62,0.62].forEach(function(e){ ctx.beginPath();
      ctx.moveTo(e*r-r*0.3,-r*0.72); ctx.lineTo(e*r,-r*1.42); ctx.lineTo(e*r+r*0.34,-r*0.66); ctx.closePath(); ctx.fill(); }); }
    else if (M.kind==='magnet'){ ctx.lineWidth=r*0.34; ctx.beginPath(); ctx.arc(0,-r*0.72,r*0.52,Math.PI,0); ctx.stroke();
      ctx.fillStyle='#e5e7eb'; ctx.fillRect(-r*0.69,-r*0.78,r*0.34,r*0.4); ctx.fillRect(r*0.35,-r*0.78,r*0.34,r*0.4); }
    else if (M.kind==='hat'){ ctx.beginPath(); ctx.ellipse(0,-r*0.74,r*1.05,r*0.26,0,0,6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(0,-r*0.78,r*0.62,Math.PI,0); ctx.fill(); }
    else if (M.kind==='cap'){ ctx.beginPath(); ctx.arc(0,-r*0.5,r*0.95,Math.PI,0); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r*0.75,-r*0.52,r*0.62,r*0.16,0,0,6.29); ctx.fill(); }
    else if (M.kind==='antenna'){ ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(0,-r*0.95); ctx.lineTo(0,-r*1.4); ctx.stroke();
      ctx.beginPath(); ctx.arc(0,-r*1.48,r*0.18,0,6.29); ctx.fill(); }
    // eyes (look-at + expression)
    var blink = (now%3400)<130, ey=-r*0.08, ex=r*0.34, px=lookX*r*0.13, py=lookY*r*0.1;
    ctx.strokeStyle='#1f2430'; ctx.fillStyle='#1f2430'; ctx.lineWidth=6; ctx.lineCap='round';
    [-ex,ex].forEach(function(cx){
      if (mood==='dizzy'){ ctx.beginPath();
        ctx.moveTo(cx-r*0.13,ey-r*0.13); ctx.lineTo(cx+r*0.13,ey+r*0.13);
        ctx.moveTo(cx+r*0.13,ey-r*0.13); ctx.lineTo(cx-r*0.13,ey+r*0.13); ctx.stroke(); }
      else if (mood==='excited'||mood==='happy'||blink||(acting&&idleAct==='yawn')){
        ctx.beginPath(); ctx.arc(cx,ey+r*0.05,r*0.15,Math.PI*1.08,Math.PI*1.92); ctx.stroke(); }
      else if (mood==='tense'||mood==='sad'){ ctx.beginPath(); ctx.arc(cx+px,ey+py,r*0.11,0,6.29); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx-r*0.16,ey-r*0.3); ctx.lineTo(cx+r*0.16,ey-r*0.18); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(cx+px,ey+py,mood==='shocked'?r*0.17:r*0.125,0,6.29); ctx.fill();
        ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(cx+px-r*0.04,ey+py-r*0.05,r*0.04,0,6.29); ctx.fill(); ctx.fillStyle='#1f2430'; }
    });
    // mouth
    ctx.beginPath();
    if (mood==='excited'||mood==='shocked'){ ctx.fillStyle='#7c2d12';
      ctx.ellipse(0,r*0.42,r*(mood==='shocked'?0.17:0.26),r*(mood==='shocked'?0.24:0.2),0,0,6.29); ctx.fill(); }
    else if (acting&&idleAct==='yawn'){ ctx.fillStyle='#7c2d12';
      ctx.ellipse(0,r*0.4,r*0.2,r*0.26,0,0,6.29); ctx.fill(); }
    else if (mood==='sad'||mood==='tense'){ ctx.arc(0,r*0.66,r*0.24,Math.PI*1.18,Math.PI*1.82); ctx.stroke(); }
    else if (mood==='dizzy'){ ctx.moveTo(-r*0.2,r*0.46);
      ctx.quadraticCurveTo(-r*0.07,r*0.32,0,r*0.46); ctx.quadraticCurveTo(r*0.07,r*0.6,r*0.2,r*0.46); ctx.stroke(); }
    else { ctx.arc(0,r*0.26,r*0.3,Math.PI*0.15,Math.PI*0.85); ctx.stroke(); }
    // cheeks
    ctx.fillStyle='rgba(244,114,182,.5)';
    [-r*0.58,r*0.58].forEach(function(cx){ ctx.beginPath(); ctx.ellipse(cx,r*0.3,r*0.15,r*0.09,0,0,6.29); ctx.fill(); });
    ctx.restore();
    if (M.label){ ctx.save(); ctx.font='800 29px system-ui,sans-serif'; ctx.textAlign='center';
      ctx.lineWidth=5; ctx.strokeStyle='rgba(0,0,0,.55)'; ctx.fillStyle='#fff';
      ctx.strokeText(M.label,M.x,M.y+r*1.32); ctx.fillText(M.label,M.x,M.y+r*1.32); ctx.restore(); }
  }

  /* ---------- shake / hit-stop / parallax sway (translate+scale props compose w/ stage fit) ---------- */
  var shakeAmp=0, hitStopUntil=0;
  function shake(a){ shakeAmp=Math.max(shakeAmp,a); }
  var reactEl = CFG.reactSel ? $(CFG.reactSel) : null;

  /* ---------- combo ---------- */
  var combo=0, comboUntil=0, lastEventAt=Date.now(), teachIdx=0;
  function bumpCombo(now){
    combo = now<comboUntil ? combo+1 : 1; comboUntil=now+4000;
    if (combo>=3){ comboEl.classList.add('on');
      comboEl.querySelector('.p2-combo-n').textContent='🔥 COMBO x'+combo;
      comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop'); }
  }

  /* ---------- events: anticipation -> burst -> float; tiered SFX layer ---------- */
  var likeFloatAt=0;
  TikLive.on('*', function(ev){
    try{
      var now=Date.now(); lastEventAt=now;
      var pt = CFG.target(ev) || {x:540,y:820};
      lookTX=clamp((pt.x-540)/540,-1,1); lookTY=clamp((pt.y-960)/960,-1,1);
      var label = CFG.label(ev), dizzy = CFG.dizzy && CFG.dizzy(ev);
      if (ev.type==='like'){
        burst(rnd(180,900),CFG.likeY||1500,Math.min(9,3+(ev.count||1)/12),140,'heart');
        if (label && now-likeFloatAt>1600){ likeFloatAt=now; floatText(pt.x,pt.y-90,label,'#fda4af',38); }
        if (mood==='idle') setMood('happy',700);
        return;
      }
      bumpCombo(now);
      if (ev.type==='gift'){
        var tier=ev.tier||TikLive.tier(ev.coins);
        var wind = tier==='large'?330:tier==='medium'?230:150;      // anticipation
        rings.push({x:pt.x,y:pt.y,age:0,life:wind/1000,tier:tier});
        squashV -= tier==='large'?0.16:0.09;                        // inhale squash
        setMood(dizzy?'tense':'shocked',wind+500);
        setTimeout(function(){
          var n=tier==='large'?42:tier==='medium'?26:13, pw=tier==='large'?520:tier==='medium'?400:290;
          burst(pt.x,pt.y,n,pw); squashV += tier==='large'?0.2:0.12; // follow-through stretch
          shake(tier==='large'?17:tier==='medium'?8:3);
          if (tier==='large'){ hitStopUntil=Date.now()+70;
            flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
            if (reactEl){ reactEl.style.scale='1.015 0.985';
              setTimeout(function(){ reactEl.style.scale=''; },160); }
            TikLive.audio.thud(); }
          if (combo>=3) TikLive.audio.beep(Math.min(1180,520+combo*55),110); // rising combo pitch
          setMood(dizzy?'dizzy':tier==='large'?'excited':'happy',1500);
          if (label) floatText(pt.x,pt.y-120,label,
            tier==='large'?'#fde047':tier==='medium'?'#fbbf24':'#ffffff',
            tier==='large'?62:tier==='medium'?52:44);
        },wind);
      } else {
        burst(pt.x,pt.y,ev.type==='follow'||ev.type==='share'?18:9,300);
        squashV+=0.1; setMood(dizzy?'dizzy':'happy',1200);
        if (label) floatText(pt.x,pt.y-110,label,'#ffffff',44);
      }
    }catch(e){ /* juice must never break the game */ }
  });

  /* ---------- hero pill: count-up value, tension callouts, attract teaching ---------- */
  var heroVal=null, heroTarget=null, pillMode='', tensionKey='';
  function setPill(text,mode){ pill.style.opacity="1";
    if (pillTxt.textContent!==text) pillTxt.textContent=text;
    if (pillMode!==mode){ pillMode=mode; pill.className='p2-pill'+(mode?' '+mode:''); }
  }
  var prevState=null, prevRank={}, rankToastAt=0, recapUntil=0;
  function showToast(text){
    toast.textContent=text; toast.classList.remove('go'); void toast.offsetWidth; toast.classList.add('go');
  }
  function celebrate(title,sub){
    confettiRain(150); shake(10); setMood('excited',3200); squashV+=0.22;
    recap.innerHTML='<div class="p2-recap-t">'+title+'</div><div class="p2-recap-s">'+sub+'</div>';
    recap.hidden=false; recap.classList.remove('go'); void recap.offsetWidth; recap.classList.add('go');
    recapUntil=Date.now()+6500;
  }
  setInterval(function(){
    try{
      var now=Date.now(), s=state();
      if (recapUntil && now>recapUntil){ recap.hidden=true; recapUntil=0; }
      if (combo>=3 && now>comboUntil){
        if (combo>=5) floatText(540,CFG.heroTop+210,'COMBO x'+combo+' ENDED','#fca5a5',40);
        combo=0; comboEl.classList.remove('on');
      } else if (combo>=3) {
        comboEl.querySelector('.p2-combo-bar i').style.width=
          clamp((comboUntil-now)/4000*100,0,100)+'%';
      }
      // per-game watch: milestones / end celebration / recap
      if (prevState && CFG.watch){ var w=CFG.watch(s,prevState);
        if (w){ if (w.toast) showToast(w.toast);
          if (w.celebrate) celebrate(w.celebrate[0],w.celebrate[1]);
          if (w.mood) setMood(w.mood,1800); } }
      // rank-change animation (toast slide + pop)
      if (CFG.rank && now-rankToastAt>4500){
        var rows=(CFG.rank(s)||[]).filter(function(r){return r.value>0;})
          .sort(function(a,b){return b.value-a.value;});
        for (var i=0;i<rows.length;i++){
          var was=prevRank[rows[i].id];
          if (was!==undefined && was>i && i<3){
            showToast('▲ '+rows[i].label+' takes #'+(i+1)+'!');
            burst(240,CFG.heroTop+150,22,340,'star'); rankToastAt=now; break;
          }
        }
        prevRank={}; rows.forEach(function(r,i){ prevRank[r.id]=i; });
      }
      // pill content priority: tension > attract teaching > hero stat
      var ten = CFG.tension ? CFG.tension(s) : null;
      if (ten){
        if (ten!==tensionKey){ tensionKey=ten; TikLive.audio.beep(196,180); setMood('tense',1600); }
        setPill(ten,'tense');
      } else if (now-lastEventAt>12000){
        tensionKey='';
        var line=CFG.teach[teachIdx%CFG.teach.length];
        if (now%3500<260) teachIdx++;
        setPill('👉 '+line,'teach');
      } else {
        tensionKey='';
        var h=CFG.hero(s);
        if (h && typeof h.value==='number'){
          heroTarget=h.value;
          if (heroVal===null) heroVal=h.value;
          heroVal += (heroTarget-heroVal)*0.55;                    // count-up tween
          if (Math.abs(heroTarget-heroVal)<0.6) heroVal=heroTarget;
          setPill(h.text.replace('{v}',fmt(heroVal)),'');
        } else if (h) setPill(h.text,''); else pill.style.opacity='0'; // pass6: no duplicate hero stat
      }
      prevState=s;
    }catch(e){ /* presentation only */ }
  },240);

  /* ---------- main loop: ambient parallax, physics, floaters, rings, mascot ---------- */
  var lastT=performance.now();
  function frame(now){
    requestAnimationFrame(frame);
    var dt=Math.min(0.05,(now-lastT)/1000); lastT=now;
    ctx.clearRect(0,0,1080,1920);
    var t=now/1000;
    // ambient: two depth layers drifting opposite = parallax depth
    ambient.forEach(function(p){
      p.y += (CFG.ambientDir||1)*p.v*dt*(p.far?0.45:1);
      p.x += Math.sin(t*0.7+p.ph)*(p.far?7:16)*dt;
      if (p.y>CFG.heroTop+1010){p.y=CFG.heroTop-30;p.x=rnd(0,1080);} if (p.y<CFG.heroTop-60){p.y=CFG.heroTop+980;p.x=rnd(0,1080);}
      drawShape({x:p.x,y:p.y,s:p.far?p.s*0.55:p.s,rot:p.ph+t*0.4,col:p.col,shape:CFG.shape},
        p.far?0.09:0.17);
    });
    var frozen = Date.now()<hitStopUntil;
    if (!frozen){
      parts=parts.filter(function(p){
        p.age+=dt; if (p.age>p.life||p.y>1980) return false;
        if (p.rain||PHYS==='flutter'){ p.vy+=260*dt; p.vx+=Math.sin(t*6+p.ph)*340*dt; p.vy*=0.985; }
        else if (PHYS==='magnet'&&!p.rain){ var dx=CFG.magnet.x-p.x,dy=CFG.magnet.y-p.y,
          d=Math.max(60,Math.hypot(dx,dy)); p.vx+=dx/d*1500*dt; p.vy+=dy/d*1500*dt; p.vx*=0.94; p.vy*=0.94;
          if (d<70) return false; }
        else if (PHYS==='rise'){ p.vy-=420*dt; p.vx*=0.96; p.vy*=0.97; }
        else { p.vy+=980*dt; p.vx*=0.99; }
        p.x+=p.vx*dt; p.y+=p.vy*dt; p.rot+=p.vr*dt;
        if (PHYS==='bounce'&&p.y>CFG.floorY&&p.vy>0){ p.y=CFG.floorY; p.vy*=-0.55; p.vx*=0.8; }
        return true;
      });
      floats=floats.filter(function(f){ f.age+=dt; return f.age<f.life; });
      rings=rings.filter(function(r){ r.age+=dt; return r.age<r.life; });
    }
    parts.forEach(function(p){ drawShape(p,clamp(1-p.age/p.life,0,1)); });
    rings.forEach(function(r){ // anticipation ring collapses onto target
      var k=r.age/r.life, rad=(1-k)*(r.tier==='large'?190:130)+26;
      ctx.save(); ctx.globalAlpha=0.25+k*0.65; ctx.lineWidth=5+k*7;
      ctx.strokeStyle=r.tier==='large'?'#fde047':'#ffffff';
      ctx.beginPath(); ctx.arc(r.x,r.y,rad,0,6.29); ctx.stroke(); ctx.restore();
    });
    floats.forEach(function(f){
      var k=f.age/f.life, pop=f.age<0.22?0.6+ (f.age/0.22)*0.55 : 1.15-Math.min(0.15,(f.age-0.22)*0.5);
      ctx.save(); ctx.globalAlpha=(k>0.7?1-(k-0.7)/0.3:1)*window._tlFade();
      ctx.translate(f.x,f.y-k*150); ctx.scale(pop,pop);
      ctx.font='900 '+f.size+'px system-ui,sans-serif'; ctx.textAlign='center';
      ctx.lineWidth=9; ctx.strokeStyle='rgba(0,0,0,.6)'; ctx.strokeText(f.text,0,0);
      ctx.fillStyle=f.col; ctx.fillText(f.text,0,0); ctx.restore();
    });
    drawMascot(Date.now());
    // shake decay + slow parallax sway on the whole stage
    shakeAmp*=0.86; if (shakeAmp<0.2) shakeAmp=0;
    var sx2=Math.sin(t*0.45)*3+(shakeAmp?rnd(-shakeAmp,shakeAmp):0);
    var sy2=Math.cos(t*0.38)*2+(shakeAmp?rnd(-shakeAmp,shakeAmp)*0.7:0);
    stage.style.translate=sx2.toFixed(1)+'px '+sy2.toFixed(1)+'px';
  }
  requestAnimationFrame(frame);
})();


/* PASS-21 scene dressing (draw only): themed foreground band below the
   prompt zone; horizon overlaps scene foot as foreground, signage/characters below prompt (stage y>=1400) — ground texture, props, signage, ambient
   characters in-scene; mascot corner kept low, prompt/legend/ceremony
   paint above (z-index 5, below prompt band 24 / mascot 70 / ceremony 10). No mechanics/scoring/defaults touched. */
(function () {
  'use strict';
  function draw(t) {
  // back wall: corkboard + sticky notes + shelf
  R(330,1440,720,215,14,'#b57f4c'); R(346,1456,688,183,10,'#d9a05b');
  var cols=['#fda4af','#93c5fd','#86efac','#fde68a','#fbcfe8'];
  for(var i=0;i<14;i++){var nx=370+(i%7)*96,ny=1472+Math.floor(i/7)*82;R(nx,ny,72,62,4,cols[i%5]);L(nx+10,ny+20,nx+58,ny+20,5,'rgba(90,60,35,.55)');L(nx+10,ny+36,nx+48,ny+36,5,'rgba(90,60,35,.4)');C(nx+36,ny+6,6,'#dc2626');}
  ground(1660,'#a8743c','#7c5230','rgba(255,243,226,.25)');
  for(var j=0;j<9;j++)L(0,1695+j*24,1080,1695+j*24,3,'rgba(63,45,30,.35)');
  sign(560,1662,330,58,'🖨️ PRINT SHOP','#fff7ed','#7c2d12');
  paperStack(400,1810,1); paperStack(965,1825,.85);
  inkBottle(520,1785,'#2563eb'); inkBottle(575,1795,'#db2777'); inkBottle(630,1785,'#16a34a');
  // rolling printer cart character
  var px=770+Math.sin(t*.7)*22; shadow(px,1832,95);
  R(px-85,1695,170,105,26,'#e0f2fe'); R(px-85,1695,170,34,16,'#38bdf8');
  R(px-52,1638+Math.sin(t*2)*3,104,66,6,'#ffffff'); L(px-36,1662,px+36,1662,6,'#94a3b8'); L(px-36,1680,px+22,1680,6,'#cbd5e1');
  C(px-34,1752,11,'#1e293b'); C(px+34,1752,11,'#1e293b'); E(px,1778,16,9,'#f472b6');
  C(px-52,1818,20,'#334155'); C(px+52,1818,20,'#334155'); C(px-52,1818,8,'#e2e8f0'); C(px+52,1818,8,'#e2e8f0');
  person(455,1828,.85,'#f2c49b','#f59e0b','#334155','#3f2d1e',t,'cap');
  scissors(660,1848);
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
