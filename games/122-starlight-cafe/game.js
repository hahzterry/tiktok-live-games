/* Starlight Café — Gigi Live!
   A VTuber-host café stage: Gigi (VRM avatar, vpuppr-style puppet rendered
   in-browser via three-vrm) reads chat aloud, takes SONG / DANCE / JOKE /
   FORTUNE / ORDER requests, and reacts to gifts by summoning her band —
   Mochi the cat barista, Bolt the robot DJ, Fern the frog drummer and
   Professor Hoot the fortune owl. Likes fill the star meter -> ENCORE
   dance party. Large gifts earn a numbered VIP fan card ceremony.
   Voice: AssemblyAI streaming STT (host mic) + TTS behind a token-minting
   backend (lib/voice.js); default $0 mock/sim + Web Speech fallback.
   ?sim=1 self-demos with sample chat, gifts and mock host transcripts. */
(function () {
  'use strict';

  var SETTINGS = {
    gameId: '122-starlight-cafe',
    keyword: 'SONG',
    legend: { small: 'Summon Mochi', medium: 'Band joins', large: 'VIP + party',
              likes: 'Star meter', keyword: 'SONG' },
    commentCooldownMs: 3500,
    readChatEveryMs: 9000,     // min gap between reading a free-chat line
    starPerLike: 0.35,
    starGoal: 100,
    encoreSec: 25,
    castLiveMs: 45000,         // summoned cast member stays on stage
    simEveryMs: 4200,
    queueMax: 6, queueGapMs: 5200, voteSec: 14, voteEverySongs: 3,
    duetSec: 24, comboWindowMs: 9000, banterEveryMs: 50000,
    tipGoals: [500, 1500, 4000, 10000]
  };

  var SONGS = ['Starlight Latte', 'Moonbeam Milkshake', 'Neon Noodle Waltz',
    'Glitter Espresso', 'Bubble Tea Boogie', 'Midnight Macaron',
    'Sparkle Soda Pop', 'Velvet Cappuccino', 'Rainbow Ristretto',
    'Comet Croissant', 'Aurora Affogato', 'Firefly Frappé',
    'Peppermint Planet', 'Sakura Soda Waltz', 'Golden Hour Groove',
    'Cinnamon Starship', 'Blueberry Comet Blues', 'Honey Moon Lullaby',
    'Electric Éclair', 'Vanilla Nebula', 'Matcha Meteor Shower',
    'Caramel Constellation', 'Strawberry Supernova', 'Midnight Mocha Mambo'];
  var GENRES = {
    jazz: ['Velvet Cappuccino', 'Blueberry Comet Blues', 'Midnight Mocha Mambo', 'Golden Hour Groove'],
    pop: ['Sparkle Soda Pop', 'Bubble Tea Boogie', 'Electric Éclair', 'Strawberry Supernova'],
    ballad: ['Honey Moon Lullaby', 'Vanilla Nebula', 'Moonbeam Milkshake', 'Sakura Soda Waltz'],
    dance: ['Neon Noodle Waltz', 'Matcha Meteor Shower', 'Peppermint Planet', 'Glitter Espresso'] };
  var JOKES = [
    'Why did the coffee file a police report? It got mugged!',
    'What do you call a sad strawberry? A blueberry!',
    'Why did the robot go on vacation? It needed to recharge its batteries!',
    'What does a cloud wear under its raincoat? Thunderwear!',
    'Why did the frog call his insurance? He had a jump in his premium!',
    'What do you call cheese that is not yours? Nacho cheese!',
    'Why did the owl get promoted? He was outstanding in his field — at night!',
    'How does a cat take its coffee? With a little purr-cream!'];
  var FORTUNES = [
    'The stars say: a snack you forgot about is waiting for you. Lucky!',
    'Professor Hoot sees a great hair day in your near future.',
    'Your lucky number today is seven. Seven snacks. That is the rule now.',
    'A friend will text you something funny within the hour. Prepare to snort.',
    'The moon whispers: dance first, worry later.',
    'You will find the perfect song at the perfect moment today.',
    'Hoot predicts: someone thinks you are cooler than you think you are.',
    'A small gift brings a big smile today. Maybe right here. Just saying.'];
  var ORDERS = ['Rainbow latte with extra sparkle', 'Moon milk tea, boba pearls shaped like stars',
    'Glitter espresso, double shot', 'Strawberry comet smoothie', 'Honey nebula hot chocolate',
    'Mint galaxy frappe', 'Caramel supernova sundae', 'Blueberry aurora lemonade'];
  var TITLES = ['Superstar Patron', 'Galaxy VIP', 'Encore Legend', 'Starlight Royalty',
    'Chief Sparkle Officer', 'Headliner Fan', 'Moonbeam Millionaire', 'Café Constellation'];
  var REACT = [
    [/love|beautiful|cute|pretty|amazing|wow|best/, 'Aww, you are making me blush! {name}, you are too sweet!', 'happy', 'cheer'],
    [/cat|kitty|mochi|meow/, 'Did someone say cat? Mochi, that is your cue!', 'happy', 'wave'],
    [/dance|party|music|song|sing/, 'Music to my ears, {name}! The café floor is yours!', 'happy', 'dance'],
    [/sad|tired|bad day|sick|lonely/, 'Hey {name}, rough day? Sit with us a while. Warm drink, warm hearts.', 'relaxed', 'bow'],
    [/hello|hi |hey|hii+|yo /, 'Hello hello, {name}! Welcome to Starlight Café!', 'happy', 'wave'],
    [/coffee|latte|tea|drink|hungry|food|cake/, 'Ooh, café talk! {name}, Mochi makes the best rainbow latte in the galaxy.', 'happy', 'point'],
    [/star|moon|galaxy|space|night/, 'Look up, {name}! The café ceiling is a whole galaxy tonight.', 'surprised', 'point'],
    [/funny|lol|lmao|haha/, 'Hehe, {name} gets it! Stick around, jokes are on the menu.', 'happy', 'cheer']
  ];

  var THEMES = [
    { id: 'starlight', label: '🌌 Starlight', sky: ['#2a1454', '#4a1042', '#701a45', '#1b1035'],
      curtain: ['#831843', '#9d174d'], accent: '#f59e0b', rim: 0xff7ad9, prop: 'stars' },
    { id: 'sakura', label: '🌸 Sakura', sky: ['#3b1230', '#6d214f', '#9d3a63', '#2a1030'],
      curtain: ['#9d174d', '#db2777'], accent: '#f9a8d4', rim: 0xffa8c5, prop: 'petals' },
    { id: 'neon', label: '🌃 Neon Tokyo', sky: ['#050816', '#101b4d', '#3b0764', '#020617'],
      curtain: ['#155e75', '#7e22ce'], accent: '#22d3ee', rim: 0x22d3ee, prop: 'neon' },
    { id: 'winter', label: '❄️ Winter Café', sky: ['#172554', '#1e3a5f', '#365f7d', '#0f1e38'],
      curtain: ['#7f1d1d', '#166534'], accent: '#bae6fd', rim: 0xbae6fd, prop: 'snow' },
    { id: 'golden', label: '👑 Golden Hour', sky: ['#451a03', '#7c2d12', '#9a3412', '#2a1203'],
      curtain: ['#92400e', '#b45309'], accent: '#facc15', rim: 0xfacc15, prop: 'stars' }
  ];
  var LYRICS = [
    'Starlight latte, sparkle in my cup, lift your hearts up',
    'Moonbeam milkshake, dancing through the night, stars shining bright',
    'Bubble tea boogie, bounce along with me, sweet café galaxy',
    'Glitter espresso, wake the sleepy moon, band play your tune',
    'Peppermint planet, twirl around the stars, café is ours',
    'Sakura soda, petals in the breeze, sing it with ease',
    'Golden hour groove, honey in the light, dancing all night',
    'Vanilla nebula, soft and slow and sweet, hearts skip a beat'];
  var BANTER = [
    ['MOCHI 🐱', 'Bolt, your bass just shook my latte art into a galaxy. Again.'],
    ['BOLT 🤖', 'BEEP. Latte art upgraded. You are welcome, Mochi.'],
    ['FERN 🐸', 'I practiced my drum solo on a croissant. It was flaky but funky.'],
    ['PROF. HOOT 🦉', 'The stars predict snacks. The stars are never wrong about snacks.'],
    ['MOCHI 🐱', 'Chat, tip jar is looking cute. Almost as cute as me. Almost.'],
    ['BOLT 🤖', 'Request queue status: sparkly. Dance floor status: ready.'],
    ['FERN 🐸', 'If we hit encore, I am doing the triple frog spin. Hold my drumsticks.'],
    ['PROF. HOOT 🦉', 'Hoot sees a regular in the audience. Hoot sees everything.']];
  var LUCKY = { color: ['rose pink', 'starlight gold', 'mint', 'galaxy violet', 'sky blue', 'peach'],
    item: ['a warm mug', 'a lucky spoon', 'a star sticker', 'a cozy scarf', 'a shiny coin', 'a song stuck in your head'] };
  var STORY = [
    [0, '📖 Chapter 1 · Doors Open', 'Welcome in, stars! Tonight we fill the café with songs!'],
    [6, '📖 Chapter 2 · Rush Hour', 'Rush hour! Orders flying, band warming up, chat on fire!'],
    [16, '📖 Chapter 3 · Star Moment', 'This is our star moment, café family. Make it sparkle!'],
    [30, '📖 Chapter 4 · Grand Finale', 'Grand finale energy! Everybody, one more big chorus!']];
  var canvas = document.getElementById('sc-scene');
  var ctx = canvas.getContext('2d');
  var fxCanvas = document.getElementById('sc-fx');
  var fx = fxCanvas ? fxCanvas.getContext('2d') : null;
  var el = {};
  ['songs', 'dances', 'gifts', 'vips', 'starFill', 'starNum', 'encore', 'encoreSecs',
   'transcript', 'transcriptText', 'cast', 'feed', 'vip', 'vipNo', 'vipFace',
   'vipName', 'vipTitle', 'vipGift', 'subtitleWho', 'subtitleText', 'voice',
   'mic', 'avatarBtn', 'avatarFile', 'tipFill', 'tipNum', 'combo', 'themeLabel',
   'themeBtn', 'gameBtn', 'soundBtn', 'ccBtn', 'queue', 'queueList', 'duet',
   'duetFill', 'duetNum', 'duetNote', 'lyric', 'vote', 'voteA', 'voteB',
   'voteVa', 'voteVb', 'voteBarA', 'voteBarB', 'voteSecs', 'mini', 'miniTitle',
   'miniBody', 'miniSecs', 'story', 'photoBtn', 'boardBtn', 'finaleBtn',
   'event', 'accessory', 'board', 'boardRows', 'cd', 'photo', 'flash',
   'hype', 'help',
   'voteTitle'].forEach(function (k) {
    el[k] = document.getElementById('sc-' + k.replace(/[A-Z]/g, function (c) {
      return '-' + c.toLowerCase(); }));
  });

  var store = TikLive.createStore(SETTINGS.gameId);
  var saved = store.load() || {};
  var state = {
    songs: 0, dances: 0, gifts: 0, likes: 0, joins: 0, comments: 0,
    vips: saved.vips || 0, vipNo: saved.vipNo || 0,
    star: 0, encoreUntil: 0, lastReadAt: 0, voiceOn: false, micOn: false,
    talkingUntil: 0, lastLine: '', setlist: saved.setlist || [],
    queue: [], lastPerformAt: 0, songRequests: 0,
    vote: null, duet: null, mini: null, miniIdx: 0,
    tipJar: 0, tipTier: 0, combo: 0, lastGiftAt: 0, bestCombo: 0,
    themeIdx: Math.max(0, THEMES.findIndex(function (t) { return t.id === saved.theme; })),
    regulars: saved.regulars || {}, menuGot: saved.menuGot || [],
    storyIdx: -1, storyPoints: 0, soundOn: false, ccMode: 0,
    lastBanterAt: Date.now(), goldenUntil: 0,
    poll: null, pollIdx: 0, solo: null, countdown: null, photoUntil: 0,
    boardUntil: 0, finaleCount: saved.finaleCount || 0,
    accessory: saved.accessory || null, unlocked: saved.unlocked || [],
    eventIdx: -1, raidCount: 0, lastStreakDay: {},
    hype: 0, hypeTier: 'Chill', recentChatters: [], spotlightCount: 0,
    dedications: 0, claims: 0, helpUntil: 0, chainBest: saved.chainBest || 0
  };
  var walkins = [], imgCache = {}; var soloSpot = null;
  var reducedMotion = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var cooldowns = TikLive.createCooldowns();
  var cast = [
    { id: 'mochi', name: 'Mochi', role: 'cat barista', icon: '🐱', x: 192, y: 905, liveUntil: 0, hop: 0 },
    { id: 'bolt', name: 'Bolt', role: 'robot DJ', icon: '🤖', x: 888, y: 905, liveUntil: 0, hop: 0 },
    { id: 'fern', name: 'Fern', role: 'frog drummer', icon: '🐸', x: 202, y: 1145, liveUntil: 0, hop: 0 },
    { id: 'hoot', name: 'Prof. Hoot', role: 'fortune owl', icon: '🦉', x: 878, y: 1145, liveUntil: 0, hop: 0 }
  ];
  var particles = [], floats = [], audience = [];
  for (var ai = 0; ai < 26; ai++) {
    audience.push({ x: 30 + ai * 41 + (ai % 3) * 7, y: 1760 + (ai % 4) * 34,
      r: 30 + (ai % 5) * 4, ph: ai * 1.37, hue: ['#312e81', '#4a044e', '#1e3a8a', '#500724'][ai % 4] });
  }
  function now() { return Date.now(); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function hashOf(s) { var h = 0; s = String(s || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function avatar() { return window.StarAvatar || null; }
  function encoreActive() { return now() < state.encoreUntil; }
  function castLive(c) { return now() < c.liveUntil || encoreActive(); }

  // ---------------------------------------------------------- speech
  var speechQueue = [], speaking = false;
  function say(text, opts) {
    opts = opts || {};
    if (speechQueue.some(function (q) { return q.text === text; })) return;
    var pri = opts.pri || 0;
    // queue polish: stale free-chat (pri 0) never blocks the show — drop
    // queued low lines when a headline line arrives or queue is full.
    if (pri >= 2) speechQueue = speechQueue.filter(function (q) { return q.pri >= 1; });
    if (speechQueue.length >= 4 && pri === 0) return;
    speechQueue.push({ text: text, who: opts.who || 'GIGI ⭐',
      emotion: opts.emotion || 'happy', action: opts.action || null,
      pri: pri, at: now() });
    speechQueue = speechQueue.filter(function (q) { return now() - q.at < 18000; });
    speechQueue.sort(function (a, b) { return b.pri - a.pri || a.at - b.at; });
    if (speechQueue.length > 4) speechQueue.length = 4;
    pumpSpeech();
  }
  function pumpSpeech() {
    if (speaking || !speechQueue.length) return;
    var line = speechQueue.shift();
    speaking = true; duckJazz(true);
    var ms = Math.max(1500, Math.min(6500, line.text.length * 62));
    state.lastLine = line.text;
    state.talkingUntil = now() + ms;
    el.subtitleWho.textContent = line.who;
    el.subtitleText.textContent = line.text;
    var av = avatar();
    if (av) {
      av.say(line.text, ms);
      av.setEmotion(line.emotion, ms + 600);
      if (line.action) av.act(line.action, Math.min(ms, 3200));
    }
    var done = function () { speaking = false; duckJazz(false); pumpSpeech(); };
    if (state.voiceOn && window.StarVoice) {
      window.StarVoice.speak(line.text).then(function (spokenMs) {
        if (spokenMs) { // AssemblyAI TTS actually spoke; sync lip-sync to it
          if (av) av.say(line.text, spokenMs);
          state.talkingUntil = now() + spokenMs;
          setTimeout(done, spokenMs + 250);
        } else { // $0 fallback: Web Speech via engine bus
          TikLive.tts.say(line.text, { priority: 2, rate: line.emotion === 'relaxed' ? 0.96 : 1.07, pitch: line.who.indexOf('HOOT') >= 0 ? 0.82 : line.who.indexOf('BOLT') >= 0 ? 0.7 : 1.15 });
          setTimeout(done, ms);
        }
      });
    } else setTimeout(done, ms);
  }

  function feed(name, text) {
    var row = document.createElement('div');
    row.className = 'sc-feed-row';
    row.innerHTML = '<b></b> <span></span>';
    row.querySelector('b').textContent = name;
    row.querySelector('span').textContent = text;
    el.feed.appendChild(row);
    while (el.feed.children.length > 3) el.feed.removeChild(el.feed.firstChild);
    setTimeout(function () { if (row.parentNode) row.parentNode.removeChild(row); }, 9000);
  }
  function burst(x, y, n, colors, kinds) {
    for (var i = 0; i < n; i++) {
      particles.push({ x: x, y: y, vx: (Math.random() - 0.5) * 13,
        vy: -Math.random() * 13 - 3, g: 0.34, life: 1,
        decay: 0.008 + Math.random() * 0.012, size: 7 + Math.random() * 13,
        color: pick(colors), kind: pick(kinds), rot: Math.random() * 6.3,
        vr: (Math.random() - 0.5) * 0.3 });
    }
    var pCap = reducedMotion ? 140 : 340;
    if (particles.length > pCap) particles.splice(0, particles.length - pCap);
  }
  function hearts(x, y, n) { burst(x, y, n, ['#f472b6', '#fb7185', '#f9a8d4'], ['heart']); }
  function addFloat(x, y, text, color, size) {
    floats.push({ x: x, y: y, text: text, color: color || '#fff',
      size: size || 40, life: 1 });
    if (floats.length > 8) floats.shift();
  }
  function summon(ids, ms) {
    cast.forEach(function (c) {
      if (ids.indexOf(c.id) >= 0) { c.liveUntil = now() + (ms || SETTINGS.castLiveMs); c.hop = 1; }
    });
    renderCast();
  }
  function renderCast() {
    el.cast.innerHTML = '';
    cast.forEach(function (c) {
      var chip = document.createElement('div');
      chip.className = 'sc-cast-chip' + (castLive(c) ? ' live' : '');
      chip.textContent = c.icon + ' ' + c.name; chip.title = c.role;
      el.cast.appendChild(chip);
    });
  }
  function updateHud() {
    el.songs.textContent = TikLive.fmtNum(state.songs);
    el.dances.textContent = TikLive.fmtNum(state.dances);
    el.gifts.textContent = TikLive.fmtNum(state.gifts);
    el.vips.textContent = TikLive.fmtNum(state.vips);
    var pct = encoreActive() ? 100 : Math.round(state.star);
    el.starFill.style.width = pct + '%';
    el.starNum.textContent = pct + '%';
    var goal = SETTINGS.tipGoals[Math.min(state.tipTier, SETTINGS.tipGoals.length - 1)];
    el.tipFill.style.width = Math.min(100, Math.round(state.tipJar / goal * 100)) + '%';
    el.tipNum.textContent = TikLive.fmtNum(state.tipJar) + ' / ' + TikLive.fmtNum(goal);
    var comboLive = state.combo >= 2 && now() - state.lastGiftAt <= SETTINGS.comboWindowMs;
    el.combo.classList.toggle('hidden', !comboLive);
    if (comboLive) el.combo.textContent = '🔥 Combo ×' + state.combo;
    if (el.hype) {
      el.hype.textContent = '🔥 ' + state.hypeTier + ' ' + Math.round(state.hype) +
        '%' + (hypeMult() > 1 ? ' ×' + hypeMult() + ' pts' : '');
      el.hype.classList.toggle('hot', hypeMult() > 1);
    }
    el.encore.classList.toggle('hidden', !encoreActive());
    if (encoreActive()) {
      el.encoreSecs.textContent = Math.ceil((state.encoreUntil - now()) / 1000);
    }
  }
  function save() {
    var regs = {};
    Object.keys(state.regulars).slice(-120).forEach(function (k) { regs[k] = state.regulars[k]; });
    store.save({ vips: state.vips, vipNo: state.vipNo, setlist: state.setlist.slice(-24),
      regulars: regs, menuGot: state.menuGot.slice(-40), theme: THEMES[state.themeIdx].id,
      accessory: state.accessory, unlocked: state.unlocked, finaleCount: state.finaleCount,
      chainBest: state.chainBest });
  }
  function theme() { return THEMES[state.themeIdx]; }
  function applyTheme(idx, announce, who) {
    state.themeIdx = ((idx % THEMES.length) + THEMES.length) % THEMES.length;
    el.themeLabel.textContent = theme().label;
    var av = avatar(); if (av && av.setTheme) av.setTheme(theme());
    burst(540, 760, 40, [theme().accent, '#ffffff', '#f9a8d4'], ['star', 'circle']);
    if (announce) say((who ? who + ' changed the vibe! ' : '') + 'Stage theme: ' +
      theme().label + '! How do we look, chat?', { emotion: 'surprised', action: 'spin', pri: 2 });
    save(); updateHud();
  }
  // ---- regulars / loyalty
  var LEVELS = [[0, 'New Star'], [30, 'Regular'], [120, 'Star Regular'], [350, 'Café Legend']];
  function levelOf(points) { var l = LEVELS[0][1];
    LEVELS.forEach(function (x) { if (points >= x[0]) l = x[1]; }); return l; }
  // ---- hype meter: chat activity -> points multiplier (retention loop)
  function hypeMult() { return state.hype >= 80 ? 3 : state.hype >= 55 ? 2 : 1; }
  function hypeTierName() {
    return state.hype >= 80 ? 'SUPERSTAR' : state.hype >= 55 ? 'HYPE' :
      state.hype >= 30 ? 'Warm' : 'Chill';
  }
  function addHype(amount) {
    var before = hypeTierName();
    state.hype = Math.max(0, Math.min(100, state.hype + amount));
    state.hypeTier = hypeTierName();
    if (state.hypeTier !== before && amount > 0 &&
        (state.hypeTier === 'HYPE' || state.hypeTier === 'SUPERSTAR')) {
      say(state.hypeTier + ' MODE! Chat is on fire — regular points are now x' +
        hypeMult() + ' until we cool down!',
        { emotion: 'surprised', action: 'cheer', pri: 2 });
      burst(540, 700, 70, ['#fb923c', '#facc15', '#f472b6'], ['star', 'heart']);
      sfx('win');
    }
    updateHud();
  }
  function loyalty(name, points, quiet) {
    var key = String(name || 'Viewer').toLowerCase();
    var r = state.regulars[key] || (state.regulars[key] =
      { name: name, points: 0, visits: 0, gifts: 0 });
    var before = levelOf(r.points);
    if (points > 0) points = Math.round(points * hypeMult());
    r.points += points; r.name = name;
    var after = levelOf(r.points);
    if (after !== before && !quiet) {
      addFloat(540, 470, '⭐ ' + name + ' is now a ' + after + '!', '#fde68a', 46);
      say(name + ' leveled up to ' + after + '! Café family forever!',
        { emotion: 'happy', action: 'heart', pri: 2 });
      burst(540, 820, 44, ['#facc15', '#f472b6', '#fff'], ['star', 'heart']);
      sfx('win');
    }
    if (after !== before || r.points % 10 === 0) save();
    return r;
  }
  function topRegular() {
    var best = null;
    Object.keys(state.regulars).forEach(function (k) {
      var r = state.regulars[k]; if (!best || r.points > best.points) best = r;
    });
    return best;
  }
  // ---- synth sound: café jazz loop + SFX (host toggles, default off)
  var audioCtx = null, jazzTimer = null, chordIdx = 0, masterGain = null, noiseBuf = null;
  // ii-V-I-vi in C, seventh voicings (Dm9, G13, Cmaj9, Am9)
  var CHORDS = [[146.8, 261.6, 329.6, 440], [196, 293.7, 370, 493.9],
    [130.8, 246.9, 329.6, 440], [110, 261.6, 329.6, 493.9]];
  var BASSWALK = [[146.8, 220, 261.6, 329.6], [196, 246.9, 293.7, 370],
    [130.8, 196, 246.9, 329.6], [110, 164.8, 220, 261.6]];
  var MELODY = [523.3, 587.3, 659.3, 784, 880, 784, 659.3, 587.3];
  function ac() {
    if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null; audioCtx = new AC();
      // master chain: gentle compression + dotted delay = café room
      var comp = audioCtx.createDynamicsCompressor();
      masterGain = audioCtx.createGain(); masterGain.gain.value = 0.9;
      var delay = audioCtx.createDelay(1); delay.delayTime.value = 0.28;
      var fb = audioCtx.createGain(); fb.gain.value = 0.24;
      var wet = audioCtx.createGain(); wet.gain.value = 0.16;
      masterGain.connect(comp); comp.connect(audioCtx.destination);
      masterGain.connect(delay); delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(comp);
      noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.5, audioCtx.sampleRate);
      var nd = noiseBuf.getChannelData(0);
      for (var ni = 0; ni < nd.length; ni++) nd[ni] = Math.random() * 2 - 1; }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
    return audioCtx;
  }
  function tone(freq, at, dur, vol, type) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(masterGain || c.destination); o.start(at); o.stop(at + dur + 0.05);
  }
  function sfx(kind) {
    if (!state.soundOn) return;
    var c = ac(); if (!c) return;
    var t = c.currentTime + 0.01;
    if (kind === 'win') [523.3, 659.3, 784, 1046.5].forEach(function (f, i) { tone(f, t + i * 0.11, 0.5, 0.12); });
    else if (kind === 'gift') [880, 1174.7, 1568].forEach(function (f, i) { tone(f, t + i * 0.07, 0.4, 0.1, 'sine'); });
    else if (kind === 'tick') tone(1046.5, t, 0.12, 0.06, 'sine');
    else if (kind === 'drum') tone(98, t, 0.25, 0.22, 'sine');
    else tone(659.3, t, 0.2, 0.08, 'sine');
  }
  function hat(at, vol, open) { // ride cymbal: filtered noise tick
    var c = ac(); if (!c || !noiseBuf) return;
    var src = c.createBufferSource(); src.buffer = noiseBuf;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
    var g = c.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (open ? 0.34 : 0.07));
    src.connect(hp); hp.connect(g); g.connect(masterGain || c.destination);
    src.start(at); src.stop(at + 0.4);
  }
  function duckJazz(duck) { // voice sits on top of the band
    if (!audioCtx || !masterGain) return;
    masterGain.gain.setTargetAtTime(duck ? 0.38 : 0.9, audioCtx.currentTime, 0.12);
  }
  function jazzStep() { // one bar, swing eighths (beat 0.42s)
    if (!state.soundOn) return;
    var c = ac(); if (!c) return;
    var bar = chordIdx++, t = c.currentTime + 0.05;
    var chord = CHORDS[bar % CHORDS.length], walk = BASSWALK[bar % BASSWALK.length];
    var beat = 0.42, swing = 0.09;
    walk.forEach(function (f, i) { tone(f, t + i * beat, beat * 0.92, 0.085, 'sine'); });
    [0, 2].forEach(function (b) { // piano comping stabs on 1 and 3-and
      chord.slice(1).forEach(function (f) {
        tone(f, t + b * beat + (b ? swing : 0), 0.55, 0.032);
        tone(f * 2.003, t + b * beat + (b ? swing : 0), 0.3, 0.008, 'sine'); }); });
    for (var e = 0; e < 8; e++) { // ride pattern: ding, ding-a-ding
      hat(t + Math.floor(e / 2) * beat + (e % 2 ? beat * 0.66 : 0),
        e % 2 ? 0.018 : 0.03, e === 7); }
    if (bar % 2 === 1) { // sparse pentatonic melody, second bar
      var m = MELODY[(bar * 3) % MELODY.length];
      tone(m, t + beat, 0.7, 0.028, 'sine');
      tone(MELODY[(bar * 3 + 2) % MELODY.length], t + beat * 2.66, 0.6, 0.022, 'sine'); }
    if (state.duet || encoreActive()) tone(98, t, 0.22, 0.12, 'sine'); // kick on show beats
  }
  function setSound(on) {
    state.soundOn = on;
    el.soundBtn.textContent = on ? '🔊 Sound ✓' : '🔊 Sound';
    el.soundBtn.classList.toggle('on', on);
    if (on) { ac(); jazzStep(); jazzTimer = setInterval(jazzStep, 1680); }
    else if (jazzTimer) { clearInterval(jazzTimer); jazzTimer = null; }
  }
  // ---- request queue
  var REQ_ICON = { song: '🎤', dance: '💃', joke: '😂', fortune: '🦉', order: '☕', solo: '🌟' };
  function renderQueue() {
    if (!state.queue.length) { el.queue.classList.add('hidden'); return; }
    el.queue.classList.remove('hidden');
    el.queueList.textContent = state.queue.slice(0, 4).map(function (q) {
      return (q.golden ? '⭐' : '') + REQ_ICON[q.type] + ' ' + q.name +
        (q.dedicate ? ' 💌' + q.dedicate : '');
    }).join('  →  ') + (state.queue.length > 4 ? '  +' + (state.queue.length - 4) : '');
  }
  function enqueue(type, name) {
    var genre = enqueue.genre || null; enqueue.genre = null;
    var dedicate = enqueue.dedicate || null; enqueue.dedicate = null;
    var songTitle = enqueue.songTitle || null; enqueue.songTitle = null;
    if (state.queue.length >= SETTINGS.queueMax) {
      say('Request queue is full, ' + name + '! Hold that thought — encore soon!',
        { emotion: 'relaxed', action: 'shrug' });
      return false;
    }
    var entry = { type: type, name: name, at: now(), genre: genre,
      dedicate: dedicate, songTitle: songTitle };
    if (depth.banked &&
        depth.banked.name.toLowerCase() === String(name).toLowerCase()) {
      entry.golden = true; depth.banked = null;
      state.queue.unshift(entry);
    } else state.queue.push(entry);
    renderQueue(); checkComeback(); pumpQueue(); checkComeback();
    return true;
  }
  function pumpQueue() {
    if (!state.queue.length || state.vote || state.poll) return;
    if (depth.hazardActive) return; // steam leak pauses performances
    if (now() - state.lastPerformAt <
        SETTINGS.queueGapMs * depthDelta().queueGapMult) return;
    var q = state.queue.shift();
    state.lastPerformAt = now();
    renderQueue();
    if (q.type === 'song') {
      if (q.songTitle) doSong(q.name, q.songTitle, null, q.dedicate);
      else if (q.genre) doSong(q.name, null, q.genre, q.dedicate);
      else maybeVoteOrSong(q.name, q.dedicate);
    }
    else if (q.type === 'solo') castSolo(q.genre || 'mochi', q.name, q.duet);
    else ({ dance: doDance, joke: doJoke, fortune: doFortune, order: doOrder })[q.type](q.name);
    storyTick(1); checkComeback();
  }
  // ---- setlist voting (every Nth song request)
  function maybeVoteOrSong(name, dedicate) {
    state.songRequests += 1;
    if (state.songRequests % SETTINGS.voteEverySongs !== 0 || state.mini) {
      doSong(name, null, null, dedicate); return; }
    var a = pick(SONGS), b = pick(SONGS);
    if (b === a) b = SONGS[(SONGS.indexOf(a) + 5) % SONGS.length];
    state.vote = { a: a, b: b, va: 0, vb: 0, voters: {}, requester: name, dedicate: dedicate || null,
      until: now() + SETTINGS.voteSec * 1000 };
    el.voteA.textContent = a; el.voteB.textContent = b;
    el.vote.classList.remove('hidden'); renderVote();
    say('Setlist vote! Comment 1 for "' + a + '" or 2 for "' + b + '" — ' +
      SETTINGS.voteSec + ' seconds, chat decides!',
      { emotion: 'surprised', action: 'point', pri: 2 });
    sfx('tick');
  }
  function renderVote() {
    var v = state.vote; if (!v) return;
    el.voteVa.textContent = v.va; el.voteVb.textContent = v.vb;
    var total = Math.max(1, v.va + v.vb);
    el.voteBarA.style.width = Math.round(v.va / total * 100) + '%';
    el.voteBarB.style.width = Math.round(v.vb / total * 100) + '%';
    el.voteSecs.textContent = '⏳ ' + Math.max(0, Math.ceil((v.until - now()) / 1000)) +
      's · ' + (v.va + v.vb) + ' votes';
  }
  function castVote(name, which) {
    var v = state.vote; if (!v) return false;
    var key = name.toLowerCase();
    if (v.voters[key]) return true; // one vote each, still counts as handled
    v.voters[key] = which;
    if (which === 1) v.va += 1; else v.vb += 1;
    loyalty(name, 2, true); award(name, 'pollVoter'); renderVote(); sfx('tick');
    return true;
  }
  function finishVote() {
    var v = state.vote; state.vote = null;
    el.vote.classList.add('hidden');
    var winner = v.va >= v.vb ? v.a : v.b;
    say('Chat has spoken! "' + winner + '" wins ' + Math.max(v.va, v.vb) + ' to ' +
      Math.min(v.va, v.vb) + '! Bolt, Fern — hit it!',
      { emotion: 'happy', action: 'cheer', pri: 2 });
    doSong(v.requester, winner, null, v.dedicate);
  }
  // ---- duet / karaoke meter
  function startDuet() {
    state.duet = { score: 0, until: now() + SETTINGS.duetSec * 1000,
      lyric: pick(LYRICS), singers: {} };
    el.duet.classList.remove('hidden'); renderDuet();
    var av = avatar(); if (av && av.setCamera) av.setCamera('song');
  }
  function renderDuet() {
    var d = state.duet; if (!d) return;
    var pct = Math.min(100, Math.round(d.score));
    el.duetFill.style.width = pct + '%';
    el.duetNote.style.left = 'calc(' + pct + '% - 12px)';
    el.duetNum.textContent = pct + '%';
    var words = d.lyric.split(' ');
    var sung = Math.floor(words.length * Math.min(1, (now() - (d.until - SETTINGS.duetSec * 1000)) /
      (SETTINGS.duetSec * 1000)));
    el.lyric.innerHTML = '';
    words.forEach(function (w, i) {
      var sp = document.createElement('span');
      if (i < sung) sp.className = 'done';
      sp.textContent = w + ' '; el.lyric.appendChild(sp);
    });
  }
  function feedDuet(name, amount) {
    var d = state.duet; if (!d) return;
    if (name && !d.singers[name.toLowerCase()]) {
      d.singers[name.toLowerCase()] = 1; loyalty(name, 3, true); award(name, 'duetSinger');
      hearts(540, 980, 3);
    }
    d.score += amount; renderDuet();
    if (d.score >= 100) finishDuet(true);
  }
  function finishDuet(won) {
    var d = state.duet; state.duet = null;
    el.duet.classList.add('hidden');
    var av = avatar(); if (av && av.setCamera) av.setCamera('idle');
    if (won) {
      var n = Object.keys(d.singers).length;
      say('DUET COMPLETE! ' + n + ' singers harmonized with me — café choir, I love you!',
        { emotion: 'happy', action: 'heart', pri: 3 });
      burst(540, 760, 90, ['#67e8f9', '#f472b6', '#facc15'], ['note', 'heart', 'star']);
      addStar(18); sfx('win'); storyTick(2);
    }
  }
  // ---- tip jar goals + gift combos
  function addTip(coins, name) {
    state.tipJar += coins;
    var goal = SETTINGS.tipGoals[Math.min(state.tipTier, SETTINGS.tipGoals.length - 1)];
    if (state.tipJar >= goal && state.tipTier < SETTINGS.tipGoals.length) {
      state.tipTier += 1; state.goldenUntil = now() + 30000;
      summon(['mochi', 'bolt', 'fern', 'hoot']);
      say('TIP JAR GOAL SMASHED — ' + TikLive.fmtNum(goal) + ' coins! Golden hour at the café, whole band on stage!',
        { emotion: 'surprised', action: 'spin', pri: 3 });
      burst(540, 700, 120, ['#facc15', '#fff7cc', '#f59e0b'], ['star', 'rect', 'heart']);
      sfx('win'); storyTick(3);
    }
    updateHud();
  }
  function giftCombo(name) {
    if (now() - state.lastGiftAt <= SETTINGS.comboWindowMs) state.combo += 1;
    else state.combo = 1;
    state.lastGiftAt = now();
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    if (state.combo >= 2) {
      addFloat(540, 560, '🔥 GIFT COMBO ×' + state.combo + '!', '#fdba74', 50);
      if (state.combo % 5 === 0) {
        say('Combo ×' + state.combo + '! Chat is unstoppable tonight!',
          { emotion: 'surprised', action: 'cheer', pri: 2 });
        burst(540, 780, 70, ['#fb923c', '#facc15', '#f472b6'], ['star', 'heart']);
        addStar(10);
      }
    }
    updateHud();
    return state.combo;
  }
  // ---- story chapters
  function storyTick(points) {
    state.storyPoints += points;
    var idx = 0;
    STORY.forEach(function (ch, i) { if (state.storyPoints >= ch[0]) idx = i; });
    if (idx !== state.storyIdx) {
      state.storyIdx = idx;
      el.story.textContent = STORY[idx][1];
      el.story.classList.remove('hidden');
      setTimeout(function () { el.story.classList.add('hidden'); }, 4200);
      if (idx > 0) say(STORY[idx][2], { emotion: 'happy', action: 'wave', pri: 1 });
    }
  }
  // ---- mini-games chat plays
  var LYRIC_Q = [
    ['Starlight latte, sparkle in my ___!', 'cup'],
    ['Moonbeam milkshake, dancing through the ___!', 'night'],
    ['Bubble tea boogie, bounce along with ___!', 'me'],
    ['Glitter espresso, wake the sleepy ___!', 'moon']];
  function startMini(who, forceKind) {
    if (state.mini || state.vote) return;
    var kinds = ['guess', 'lyric', 'order', 'chain'];
    var kind = kinds.indexOf(forceKind) >= 0 ? forceKind
      : kinds[state.miniIdx++ % 4];
    var m = { kind: kind, until: now() + 30000, guesses: {} };
    if (kind === 'guess') {
      m.answer = 1 + Math.floor(Math.random() * 10);
      el.miniTitle.textContent = '🎲 GUESS THE NUMBER';
      el.miniBody.textContent = 'Professor Hoot hid a number from 1 to 10. Comment your guess — first correct wins!';
      say('Mini-game! Hoot hid a number, one to ten. Comment your guess, first correct wins café glory!',
        { who: 'PROF. HOOT 🦉', emotion: 'surprised', action: 'think', pri: 2 });
      summon(['hoot']);
    } else if (kind === 'lyric') {
      var q = pick(LYRIC_Q); m.answer = q[1];
      el.miniTitle.textContent = '🎤 FINISH THE LYRIC';
      el.miniBody.textContent = '"' + q[0] + '" — comment the missing word!';
      say('Finish the lyric, chat! ' + q[0].replace('___', 'blank'),
        { emotion: 'happy', action: 'mic', pri: 2 });
    } else if (kind === 'chain') {
      m.word = pick(['starlight', 'latte', 'moonbeam', 'sparkle', 'cafe', 'melody']);
      m.chain = 0; m.used = {}; m.used[m.word] = 1; m.players = {};
      m.answer = 'a word starting with "' + m.word.slice(-1).toUpperCase() + '"';
      el.miniTitle.textContent = '🔗 WORD CHAIN';
      el.miniBody.textContent = 'Chain starts: ' + m.word.toUpperCase() +
        ' → comment a word starting with "' + m.word.slice(-1).toUpperCase() +
        '"! Team goal: chain of 8!';
      say('Word chain, café team! Start word ' + m.word + ' — comment a word starting with ' +
        m.word.slice(-1) + '! Chain of eight wins bonus points for everyone!',
        { emotion: 'surprised', action: 'point', pri: 2 });
      summon(['fern', 'mochi']);
    } else {
      m.seq = [pick(['☕', '🍰', '🧋']), pick(['⭐', '🌙', '💗']), pick(['🎤', '💃', '🦉'])];
      m.answer = m.seq.join('');
      el.miniTitle.textContent = '🧾 ORDER RUSH';
      el.miniBody.textContent = 'Mochi needs this order typed back exactly: ' + m.seq.join(' ');
      say('Order rush! Type Mochi the order exactly as shown — fastest fingers win!',
        { who: 'MOCHI 🐱', emotion: 'happy', action: 'point', pri: 2 });
      summon(['mochi']);
    }
    state.mini = m;
    el.mini.classList.remove('hidden'); renderMini(); sfx('tick');
  }
  function renderMini() {
    if (!state.mini) return;
    el.miniSecs.textContent = '⏳ ' + Math.max(0, Math.ceil((state.mini.until - now()) / 1000)) +
      (state.mini.kind === 'chain'
        ? 's · chain ' + state.mini.chain + '/8 · best ' + state.chainBest
        : 's · winner gets +25 regular points');
  }
  function miniGuess(name, text) {
    var m = state.mini; if (!m) return false;
    var low = text.toLowerCase().trim();
    var hit = false;
    if (m.kind === 'guess') {
      var n = parseInt(low, 10);
      if (isNaN(n) || n < 1 || n > 10) return false;
      if (m.guesses[name.toLowerCase()]) return true;
      m.guesses[name.toLowerCase()] = n;
      if (n === m.answer) hit = true;
      else say(n < m.answer ? 'Higher, ' + name + '! Hoot is giggling.' :
        'Lower, ' + name + '! So close, superstar.', { emotion: 'happy', action: 'think' });
    } else if (m.kind === 'lyric') {
      if (low !== m.answer) return false;
      hit = true;
    } else if (m.kind === 'chain') {
      var w = low.replace(/[^a-z]/g, '');
      if (w.length < 3 || w.charAt(0) !== m.word.slice(-1) || m.used[w]) return false;
      m.used[w] = 1; m.word = w; m.chain += 1;
      m.players[name.toLowerCase()] = name;
      loyalty(name, 5, true); addHype(3); sfx('tick');
      hearts(300, 900, 3);
      if (m.chain > state.chainBest) { state.chainBest = m.chain; save(); }
      el.miniBody.textContent = '🔗 ' + w.toUpperCase() + ' → next word starts with "' +
        w.slice(-1).toUpperCase() + '" · chain ' + m.chain + '/8';
      renderMini();
      if (m.chain >= 8) {
        var team = Object.keys(m.players).map(function (k) { return m.players[k]; });
        state.mini = null; el.mini.classList.add('hidden');
        team.forEach(function (n) { loyalty(n, 15, true); award(n, 'chainStar'); });
        say('WORD CHAIN COMPLETE — chain of eight! ' + team.join(', ') +
          ' all get bonus points! Café brains are sparkling!',
          { emotion: 'happy', action: 'cheer', pri: 3 });
        burst(540, 800, 90, ['#67e8f9', '#facc15', '#f472b6'], ['star', 'heart', 'rect']);
        addStar(14); addHype(14); sfx('win'); storyTick(2);
      } else if (m.chain % 3 === 0) {
        say('Chain of ' + m.chain + '! Next letter ' + w.slice(-1).toUpperCase() +
          ' — keep it going, team!', { emotion: 'happy', action: 'clap', pri: 1 });
      }
      return true;
    } else {
      if (text.replace(/\s+/g, '') !== m.answer) return false;
      hit = true;
    }
    if (hit) {
      state.mini = null; el.mini.classList.add('hidden');
      loyalty(name, 25); award(name, 'miniChamp');
      say(name + ' WINS the mini-game! Café champion — Mochi, a victory latte!',
        { emotion: 'happy', action: 'cheer', pri: 3 });
      burst(540, 800, 80, ['#facc15', '#67e8f9', '#f472b6'], ['star', 'heart', 'rect']);
      addStar(12); addHype(12); sfx('win'); storyTick(2);
    }
    return true;
  }
  function expireMini() {
    var m = state.mini; state.mini = null;
    el.mini.classList.add('hidden');
    if (m.kind === 'chain') {
      say('Chain ended at ' + m.chain + ' — best ever is ' + state.chainBest +
        '! Rematch soon, comment GAME!', { emotion: 'relaxed', action: 'shrug', pri: 1 });
      return;
    }
    say('Time! The answer was ' + m.answer + '. Rematch soon — comment GAME!',
      { emotion: 'relaxed', action: 'shrug', pri: 1 });
  }
  // ---- viewer PFP walk-ins
  function walkIn(viewer, kind) {
    if (walkins.length >= 5) walkins.shift();
    var img = null;
    if (viewer.photoUrl) {
      img = imgCache[viewer.photoUrl];
      if (!img) { img = new Image(); img.crossOrigin = 'anonymous';
        img.src = viewer.photoUrl; imgCache[viewer.photoUrl] = img; }
    }
    walkins.push({ name: viewer.name, img: img, kind: kind,
      x: 190 + (walkins.length % 5) * 128, tx: 410 + (walkins.length % 5) * 128 + Math.random() * 30,
      y: 1484 + (walkins.length % 2) * 24,
      born: now(), hue: ['#db2777', '#7c3aed', '#0891b2', '#d97706'][hashOf(viewer.name) % 4] });
  }
  // ---- cast banter / story beats when idle
  function banter() {
    if (speaking || speechQueue.length || state.vote || state.mini) return;
    var line = pick(BANTER);
    var castId = { 'MOCHI 🐱': 'mochi', 'BOLT 🤖': 'bolt', 'FERN 🐸': 'fern', 'PROF. HOOT 🦉': 'hoot' }[line[0]];
    if (castId) summon([castId], 20000);
    say(line[1], { who: line[0], emotion: 'happy', action: 'wave' });
  }


  // ---- achievements / badges / streaks (persisted on regulars)
  var BADGES = { firstGift: '🎁', combo3: '🔥', miniChamp: '🎲', songFan: '🎤',
    duetSinger: '🎵', pollVoter: '🗳', legend: '👑', streak3: '📅', vip: '⭐', raider: '🚀',
    chainStar: '🔗', spotlight: '🌟', dedicator: '💌' };
  function award(name, badge) {
    var r = loyalty(name, 0, true);
    r.badges = r.badges || [];
    if (r.badges.indexOf(badge) >= 0) return false;
    r.badges.push(badge); loyalty(name, 10, true); save();
    addFloat(540, 1010, BADGES[badge] + ' ' + name + ' badge!', '#a5f3fc', 32);
    feed('🏅', name + ' unlocked ' + badge + ' ' + BADGES[badge]);
    sfx('win');
    return true;
  }
  function streakTouch(name) { // daily visit streak, persisted
    var r = loyalty(name, 0, true);
    var today = new Date().toDateString();
    if (r.lastDay === today) return r.streak || 1;
    var yesterday = new Date(Date.now() - 86400000).toDateString();
    r.streak = r.lastDay === yesterday ? (r.streak || 1) + 1 : 1;
    r.lastDay = today; save();
    if (r.streak >= 3) award(name, 'streak3');
    if (r.streak >= 2) say(name + ' is on a ' + r.streak + '-day café streak! Loyalty tastes like sparkle!',
      { emotion: 'happy', action: 'heart', pri: 1 });
    return r.streak;
  }
  // ---- gift-unlocked accessories / outfits
  var ACCESSORIES = [
    { id: 'bow', icon: '🎀', label: 'star bow', need: 1 },
    { id: 'flower', icon: '🌸', label: 'sakura flower', need: 50 },
    { id: 'glasses', icon: '🕶️', label: 'cool shades', need: 150 },
    { id: 'crown', icon: '👑', label: 'golden crown', need: 500 },
    { id: 'halo', icon: '😇', label: 'angel halo', need: 2000 }];
  function wearAccessory(id, who) {
    var acc = ACCESSORIES.filter(function (a) { return a.id === id; })[0];
    if (!acc) return;
    state.accessory = id;
    el.accessory.textContent = acc.icon;
    el.accessory.classList.remove('hidden');
    if (who) say(who + ' unlocked my ' + acc.label + '! How do I look, chat? Comment OUTFIT to swap!',
      { emotion: 'surprised', action: 'spin', pri: 2 });
    save();
  }
  function giftAccessory(coins, giftName, who) {
    var byName = /rose|flower/i.test(giftName) ? 'flower' :
      /lion|crown|galaxy/i.test(giftName) ? 'crown' : null;
    var best = null;
    ACCESSORIES.forEach(function (acc) {
      if ((coins >= acc.need || acc.id === byName) &&
          state.unlocked.indexOf(acc.id) < 0) {
        state.unlocked.push(acc.id); best = acc;
      }
    });
    if (best) wearAccessory(best.id, who);
  }
  function cycleOutfit(who) {
    if (!state.unlocked.length) {
      say('No outfits unlocked yet, ' + who + '! Gifts unlock my bow, flower, shades, crown and halo!',
        { emotion: 'relaxed', action: 'shrug' });
      return;
    }
    var i = state.unlocked.indexOf(state.accessory);
    wearAccessory(state.unlocked[(i + 1) % state.unlocked.length], null);
    var acc = ACCESSORIES.filter(function (a) { return a.id === state.accessory; })[0];
    say('Outfit change! Now wearing my ' + acc.label + '. ' + who + ', great taste!',
      { emotion: 'happy', action: 'spin', pri: 1 });
  }
  // ---- seasonal events (auto by date, SEASON cycles)
  var EVENTS = [
    { id: 'holiday', label: '🎄 Winter Holiday Café', theme: 'winter',
      line: 'It is our Winter Holiday Café! Snow outside, sparkle inside!' },
    { id: 'sakura-fest', label: '🌸 Sakura Festival', theme: 'sakura',
      line: 'Sakura Festival at the café! Petals, pink drinks, pure joy!' },
    { id: 'summer-soda', label: '🧋 Summer Soda Days', theme: 'neon',
      line: 'Summer Soda Days! Bubble tea boogie weather!' },
    { id: 'spooky', label: '🎃 Spooky Starlight', theme: 'starlight',
      line: 'Spooky Starlight night! Hoot is in his element!' },
    { id: 'golden-week', label: '👑 Golden Week', theme: 'golden',
      line: 'Golden Week! Everything shines a little brighter!' }];
  function applyEvent(idx, announce, who) {
    state.eventIdx = ((idx % EVENTS.length) + EVENTS.length) % EVENTS.length;
    var ev = EVENTS[state.eventIdx];
    el.event.textContent = ev.label;
    el.event.classList.remove('hidden');
    var ti = THEMES.findIndex(function (t) { return t.id === ev.theme; });
    if (ti >= 0 && ti !== state.themeIdx) applyTheme(ti, false);
    if (announce) say((who ? who + ' called it! ' : '') + ev.line,
      { emotion: 'surprised', action: 'cheer', pri: 2 });
    burst(540, 700, 60, ['#bae6fd', '#fbcfe8', '#fde68a'], ['star', 'heart', 'circle']);
  }
  function autoEvent() {
    var m = new Date().getMonth();
    applyEvent(m === 11 || m === 0 ? 0 : m >= 2 && m <= 4 ? 1 :
      m >= 5 && m <= 7 ? 2 : m === 9 ? 3 : 4, false);
  }
  // ---- leaderboard
  function showBoard(ms) {
    var rows = Object.keys(state.regulars).map(function (k) { return state.regulars[k]; })
      .sort(function (a, b) { return b.points - a.points; }).slice(0, 5);
    el.boardRows.innerHTML = '';
    if (!rows.length) {
      el.boardRows.innerHTML = '<div class="sc-board-row"><span class="who">No regulars yet — chat to earn points!</span></div>';
    }
    rows.forEach(function (r, i) {
      var row = document.createElement('div'); row.className = 'sc-board-row';
      var badges = (r.badges || []).map(function (b) { return BADGES[b] || ''; }).join('');
      row.innerHTML = '<span class="rank"></span><span class="who"></span>' +
        '<span class="badges"></span><span class="pts"></span>';
      row.querySelector('.rank').textContent = ['🥇', '🥈', '🥉', '4.', '5.'][i];
      row.querySelector('.who').textContent = r.name +
        (r.streak > 1 ? ' · ' + r.streak + 'd streak' : '');
      row.querySelector('.badges').textContent = badges;
      row.querySelector('.pts').textContent = r.points + ' pts';
      el.boardRows.appendChild(row);
    });
    el.board.classList.remove('hidden');
    state.boardUntil = now() + (ms || 9000);
  }
  // ---- chat polls beyond songs (reuses vote card, 2 options + effect)
  var POLLS = [
    { q: 'Best café drink?', a: 'Rainbow Latte', b: 'Moon Milk Tea', effect: 'order' },
    { q: 'Cast MVP tonight?', a: 'Mochi 🐱', b: 'Bolt 🤖', effect: 'solo' },
    { q: 'Next stage vibe?', a: 'Sakura 🌸', b: 'Neon Tokyo 🌃', effect: 'theme' },
    { q: 'Encore style?', a: 'Dance Party 💃', b: 'Duet Singalong 🎤', effect: 'encore' },
    { q: 'Hoot or Fern solo?', a: 'Prof. Hoot 🦉', b: 'Fern 🐸', effect: 'solo2' }];
  function startPoll(who) {
    if (state.poll || state.vote || state.mini) return;
    var p = POLLS[state.pollIdx++ % POLLS.length];
    state.poll = { q: p.q, a: p.a, b: p.b, effect: p.effect, va: 0, vb: 0,
      voters: {}, until: now() + 14000 };
    el.voteTitle.textContent = '🗳 POLL — ' + p.q;
    el.voteA.textContent = p.a; el.voteB.textContent = p.b;
    el.vote.classList.remove('hidden'); renderPoll();
    say('Café poll! ' + p.q + ' Comment 1 for ' + p.a + ', 2 for ' + p.b + '!',
      { emotion: 'surprised', action: 'point', pri: 2 });
    sfx('tick');
  }
  function renderPoll() {
    var v = state.poll; if (!v) return;
    el.voteVa.textContent = v.va; el.voteVb.textContent = v.vb;
    var total = Math.max(1, v.va + v.vb);
    el.voteBarA.style.width = Math.round(v.va / total * 100) + '%';
    el.voteBarB.style.width = Math.round(v.vb / total * 100) + '%';
    el.voteSecs.textContent = '⏳ ' + Math.max(0, Math.ceil((v.until - now()) / 1000)) +
      's · ' + (v.va + v.vb) + ' votes';
  }
  function finishPoll() {
    var v = state.poll; state.poll = null;
    el.vote.classList.add('hidden');
    el.voteTitle.textContent = '🗳 SETLIST VOTE — comment 1 or 2!';
    var aWon = v.va >= v.vb, winner = aWon ? v.a : v.b;
    say('Poll result: "' + winner + '" wins ' + Math.max(v.va, v.vb) + ' to ' +
      Math.min(v.va, v.vb) + '! Chat democracy, café style!',
      { emotion: 'happy', action: 'cheer', pri: 2 });
    if (v.effect === 'theme') applyTheme(THEMES.findIndex(function (t) {
      return t.id === (aWon ? 'sakura' : 'neon'); }), true);
    else if (v.effect === 'solo') castSolo(aWon ? 'mochi' : 'bolt', 'chat');
    else if (v.effect === 'solo2') castSolo(aWon ? 'hoot' : 'fern', 'chat');
    else if (v.effect === 'encore') { if (aWon) startEncore(); else doSong('chat'); }
    else enqueue('order', 'chat');
  }
  // ---- cast solos / duets with Gigi
  var SOLOS = {
    mochi: ['MOCHI 🐱', 'Mochi solo! Latte art and paw-dance, watch the foam galaxy swirl!'],
    bolt: ['BOLT 🤖', 'BOLT SOLO. Bass drop in three, two, one — BEEP BOOP BEAT!'],
    fern: ['FERN 🐸', 'Fern drum solo! Triple frog spin, ribbit rhythm, let us go!'],
    hoot: ['PROF. HOOT 🦉', 'Hoot solo. A slow, wise owl waltz under the moon. Hoot.'] };
  function castSolo(id, who, duet) {
    var c = cast.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    summon([id], 30000);
    soloSpot = { id: id, until: now() + 12000 };
    var av = avatar(); if (av && av.setCamera) av.setCamera('close');
    setTimeout(function () { var a2 = avatar();
      if (a2 && a2.setCamera && !state.duet) a2.setCamera('idle'); }, 12000);
    say((duet ? 'Duet time! ' + c.name + ' and I, together! ' : '') + SOLOS[id][1] +
      (who && who !== 'chat' ? ' Requested by ' + who + '!' : ''),
      { who: SOLOS[id][0], emotion: 'happy', action: duet ? 'mic' : 'dance', pri: 2 });
    burst(c.x, c.y - 80, 60, ['#facc15', '#f472b6', '#67e8f9'], ['note', 'star', 'heart']);
    addStar(8); sfx('win'); storyTick(2); updateHud();
  }
  // ---- raid / host welcome
  function raidWelcome(name, count) {
    state.raidCount += 1;
    summon(['mochi', 'bolt', 'fern', 'hoot']);
    for (var i = 0; i < 5; i++) {
      walkIn({ name: name + ' crew ' + (i + 1), photoUrl: '' }, 'follow');
    }
    say('RAID! ' + name + ' brought the whole crew' +
      (count ? ' — ' + count + ' new stars' : '') +
      '! Welcome to Starlight Café, everybody find a seat, songs are on me!',
      { emotion: 'surprised', action: 'cheer', pri: 3 });
    burst(540, 700, 140, ['#67e8f9', '#f472b6', '#facc15', '#fff'],
      ['star', 'heart', 'rect', 'note']);
    award(name, 'raider'); addStar(25); storyTick(3); sfx('win');
    var av = avatar(); if (av) av.punch(1);
  }
  // ---- fan spotlight: a recent chatter gets their moment
  function fanSpotlight(who) {
    var pool = state.recentChatters.filter(function (n) {
      return n.toLowerCase() !== String(who || '').toLowerCase(); });
    if (!pool.length) pool = state.recentChatters.slice();
    if (!pool.length) {
      say('Spotlight needs chatters first — say hi in chat, then comment SPOTLIGHT!',
        { emotion: 'relaxed', action: 'wave', pri: 1 });
      return;
    }
    var name = pick(pool);
    state.spotlightCount += 1;
    var reg = loyalty(name, 15, true); award(name, 'spotlight');
    walkIn({ name: name, photoUrl: '' }, 'follow');
    summon(['mochi', 'fern']);
    say('🌟 FAN SPOTLIGHT: ' + name + '! Our ' + levelOf(reg.points) +
      ' with ' + reg.points + ' café points — everybody send ' + name +
      ' some love in chat!', { emotion: 'happy', action: 'kiss', pri: 3 });
    hearts(540, 860, 22);
    burst(540, 760, 70, ['#fde68a', '#f9a8d4', '#fff'], ['star', 'heart']);
    addFloat(300, 720, '🌟 ' + name, '#fde68a', 50);
    addHype(10); sfx('win'); storyTick(1);
    var av = avatar(); if (av) av.punch(0.7);
  }
  // ---- HELP command card (audience onboarding + host reference)
  function showHelp() {
    el.help.classList.remove('hidden');
    state.helpUntil = now() + 12000;
    say('Café commands on screen! SONG, GAME, POLL, SPOTLIGHT, CLAIM — chat runs the show!',
      { emotion: 'happy', action: 'point', pri: 1 });
  }
  // ---- daily CLAIM reward (retention, persisted per regular)
  function dailyClaim(name) {
    var r = loyalty(name, 0, true);
    var today = new Date().toDateString();
    if (r.lastClaimDay === today) {
      say(name + ', you already claimed today — come back tomorrow for more sparkle points!',
        { emotion: 'relaxed', action: 'shrug' });
      return;
    }
    r.lastClaimDay = today; state.claims += 1;
    loyalty(name, 20, true); save();
    say('Daily claim! ' + name + ' gets +20 café points' +
      (hypeMult() > 1 ? ' — hype multiplied, even sweeter!' : '') +
      ' Comment CLAIM every day you visit!',
      { emotion: 'happy', action: 'heart', pri: 2 });
    hearts(540, 900, 12); addHype(4); sfx('gift');
  }

  // ---- pass 5 depth: froth charge / show-mood vote / steam-leak hazard /
  // refill comeback / golden bean + shield / backstage crew XP.
  // Distinct from existing systems: hype (points mult), star meter
  // (encore), tip jar, combo, regulars levels/badges/streaks/CLAIM,
  // setlist+poll votes, duet, spotlight. Crew XP is earned ONLY from
  // depth verbs (backstage ranks), never from ordinary chat/gifts, so
  // it does not duplicate regulars loyalty. Depth words are exact-match
  // intercepted before feed/vote/mini/duet/command handling: they never
  // queue a request, never enter the feed and are never read aloud.
  // Words checked against SONG/DANCE/JOKE/FORTUNE/ORDER/GAME/POLL/
  // SPOTLIGHT/HELP/CLAIM/THEME/SOLO/DUET/RAID/FINALE/PHOTO/BOARD/
  // OUTFIT/SEASON and all 24 song titles (exact match only, so
  // "SONG electric" still title-requests Electric Eclair).
  var CREW_KEY = TikLive.roomKey('122-starlight-cafe-crew');
  var CREW_RANKS = [[0, 'Froth Rookie'], [10, 'Barista Buddy'],
    [25, 'Stagehand'], [50, 'Show Runner'], [90, 'Café Producer']];
  function crewRank(xp) { var r = CREW_RANKS[0][1];
    CREW_RANKS.forEach(function (x) { if (xp >= x[0]) r = x[1]; }); return r; }
  function loadCrew() {
    try { return JSON.parse(window.localStorage.getItem(CREW_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  var depth = null;
  function freshDepth(keepCrew) {
    return { charge: 0, frothClaims: 0, overflows: 0, shield: false,
      shieldedPenalties: 0, goldenPending: 0, beanClaims: 0, giftsSeen: 0,
      mode: null, modeUntil: 0, votes: { acoustic: 0, synth: 0 },
      voters: {}, voteXp: {}, hazardActive: false, hazardUntil: 0,
      hazardAt: now() + 45000, hazards: 0, hazardWins: 0, chant: {},
      chantCount: 0, steady: {}, steadyCount: 0, steadyWins: 0,
      hazardCooldownUntil: 0, comebackCount: null, comebackTarget: null,
      comebackVoters: {}, comebackUsed: false, comebackWins: 0,
      banked: null, crew: keepCrew ? depth.crew : loadCrew() };
  }
  depth = freshDepth(false);
  function depthDelta() {
    if (depth.mode === 'acoustic') return { starMult: 1.25, queueGapMult: 1.15 };
    if (depth.mode === 'synth') return { starMult: 0.85, queueGapMult: 0.7 };
    return { starMult: 1, queueGapMult: 1 };
  }
  function topCrew() {
    var best = null;
    Object.keys(depth.crew).forEach(function (k) {
      var c = depth.crew[k]; if (!best || c.xp > best.xp) best = c; });
    return best ? { name: best.name, xp: best.xp, rank: crewRank(best.xp) } : null;
  }
  function crewXP(name, pts) {
    var key = String(name || 'Viewer').toLowerCase();
    var c = depth.crew[key] || (depth.crew[key] = { name: name, xp: 0 });
    var before = crewRank(c.xp);
    c.xp += pts; c.name = name;
    try { window.localStorage.setItem(CREW_KEY, JSON.stringify(depth.crew)); }
    catch (e) { /* storage full/blocked: crew XP session-only */ }
    if (crewRank(c.xp) !== before) {
      addFloat(540, 760, '🎬 ' + name + ' · ' + crewRank(c.xp) + '!', '#a5f3fc', 40);
      feed('🎬', name + ' backstage rank: ' + crewRank(c.xp));
    }
    renderDepth();
    return c;
  }
  function renderDepth() {
    var strip = document.getElementById('depth-strip');
    if (!strip) return;
    document.getElementById('d-froth').textContent =
      '🥛 Froth ' + Math.round(depth.charge) + '/100' +
      (depth.shield ? ' 🛡' : '');
    document.getElementById('d-froth-fill').style.width =
      Math.min(100, depth.charge) + '%';
    strip.classList.toggle('hot', depth.charge >= 60 || depth.hazardActive);
    var ctxText;
    if (depth.hazardActive) ctxText = '💨 STEAM LEAK! VENT ×3 (' + depth.steadyCount + '/3) — queue paused!';
    else if (depth.goldenPending > 0) ctxText =
      '🫘 GOLDEN BEAN! Comment BEAN — shield + queue jump!';
    else if (depth.comebackCount !== null) ctxText = '↩ REFILL ×3 (' +
      depth.comebackCount + '/3) lifts ' + depth.comebackTarget + ' to front!';
    else if (depth.charge >= 60) ctxText =
      '🥛 FROTH READY! Comment FROTH before 100 boils over!';
    else if (depth.mode) ctxText = (depth.mode === 'acoustic'
      ? '🎻 ACOUSTIC set — star gains +25%, queue relaxed'
      : '🎹 SYNTH set — queue 30% faster') + ' · ACOUSTIC/SYNTH vote';
    else ctxText = 'FROTH@60 · ACOUSTIC/SYNTH · VENT · REFILL · BEAN';
    document.getElementById('d-context').textContent = ctxText;
    var top = topCrew();
    document.getElementById('d-crew').textContent = top
      ? '🎬 ' + top.name + ' · ' + top.rank : '';
  }
  function priorityFront(name, kind) {
    var i = state.queue.findIndex(function (q) {
      return q.name.toLowerCase() === String(name).toLowerCase(); });
    if (i >= 0) {
      var entry = state.queue.splice(i, 1)[0];
      entry.golden = true; state.queue.unshift(entry); renderQueue();
      return 'front';
    }
    depth.banked = { name: name, kind: kind };
    return 'banked';
  }
  function boilOver() {
    depth.overflows += 1; depth.charge = 0;
    if (depth.shield) {
      depth.shield = false; depth.shieldedPenalties += 1;
      say('BOIL-OVER! But the golden bean shield absorbed it — star meter safe, café saved!',
        { emotion: 'surprised', action: 'cheer', pri: 2 });
      burst(540, 720, 60, ['#facc15', '#fff7cc', '#67e8f9'], ['star', 'circle']);
    } else {
      // floored penalty: star halved but never below 10 (queue, songs,
      // tip jar, regulars and badges are never touched)
      if (state.star > 10) state.star = Math.max(10, Math.floor(state.star / 2));
      state.hype = Math.max(0, state.hype - 15);
      state.hypeTier = hypeTierName();
      say('BOIL-OVER! The froth hit 100 unclaimed — steam everywhere, star meter halved! Claim FROTH at 60 next time!',
        { emotion: 'surprised', action: 'shrug', pri: 2 });
      burst(300, 900, 70, ['#e0f2fe', '#ffffff', '#bae6fd'], ['circle', 'star']);
      sfx('drum');
    }
    updateHud(); renderDepth();
  }
  function addCharge(n) {
    if (!n || n <= 0) return;
    depth.charge += n;
    if (depth.charge >= 100) boilOver(); else renderDepth();
  }
  function frothWord(name) {
    if (depth.charge < 60) { addCharge(6); return; } // pump the frother
    depth.frothClaims += 1; depth.charge = 0;
    crewXP(name, 10);
    var where = priorityFront(name, 'froth');
    if (state.duet) feedDuet(name, 25);
    addStar(15);
    say('FROTH RUSH! ' + name + ' claimed the froth — ' +
      (where === 'front' ? 'their request jumps to the front of the queue!'
        : 'their next request jumps the queue!') + ' Star meter surges!',
      { emotion: 'happy', action: 'cheer', pri: 2 });
    burst(540, 800, 80, ['#67e8f9', '#f9a8d4', '#facc15'], ['star', 'heart', 'circle']);
    sfx('win'); storyTick(1); updateHud(); renderDepth();
  }
  function moodVote(name, side) {
    var key = name.toLowerCase();
    if (depth.voters[key] === side) return; // duplicate: no-op
    if (depth.voters[key]) depth.votes[depth.voters[key]] -= 1; // switch
    depth.voters[key] = side; depth.votes[side] += 1;
    if (!depth.voteXp[key]) { depth.voteXp[key] = 1; crewXP(name, 2); }
    if (depth.votes[side] >= 3) {
      depth.mode = side; depth.modeUntil = now() + 45000;
      depth.votes = { acoustic: 0, synth: 0 }; depth.voters = {}; depth.voteXp = {};
      say(side === 'acoustic'
        ? 'ACOUSTIC SET! Chat voted cozy — star gains +25% for 45 seconds, queue takes it easy!'
        : 'SYNTH SET! Chat voted electric — requests perform 30% faster for 45 seconds!',
        { emotion: 'surprised', action: 'dance', pri: 2 });
      summon(side === 'acoustic' ? ['fern', 'hoot'] : ['bolt', 'mochi']);
      burst(540, 760, 70, side === 'acoustic'
        ? ['#fbcfe8', '#fde68a', '#fff'] : ['#22d3ee', '#f472b6', '#a5b4fc'],
        ['note', 'star']);
      sfx('win'); storyTick(1);
    }
    renderDepth();
  }
  function startHazard(source) {
    if (depth.hazardActive) return;
    depth.hazardActive = true; depth.hazardUntil = now() + 8000;
    depth.steady = {}; depth.steadyCount = 0; depth.chant = {}; depth.chantCount = 0;
    depth.hazards += 1;
    summon(['mochi']);
    say('STEAM LEAK! The espresso machine is hissing — comment VENT, three of you, before it blows the queue pause longer!',
      { who: 'MOCHI 🐱', emotion: 'surprised', action: 'point', pri: 3 });
    burst(220, 900, 60, ['#e0f2fe', '#ffffff'], ['circle']);
    sfx('drum'); renderDepth();
  }
  function endHazard() {
    depth.hazardActive = false; depth.steady = {}; depth.steadyCount = 0;
    depth.hazardCooldownUntil = now() + 15000;
    depth.hazardAt = now() + 50000;
    renderDepth();
  }
  function hissWord(name) {
    if (depth.hazardActive || now() < depth.hazardCooldownUntil) return;
    var key = name.toLowerCase();
    if (depth.chant[key]) return;
    depth.chant[key] = 1; depth.chantCount += 1;
    if (depth.chantCount >= 3) startHazard('chant'); else renderDepth();
  }
  function ventWord(name) {
    if (!depth.hazardActive) return;
    var key = name.toLowerCase();
    if (depth.steady[key]) return;
    depth.steady[key] = 1; depth.steadyCount += 1;
    crewXP(name, 5);
    if (depth.steadyCount >= 3) {
      depth.steadyWins += 1; endHazard();
      if (state.queue.length) { state.queue[0].golden = true; renderQueue(); }
      say('VENTED! Steam leak sealed by chat — queue rolling again, front request goes golden!',
        { emotion: 'happy', action: 'cheer', pri: 2 });
      burst(300, 860, 70, ['#67e8f9', '#facc15', '#fff'], ['star', 'circle']);
      sfx('win'); storyTick(1);
      addCharge(10); // sealing steam feeds the frother (can trip boil-over)
      pumpQueue();
    } else renderDepth();
  }
  function checkComeback() {
    if (depth.comebackUsed && state.queue.length === 0) depth.comebackUsed = false;
    if (depth.comebackCount !== null &&
        !state.queue.some(function (q) { return q.name === depth.comebackTarget; })) {
      depth.comebackCount = null; depth.comebackTarget = null; depth.comebackVoters = {};
    }
    if (depth.comebackCount === 0 && state.queue.length >= 4) {
      depth.comebackTarget = state.queue[state.queue.length - 1].name;
    }
    if (!depth.comebackUsed && depth.comebackCount === null &&
        state.queue.length >= 4) {
      depth.comebackCount = 0;
      depth.comebackTarget = state.queue[state.queue.length - 1].name;
      depth.comebackVoters = {};
      feed('↩', 'REFILL ×3 lifts ' + depth.comebackTarget + ' to the front!');
    }
    renderDepth();
  }
  function refillWord(name) {
    if (depth.comebackCount === null) return;
    var key = name.toLowerCase();
    if (depth.comebackVoters[key]) return;
    depth.comebackVoters[key] = 1; depth.comebackCount += 1;
    crewXP(name, 10);
    if (depth.comebackCount >= 3) {
      var target = depth.comebackTarget;
      depth.comebackCount = null; depth.comebackTarget = null;
      depth.comebackVoters = {}; depth.comebackUsed = true;
      depth.comebackWins += 1;
      priorityFront(target, 'refill');
      say('REFILL! Chat lifted ' + target + ' from the back of the queue straight to the front — café kindness!',
        { emotion: 'happy', action: 'heart', pri: 2 });
      hearts(540, 860, 18); sfx('win'); storyTick(1);
    }
    renderDepth();
  }
  function beanWord(name) {
    if (depth.goldenPending <= 0) return;
    depth.goldenPending -= 1; depth.beanClaims += 1;
    depth.shield = true;
    crewXP(name, 15);
    var where = priorityFront(name, 'bean');
    say('GOLDEN BEAN claimed by ' + name + '! Boil-over shield up, and ' +
      (where === 'front' ? 'their request jumps to the front!'
        : 'their next request jumps the queue!'),
      { emotion: 'surprised', action: 'spin', pri: 2 });
    burst(540, 780, 80, ['#facc15', '#fff7cc', '#f59e0b'], ['star', 'rect']);
    sfx('win'); storyTick(1); renderDepth();
  }
  var DEPTH_WORDS = { froth: frothWord, acoustic: function (n) { moodVote(n, 'acoustic'); },
    synth: function (n) { moodVote(n, 'synth'); }, hiss: hissWord,
    vent: ventWord, refill: refillWord, bean: beanWord };
  function depthIntercept(name, text) {
    var m = String(text || '').trim().toLowerCase().match(
      /^(froth|acoustic|synth|hiss|vent|refill|bean)[!.]*$/);
    if (!m) return false;
    DEPTH_WORDS[m[1]](name);
    return true;
  }
  function depthTick() {
    if (depth.mode && now() >= depth.modeUntil) {
      depth.mode = null; depth.modeUntil = 0; renderDepth();
    }
    if (depth.hazardActive && now() >= depth.hazardUntil) {
      depth.hazardWins += 1;
      depth.charge = Math.max(0, depth.charge - 15);
      state.hype = Math.max(0, state.hype - 15);
      state.hypeTier = hypeTierName();
      endHazard();
      say('The steam leak blew itself out — froth and hype took the hit, queue is safe. VENT faster next time!',
        { emotion: 'relaxed', action: 'shrug', pri: 2 });
      updateHud(); pumpQueue();
    } else if (!depth.hazardActive && now() >= depth.hazardAt) {
      startHazard('periodic');
    }
    checkComeback();
    // VIP banner shifts right while a left-column card is up
    if (!el.vip.classList.contains('hidden')) {
      el.vip.classList.toggle('sc-vip-side',
        !!(state.vote || state.poll || state.mini || state.boardUntil ||
           state.helpUntil));
    }
  }

  // ---- countdown shows: photo mode + grand finale
  function startCountdown(kind, who) {
    if (state.countdown) return;
    state.countdown = { kind: kind, who: who, n: kind === 'finale' ? 10 : 3,
      nextAt: now() + 1000 };
    el.cd.classList.remove('hidden');
    document.body.classList.add('sc-counting');
    renderCountdown();
    if (kind === 'photo') {
      el.photo.classList.remove('hidden');
      say('Photo mode! Everybody pose — ' + who + ', smile for the café wall!',
        { emotion: 'happy', action: 'heart', pri: 2 });
      var av = avatar(); if (av && av.setCamera) av.setCamera('close');
    } else {
      say('Grand finale countdown! Chat, count with me — ten seconds to sparkle!',
        { emotion: 'surprised', action: 'cheer', pri: 3 });
      summon(['mochi', 'bolt', 'fern', 'hoot'], 40000);
    }
    sfx('tick');
  }
  function renderCountdown() {
    var c = state.countdown; if (!c) return;
    el.cd.innerHTML = '';
    el.cd.appendChild(document.createTextNode(String(c.n)));
    var small = document.createElement('small');
    small.textContent = c.kind === 'finale' ? '🎆 GRAND FINALE' : '📸 SAY SPARKLE!';
    el.cd.appendChild(small);
  }
  function finishCountdown() {
    var c = state.countdown; state.countdown = null;
    el.cd.classList.add('hidden');
    document.body.classList.remove('sc-counting');
    if (c.kind === 'photo') {
      el.flash.classList.remove('hidden');
      el.flash.style.animation = 'none'; void el.flash.offsetWidth;
      el.flash.style.animation = '';
      setTimeout(function () { el.flash.classList.add('hidden'); }, 600);
      var top = topRegular();
      document.getElementById('sc-photo-caption').textContent =
        '⭐ Starlight Café · ' + new Date().toLocaleDateString() +
        (top ? ' · top regular ' + top.name : '') + ' · screenshot me!';
      state.photoUntil = now() + 6000;
      say('Got it! Café wall photo saved in our hearts — screenshot it, chat!',
        { emotion: 'happy', action: 'heart', pri: 2 });
      burst(540, 760, 70, ['#ffffff', '#f9a8d4', '#fde68a'], ['star', 'heart']);
      sfx('win');
      var av = avatar(); if (av && av.setCamera) av.setCamera('idle');
    } else {
      state.finaleCount += 1; save();
      depth.comebackUsed = false; checkComeback(); // new rush after finale
      say('GRAND FINALE! Whole band, whole chat, one giant chorus — thank you for tonight, café family!',
        { emotion: 'happy', action: 'dance', pri: 3 });
      startEncore();
      burst(540, 650, 180, ['#facc15', '#f472b6', '#67e8f9', '#fff', '#a5b4fc'],
        ['star', 'heart', 'rect', 'note', 'circle']);
      showBoard(12000); storyTick(6);
    }
  }

  // ---------------------------------------------------------- show actions
  function doSong(name, forcedSong, genre, dedicate) {
    var song = forcedSong || (genre && GENRES[genre] ? pick(GENRES[genre]) : pick(SONGS));
    state.songs += 1;
    if (state.setlist.indexOf(song) < 0) state.setlist.push(song);
    summon(['bolt', 'fern']);
    var sr = loyalty(name, 0, true); sr.songs = (sr.songs || 0) + 1;
    if (sr.songs >= 5) award(name, 'songFan');
    if (dedicate) {
      state.dedications += 1; award(name, 'dedicator');
      hearts(540, 900, 16);
    }
    say(name + ' requested a ' + (genre ? genre + ' ' : '') + 'song' +
      (dedicate ? ' — dedicated to ' + dedicate + '! 💌 ' + dedicate +
        ', this one is for you!' : '!') +
      ' This one is "' + song + '"! Chat, SING!',
      { emotion: 'happy', action: dedicate ? 'kiss' : 'mic', pri: 1 });
    addHype(6);
    startDuet();
    burst(540, 760, 46, ['#f9a8d4', '#facc15', '#a5b4fc'], ['note', 'star']);
    TikLive.audio.fanfare(); save(); updateHud();
  }
  function doDance(name) {
    state.dances += 1;
    summon(['mochi', 'bolt', 'fern']);
    say('Dance break for ' + name + '! Everybody move — yes, even you, Professor Hoot!',
      { emotion: 'happy', action: 'dance', pri: 1 });
    burst(540, 820, 52, ['#f472b6', '#67e8f9', '#facc15'], ['star', 'heart', 'circle']);
    TikLive.audio.chaChing(); updateHud();
  }
  function doJoke(name) {
    summon(['mochi']);
    say('Okay ' + name + ', café joke time! ' + pick(JOKES),
      { emotion: 'happy', action: 'cheer', pri: 1 });
    TikLive.audio.pop(); updateHud();
  }
  function doFortune(name) {
    summon(['hoot']);
    var h = hashOf(name + new Date().toDateString());
    say('Professor Hoot, a fortune for ' + name + '! ' + FORTUNES[h % FORTUNES.length] +
      ' Lucky color: ' + LUCKY.color[h % LUCKY.color.length] + '. Lucky item: ' +
      LUCKY.item[(h >> 3) % LUCKY.item.length] + '.',
      { who: 'PROF. HOOT 🦉', emotion: 'surprised', action: 'think', pri: 1 });
    burst(790, 1150, 30, ['#c4b5fd', '#facc15', '#fff'], ['star', 'circle']);
    TikLive.audio.pop(); updateHud();
  }
  function doOrder(name) {
    summon(['mochi']);
    var item = pick(ORDERS);
    var isNew = state.menuGot.indexOf(item) < 0;
    if (isNew) state.menuGot.push(item);
    var rarity = hashOf(item + name) % 10 === 0 ? '🌟 SECRET MENU' :
      hashOf(item) % 3 === 0 ? '✨ Rare' : 'Classic';
    var reg = state.regulars[String(name).toLowerCase()];
    say('Order up! Mochi is making ' + name + ' a ' + item + ' (' + rarity + ')' +
      (reg && reg.points >= 30 ? ' — regulars discount, extra sparkle!' : '. On the house, superstar!') +
      ' Menu collection: ' + state.menuGot.length + '/' + ORDERS.length + (isNew ? ' — new item!' : ''),
      { emotion: 'happy', action: 'wave', pri: 1 });
    addFloat(300, 1010, '🧾 ' + item, '#fbcfe8', 34); save();
    hearts(200, 1050, 8);
    TikLive.audio.pop(); updateHud();
  }
  function startEncore() {
    state.encoreUntil = now() + SETTINGS.encoreSec * 1000;
    state.star = 0;
    summon(['mochi', 'bolt', 'fern', 'hoot'], SETTINGS.encoreSec * 1000 + 5000);
    say('ENCORE TIME! The star meter is full — whole band, dance party, let us gooo!',
      { emotion: 'happy', action: 'dance', pri: 3 });
    burst(540, 700, 120, ['#facc15', '#f472b6', '#67e8f9', '#fff'],
      ['star', 'heart', 'rect', 'note']);
    var av = avatar(); if (av) av.punch(0.8);
    TikLive.audio.fanfare(); renderCast(); updateHud();
  }
  function addStar(amount) {
    if (encoreActive()) return;
    state.star = Math.min(SETTINGS.starGoal,
      state.star + amount * depthDelta().starMult);
    if (state.star >= SETTINGS.starGoal) startEncore();
    updateHud();
  }
  function vipCeremony(viewer, giftName) {
    state.vips += 1; state.vipNo += 1;
    el.vipNo.textContent = 'No. ' + String(state.vipNo).padStart(4, '0');
    el.vipName.textContent = viewer.name;
    el.vipTitle.textContent = TITLES[hashOf(viewer.name) % TITLES.length];
    var reg = state.regulars[String(viewer.name).toLowerCase()];
    el.vipGift.textContent = giftName + (reg ? ' · ' + levelOf(reg.points) +
      ' · ' + reg.points + ' pts' : '') +
      (state.combo >= 2 ? ' · combo ×' + state.combo : '');
    el.vipFace.innerHTML = TikLive.avatarHTML(viewer, 150);
    el.vip.classList.remove('hidden');
    setTimeout(function () { el.vip.classList.add('hidden'); }, 5200);
    save(); updateHud();
  }

  // ---------------------------------------------------------- events
  function viewerOf(ev) {
    return { name: String((ev.viewer && ev.viewer.name) || 'Viewer'),
             photoUrl: (ev.viewer && ev.viewer.photoUrl) || '',
             platform: ev.platform || 'tiktok' };
  }
  TikLive.on('comment', function (ev) {
    var text = String(ev.text || '').trim();
    if (text.length < 2 && !(/^[0-9]$/.test(text) && (state.vote || state.mini || state.poll))) return;
    var viewer = viewerOf(ev);
    state.comments += 1;
    if (state.recentChatters.indexOf(viewer.name) < 0) {
      state.recentChatters.push(viewer.name);
      if (state.recentChatters.length > 24) state.recentChatters.shift();
    }
    if (depthIntercept(viewer.name, text)) { updateHud(); return; }
    feed(viewer.name, text);
    addCharge(3);
    addHype(3);
    loyalty(viewer.name, 1, true);
    var low = text.toLowerCase();
    streakTouch(viewer.name);
    if (state.vote && /^[12]$/.test(low.trim())) { castVote(viewer.name, Number(low.trim())); return; }
    if (state.poll && /^[12]$/.test(low.trim())) {
      var pk = viewer.name.toLowerCase();
      if (!state.poll.voters[pk]) { state.poll.voters[pk] = 1;
        if (low.trim() === '1') state.poll.va += 1; else state.poll.vb += 1;
        loyalty(viewer.name, 2, true); award(viewer.name, 'pollVoter'); renderPoll(); sfx('tick'); }
      return; }
    if (state.mini && miniGuess(viewer.name, text)) return;
    if (state.duet && /\b(sing|la+|na+|harmony)\b|🎤|🎵|♪/.test(low)) {
      feedDuet(viewer.name, 7); hearts(540, 980, 2); return;
    }
    var gameCmd = low.match(/\bgame\s*(chain|guess|lyric|order)?\b/);
    if (gameCmd) {
      if (cooldowns.check('mini', 20000)) startMini(viewer.name, gameCmd[1]);
      return;
    }
    var themeCmd = low.match(/\btheme\s*(sakura|neon|winter|golden|starlight)?\b/);
    if (themeCmd) {
      if (!cooldowns.check('theme', 15000)) return;
      var idx = themeCmd[1] ? THEMES.findIndex(function (t) { return t.id === themeCmd[1]; })
        : state.themeIdx + 1;
      applyTheme(idx, true, viewer.name);
      return;
    }
    var soloCmd = low.match(/\b(solo|duet)\s*(mochi|bolt|fern|hoot)?\b/);
    if (soloCmd && !/sing/.test(low)) {
      if (!cooldowns.check('solo:' + viewer.name.toLowerCase(), 9000)) return;
      enqueue.genre = soloCmd[2] || pick(['mochi', 'bolt', 'fern', 'hoot']);
      enqueue('solo', viewer.name);
      var lastQ = state.queue[state.queue.length - 1];
      if (lastQ && lastQ.type === 'solo') lastQ.duet = soloCmd[1] === 'duet';
      return;
    }
    if (/\bpoll\b/.test(low)) {
      if (cooldowns.check('poll', 20000)) startPoll(viewer.name); return; }
    if (/\bphoto\b/.test(low)) {
      if (cooldowns.check('photo', 20000)) startCountdown('photo', viewer.name); return; }
    if (/\b(board|leaderboard|rankings?)\b/.test(low)) { showBoard(); return; }
    if (/\bfinale\b/.test(low)) {
      if (cooldowns.check('finale', 60000)) startCountdown('finale', viewer.name); return; }
    if (/\boutfit\b/.test(low)) { cycleOutfit(viewer.name); return; }
    if (/\bseason\b/.test(low)) {
      if (cooldowns.check('season', 20000)) applyEvent(state.eventIdx + 1, true, viewer.name);
      return; }
    if (/\braid\b/.test(low)) {
      if (cooldowns.check('raid', 60000)) raidWelcome(viewer.name, 0); return; }
    if (/\b(help|commands|menu)\b/.test(low)) {
      if (cooldowns.check('help', 15000)) showHelp(); return; }
    if (/\bspotlight\b/.test(low)) {
      if (cooldowns.check('spotlight', 45000)) fanSpotlight(viewer.name); return; }
    if (/\bclaim\b/.test(low)) { dailyClaim(viewer.name); return; }
    var dedCmd = text.match(/\b(?:song\s+(?:for|to)|dedicate(?:\s+\w+)?\s+to)\s+@?([A-Za-z0-9_ ]{2,24})/i);
    if (dedCmd) {
      if (!cooldowns.check('cmd:' + viewer.name.toLowerCase(), SETTINGS.commentCooldownMs)) return;
      enqueue.dedicate = dedCmd[1].trim().replace(/\s+/g, ' ');
      enqueue('song', viewer.name); return;
    }
    var titleCmd = low.match(/\bsong\s+([a-z][a-z ]{2,28})\b/);
    if (titleCmd && !/^(jazz|pop|ballad|dance|please|time|vote|encore)$/.test(titleCmd[1].trim())) {
      var frag = titleCmd[1].trim();
      var found = SONGS.filter(function (t) {
        return t.toLowerCase().indexOf(frag) >= 0 ||
          frag.split(' ').some(function (w) {
            return w.length > 3 && t.toLowerCase().indexOf(w) >= 0; });
      })[0];
      if (found) {
        if (!cooldowns.check('cmd:' + viewer.name.toLowerCase(), SETTINGS.commentCooldownMs)) return;
        enqueue.songTitle = found; enqueue('song', viewer.name); return;
      }
    }
    var genreCmd = low.match(/\bsong\s*(jazz|pop|ballad|dance)\b/);
    if (genreCmd) {
      if (!cooldowns.check('cmd:' + viewer.name.toLowerCase(), SETTINGS.commentCooldownMs)) return;
      enqueue.genre = genreCmd[1]; enqueue('song', viewer.name); return;
    }
    var cmd = low.match(/\b(song|dance|joke|fortune|order)\b/);
    if (cmd) {
      if (!cooldowns.check('cmd:' + viewer.name.toLowerCase(), SETTINGS.commentCooldownMs)) return;
      enqueue(cmd[1], viewer.name);
      return;
    }
    for (var i = 0; i < REACT.length; i++) {
      if (REACT[i][0].test(low)) {
        if (!cooldowns.check('react:' + viewer.name.toLowerCase(), 6000)) return;
        say(REACT[i][1].replace('{name}', viewer.name),
          { emotion: REACT[i][2], action: REACT[i][3] });
        hearts(540, 900, 4);
        return;
      }
    }
    // free chat: Gigi reads it aloud (throttled; text already profanity-masked by engine gate)
    if (now() - state.lastReadAt >= SETTINGS.readChatEveryMs && text.length <= 90) {
      state.lastReadAt = now();
      say(viewer.name + ' says: "' + text + '" — love it, keep chatting!',
        { emotion: 'happy', action: 'point' });
    }
    updateHud();
  });

  var likeMeter = TikLive.createLikeMeter(800, function (batch) {
    state.likes += batch;
    addCharge(Math.floor(batch / 10));
    addHype(Math.min(6, batch * 0.03));
    if (state.duet) feedDuet(null, Math.min(4, batch * 0.04));
    addStar(batch * SETTINGS.starPerLike);
    updateHud();
  });
  TikLive.on('like', function (ev) {
    likeMeter.add(ev.count || 1);
    if ((ev.count || 1) >= 10) hearts(420, 900, 3);
  });

  TikLive.on('gift', function (ev) {
    var viewer = viewerOf(ev);
    var coins = ev.coins || 0;
    var giftName = ev.giftName || 'a gift';
    state.gifts += 1;
    depth.giftsSeen += 1;
    addCharge(coins >= 500 ? 14 : coins >= 100 ? 10 : 6);
    if (depth.giftsSeen % 5 === 0) {
      depth.goldenPending += 1;
      addFloat(540, 640, '🫘 GOLDEN BEAN! Comment BEAN!', '#fde68a', 44);
      feed('🫘', 'Golden bean dropped — comment BEAN!');
      renderDepth();
    }
    var combo = giftCombo(viewer.name);
    loyalty(viewer.name, Math.max(2, Math.round(coins / 20)), true);
    var regG = state.regulars[viewer.name.toLowerCase()];
    if (regG) regG.gifts += 1;
    walkIn(viewer, 'gift'); giftAccessory(coins, giftName, viewer.name);
    award(viewer.name, 'firstGift'); if (combo >= 3) award(viewer.name, 'combo3');
    if (coins >= 500) award(viewer.name, 'vip');
    sfx('gift'); storyTick(coins >= 500 ? 3 : 1);
    addHype(Math.min(25, 4 + coins / 20));
    var av = avatar();
    if (coins >= 500) { // large: full band + VIP ceremony + party
      summon(['mochi', 'bolt', 'fern', 'hoot']);
      vipCeremony(viewer, giftName + ' · ' + TikLive.fmtNum(coins) + ' coins');
      say('WOW! ' + viewer.name + ' sent ' + giftName + '! VIP card, whole band, ENCORE energy — thank you, superstar!',
        { emotion: 'surprised', action: 'spin', pri: 3 });
      burst(540, 700, 130, ['#facc15', '#f472b6', '#fff', '#67e8f9'],
        ['star', 'heart', 'rect', 'note']);
      addFloat(540, 430, '👑 VIP ' + viewer.name + '!', '#fde68a', 56);
      if (av) av.punch(1);
      addStar(30 + combo * 2); addTip(coins, viewer.name);
      TikLive.audio.fanfare();
    } else if (coins >= 100) { // medium: band joins + dance
      summon(['bolt', 'fern', 'mochi']);
      state.dances += 1;
      say(viewer.name + ' sent ' + giftName + '! Band, on stage — dance break, thank you!',
        { emotion: 'happy', action: 'dance', pri: 2 });
      burst(540, 780, 70, ['#f9a8d4', '#facc15', '#a5b4fc'], ['star', 'note', 'heart']);
      addFloat(540, 460, '🎁 ' + viewer.name + ' · ' + giftName, '#fbcfe8', 44);
      if (av) av.punch(0.6);
      addStar(15 + combo); addTip(coins, viewer.name);
      TikLive.audio.chaChing();
    } else { // small: Mochi + hearts
      summon(['mochi']);
      say('Thank you ' + viewer.name + ' for the ' + giftName + '! Mochi sends you a heart latte!',
        { emotion: 'happy', action: 'cheer', pri: 2 });
      hearts(540, 820, 14);
      addFloat(540, 480, '💗 ' + viewer.name, '#f9a8d4', 42);
      if (av) av.punch(0.35);
      addStar(6 + combo); addTip(coins, viewer.name);
      TikLive.audio.chaChing();
    }
    renderCast(); updateHud();
  });

  function ambientJoin(ev, kind) {
    var viewer = viewerOf(ev);
    state.joins += 1;
    addCharge(kind === 'join' ? 1 : 5);
    var reg = loyalty(viewer.name, kind === 'join' ? 1 : 8, true); streakTouch(viewer.name);
    reg.visits += kind === 'join' ? 1 : 0;
    walkIn(viewer, kind);
    hearts(540, 950, kind === 'join' ? 2 : 6);
    if (kind === 'join' && reg.visits > 1 && reg.points >= 30 &&
        cooldowns.check('welcome:' + viewer.name.toLowerCase(), 300000)) {
      say('Welcome back, ' + viewer.name + '! Our ' + levelOf(reg.points) +
        ' returns — Mochi saved your seat!',
        { emotion: 'happy', action: 'heart', pri: 1 });
    }
    if (kind !== 'join') {
      say(viewer.name + (kind === 'follow' ? ' just followed the café! Welcome to the starlight family!'
        : ' shared the café! You are a true superstar!'),
        { emotion: 'happy', action: 'wave', pri: 1 });
      addStar(4);
    } else if (cooldowns.check('joinwave', 12000)) {
      var av = avatar(); if (av) av.act('wave', 1800);
    }
    updateHud();
  }
  TikLive.on('join', function (ev) { ambientJoin(ev, 'join'); });
  TikLive.on('follow', function (ev) { ambientJoin(ev, 'follow'); });
  TikLive.on('share', function (ev) { ambientJoin(ev, 'share'); });

  // ---------------------------------------------------------- host voice
  if (window.StarVoice) {
    StarVoice.on('transcript', function (t) {
      el.transcript.classList.remove('hidden');
      el.transcriptText.textContent = t.text;
      if (!t.final) return;
      var low = t.text.toLowerCase();
      var av = avatar(); if (av) av.look(0, 0);
      if (/\braid\b/.test(low)) raidWelcome('our host', 0);
      else if (/\bfinale\b/.test(low)) startCountdown('finale', 'host');
      else if (/\bphoto\b/.test(low)) startCountdown('photo', 'host');
      else if (/\bspotlight\b/.test(low)) fanSpotlight('host');
      else if (/\bhelp|commands\b/.test(low)) showHelp();
      else if (/\bpoll\b/.test(low)) startPoll('host');
      else if (/\bsolo\b/.test(low)) castSolo(pick(['mochi', 'bolt', 'fern', 'hoot']), 'host');
      else if (/\bchain\b/.test(low)) startMini('host', 'chain');
      else if (/\bgame|mini\b/.test(low)) startMini('host');
      else if (/\btheme|vibe\b/.test(low)) applyTheme(state.themeIdx + 1, true, 'Host');
      else if (/\bsing|song\b/.test(low)) enqueue('song', 'our host');
      else if (/\bdance|party|beat\b/.test(low)) enqueue('dance', 'our host');
      else if (/\bfortune\b/.test(low)) enqueue('fortune', 'chat');
      else if (/\bjoke\b/.test(low)) enqueue('joke', 'chat');
      else if (/\border|latte|coffee\b/.test(low)) enqueue('order', 'chat');
      else say('You heard the host, chat! "' + t.text + '" — let us make it happen!',
        { emotion: 'happy', action: 'point', pri: 2 });
    });
    StarVoice.on('status', function (s) {
      if (s === 'stt-live') addFloat(540, 400, '🎙 AssemblyAI live', '#7dd3fc', 40);
      if (s.indexOf('stt-failed') === 0) addFloat(540, 400, '🎙 Mic mock mode', '#fde68a', 40);
    });
  }
  el.voice.addEventListener('click', function () {
    state.voiceOn = !state.voiceOn;
    TikLive.tts.setEnabled(state.voiceOn);
    el.voice.textContent = state.voiceOn ? '🗣 Voice ✓' : '🗣 Voice';
    el.voice.classList.toggle('on', state.voiceOn);
    if (state.voiceOn) {
      say(window.StarVoice && StarVoice.hasBackend()
        ? 'Voice on! AssemblyAI is my voice tonight!'
        : 'Voice on! Browser voice tonight — add a token backend for AssemblyAI!',
        { emotion: 'happy', action: 'wave', pri: 2 });
    }
  });
  el.mic.addEventListener('click', function () {
    state.micOn = !state.micOn;
    el.mic.textContent = state.micOn ? '🎙 Mic ✓' : '🎙 Mic';
    el.mic.classList.toggle('on', state.micOn);
    if (!window.StarVoice) return;
    if (state.micOn) {
      StarVoice.startMic().then(function (mode) {
        if (mode === 'mock') {
          say('Mic is in mock mode — no token backend yet, so I will demo host lines!',
            { emotion: 'relaxed', action: 'point', pri: 2 });
          StarVoice.mockTranscript();
        }
      });
    } else {
      StarVoice.stopMic();
      el.transcript.classList.add('hidden');
    }
  });
  el.avatarBtn.addEventListener('click', function () { el.avatarFile.click(); });
  el.avatarFile.addEventListener('change', function () {
    var f = el.avatarFile.files && el.avatarFile.files[0];
    if (!f || !avatar()) return;
    avatar().loadModel(URL.createObjectURL(f)).then(function () {
      say('New avatar, who dis? I love the new look!', { emotion: 'surprised', action: 'spin', pri: 2 });
    }).catch(function () {
      say('Hmm, that avatar file did not load. Try another VRM!', { emotion: 'sad', pri: 2 });
    });
  });

  el.photoBtn.addEventListener('click', function () { startCountdown('photo', 'host'); });
  el.boardBtn.addEventListener('click', function () { showBoard(); });
  el.finaleBtn.addEventListener('click', function () { startCountdown('finale', 'host'); });
  el.themeBtn.addEventListener('click', function () { applyTheme(state.themeIdx + 1, true); });
  el.gameBtn.addEventListener('click', function () { startMini('host'); });
  el.soundBtn.addEventListener('click', function () {
    setSound(!state.soundOn);
    if (state.soundOn) say('Café jazz on! Bolt mixed this loop himself.',
      { emotion: 'happy', action: 'dance', pri: 1 });
  });
  el.ccBtn.addEventListener('click', function () {
    state.ccMode = (state.ccMode + 1) % 3;
    var sub = document.getElementById('sc-subtitle');
    sub.classList.toggle('cc-large', state.ccMode >= 1);
    sub.classList.toggle('cc-contrast', state.ccMode === 2);
    el.ccBtn.textContent = ['CC', 'CC+', 'CC++'][state.ccMode];
    el.ccBtn.classList.toggle('on', state.ccMode > 0);
  });
  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var k = e.key.toLowerCase();
    if (k === 't') applyTheme(state.themeIdx + 1, true);
    else if (k === 'g') startMini('host');
    else if (k === 's') setSound(!state.soundOn);
    else if (k === 'c') el.ccBtn.click();
    else if (k === 'p') startCountdown('photo', 'host');
    else if (k === 'b') showBoard();
    else if (k === 'f') startCountdown('finale', 'host');
    else if (k === 'h') showHelp();
    else if (k === 'l') fanSpotlight('host');
  });

  // ---------------------------------------------------------- scene art
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  function circle(x, y, r, fill) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fillStyle = fill; ctx.fill();
  }
  function starPath(x, y, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 ? r * 0.45 : r, a = rot + i * Math.PI / 5 - Math.PI / 2;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }
  var STARS = [];
  for (var si = 0; si < 90; si++) {
    STARS.push({ x: (si * 173) % 1080, y: 300 + (si * 97) % 780,
      r: 2 + (si % 4), ph: si * 0.9 });
  }
  function drawScene(t) {
    var th = theme();
    var golden = now() < state.goldenUntil;
    var sky = golden ? THEMES[4].sky : th.sky;
    var g = ctx.createLinearGradient(0, 0, 0, 1920);
    g.addColorStop(0, sky[0]); g.addColorStop(0.45, sky[1]);
    g.addColorStop(0.75, sky[2]); g.addColorStop(1, sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
    // galaxy window stars
    STARS.forEach(function (s) {
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 1.4 + s.ph));
      circle(s.x, s.y, s.r, '#fef9c3');
    });
    ctx.globalAlpha = 1;
    circle(918, 430, 54, '#fef3c7'); circle(892, 414, 46, sky[0]); // crescent moon
    // theme props: drifting petals / snow / neon signs
    if (th.prop === 'petals' || th.prop === 'snow') {
      for (var pi = 0; pi < 42; pi++) {
        var px = (pi * 137 + t * (th.prop === 'snow' ? 18 : 34) * (1 + pi % 3)) % 1120 - 20;
        var py = 320 + ((pi * 211 + t * (th.prop === 'snow' ? 46 : 30)) % 1040);
        ctx.save(); ctx.globalAlpha = 0.75;
        if (th.prop === 'snow') circle(px, py, 4 + pi % 4, '#ffffff');
        else { ctx.translate(px, py); ctx.rotate(t + pi);
          ctx.fillStyle = '#f9a8d4'; ctx.beginPath();
          ctx.ellipse(0, 0, 13, 7, 0, 0, 6.3); ctx.fill(); }
        ctx.restore();
      }
    } else if (th.prop === 'neon') {
      ctx.save(); ctx.font = '900 34px system-ui'; ctx.textAlign = 'center';
      ctx.shadowBlur = 24;
      ctx.shadowColor = '#22d3ee'; ctx.fillStyle = '#a5f3fc';
      ctx.fillText('カフェ', 905, 748);
      ctx.shadowColor = '#f472b6'; ctx.fillStyle = '#fbcfe8';
      ctx.fillText('LIVE ♪', 905, 800);
      ctx.restore();
    }
    if (golden) { ctx.save();
      var gg = ctx.createLinearGradient(0, 280, 0, 1450);
      gg.addColorStop(0, 'rgba(250,204,21,0)');
      gg.addColorStop(0.5, 'rgba(250,204,21,' + (0.13 + 0.04 * Math.sin(t * 3)) + ')');
      gg.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = gg; ctx.fillRect(0, 280, 1080, 1170); ctx.restore(); }
    // café arch + marquee bulbs
    ctx.strokeStyle = golden ? '#facc15' : th.accent; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(540, 900, 470, Math.PI, 0); ctx.stroke();
    for (var i = 0; i <= 16; i++) {
      var a = Math.PI + i * Math.PI / 16;
      var bx = 540 + Math.cos(a) * 470, by = 900 + Math.sin(a) * 470;
      var on = Math.sin(t * 5 + i * 1.7) > 0;
      circle(bx, by, on ? 15 : 10, on ? '#fde68a' : '#92400e');
      if (on) { ctx.globalAlpha = 0.25; circle(bx, by, 30, '#facc15'); ctx.globalAlpha = 1; }
    }
    // café string lights swagging across the arch (twinkle faster when hyped)
    for (var sw = 0; sw < 3; sw++) {
      var y0 = 470 + sw * 74;
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(150, y0);
      ctx.quadraticCurveTo(540, y0 + 118, 930, y0); ctx.stroke();
      for (var bi2 = 0; bi2 <= 12; bi2++) {
        var u = bi2 / 12;
        var lx = (1 - u) * (1 - u) * 150 + 2 * (1 - u) * u * 540 + u * u * 930;
        var ly = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + 118) + u * u * y0;
        var tw = Math.sin(t * (3 + state.hype / 14) + bi2 * 1.9 + sw * 2.4) > -0.2;
        circle(lx, ly + 13, tw ? 8 : 5,
          ['#fde68a', '#f9a8d4', '#67e8f9', '#fca5a5'][(bi2 + sw) % 4]);
        if (tw) { ctx.globalAlpha = 0.18; circle(lx, ly + 13, 19, '#fde68a'); ctx.globalAlpha = 1; }
      }
    }
    // curtains
    th.curtain.forEach(function (col, side) {
      ctx.fillStyle = col;
      for (var f = 0; f < 5; f++) {
        var x = side ? 1080 - 30 - f * 34 : 30 + f * 34;
        ctx.beginPath();
        ctx.moveTo(x, 300); ctx.quadraticCurveTo(x + (side ? -46 : 46), 800, x, 1330);
        ctx.lineTo(x + (side ? 40 : -40), 1330); ctx.lineTo(x + (side ? 40 : -40), 300);
        ctx.closePath(); ctx.fill();
      }
    });
    // spotlights (encore = rainbow sweep)
    for (var s2 = 0; s2 < 3; s2++) {
      var sx = 240 + s2 * 300, sway = Math.sin(t * (encoreActive() ? 1.8 : 0.5) + s2 * 2.1) * 190;
      var beamA = encoreActive() ? 0.20 : 0.10 + state.hype / 100 * 0.11;
      var cols = encoreActive() ? ['rgba(244,114,182,.20)', 'rgba(103,232,249,.20)', 'rgba(250,204,21,.20)']
        : ['rgba(249,168,212,' + beamA + ')', 'rgba(196,181,253,' + beamA + ')',
           'rgba(249,168,212,' + beamA + ')'];
      ctx.fillStyle = cols[s2];
      ctx.beginPath(); ctx.moveTo(sx, 300);
      ctx.lineTo(540 + sway - 150, 1400); ctx.lineTo(540 + sway + 150, 1400);
      ctx.closePath(); ctx.fill();
    }
    // stage floor + café counter silhouettes
    ctx.fillStyle = '#3b1450'; ctx.fillRect(0, 1330, 1080, 590);
    ctx.fillStyle = '#581c5c';
    ctx.beginPath(); ctx.ellipse(540, 1405, 470, 86, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(250,204,21,.5)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(540, 1405, 470, 86, 0, 0, 6.3); ctx.stroke();
    // side tables with lamps
    [120, 960].forEach(function (tx) {
      ctx.fillStyle = '#2a1454'; rr(tx - 74, 1252, 148, 20, 9); ctx.fill();
      ctx.fillRect(tx - 9, 1272, 18, 96);
      circle(tx, 1218, 26, '#fde68a');
      ctx.globalAlpha = 0.22; circle(tx, 1218, 52, '#facc15'); ctx.globalAlpha = 1;
      ctx.fillStyle = '#831843'; ctx.beginPath();
      ctx.moveTo(tx - 34, 1218); ctx.lineTo(tx + 34, 1218); ctx.lineTo(tx + 18, 1178);
      ctx.lineTo(tx - 18, 1178); ctx.closePath(); ctx.fill();
    });
    // menu board
    ctx.fillStyle = 'rgba(20,10,45,.85)'; rr(36, 548, 220, 252, 16); ctx.fill();
    ctx.strokeStyle = th.accent; ctx.lineWidth = 4; rr(36, 548, 220, 252, 16); ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.font = '900 28px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('MENU', 146, 586);
    ctx.font = '700 22px system-ui'; ctx.fillStyle = '#fbcfe8';
    ['🎤 SONG FOR…', '🔗 GAME CHAIN', '🗳 POLL', '🌟 SPOTLIGHT', '❓ HELP', '🏆 BOARD'].forEach(function (m, mi) {
      ctx.fillText(m, 146, 624 + mi * 31);
    });
    // audience silhouettes, bouncing harder in encore
    audience.forEach(function (p) {
      var bob = Math.abs(Math.sin(t * (encoreActive() ? 6 : 2.2 + state.hype / 22) + p.ph)) *
        (encoreActive() ? 22 : 7 + state.hype / 9);
      circle(p.x, p.y - bob, p.r, p.hue);
      ctx.fillStyle = p.hue; rr(p.x - p.r, p.y - bob + p.r * 0.6, p.r * 2, 90, 26); ctx.fill();
      if (Math.sin(t * 1.3 + p.ph * 2.7) > 0.55) { // phone torch sway
        ctx.save(); ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 3 + p.ph);
        circle(p.x - p.r * 0.85 + Math.sin(t * 2.4 + p.ph) * 13, p.y - bob - 46, 6, '#fef9c3');
        ctx.globalAlpha = 0.16;
        circle(p.x - p.r * 0.85 + Math.sin(t * 2.4 + p.ph) * 13, p.y - bob - 46, 17, '#fef9c3');
        ctx.restore();
      }
      if (encoreActive() || Math.sin(t * 2 + p.ph) > 0.75) { // glow sticks
        ctx.strokeStyle = ['#f472b6', '#67e8f9', '#facc15'][Math.floor(p.ph) % 3];
        ctx.lineWidth = 7; ctx.beginPath();
        ctx.moveTo(p.x + p.r * 0.8, p.y - bob);
        ctx.lineTo(p.x + p.r * 0.8 + Math.sin(t * 7 + p.ph) * 16, p.y - bob - 64);
        ctx.stroke();
      }
    });
  }

  // cast characters (2D, animated; dimmed ghosts until summoned)
  function drawCast(t) {
    cast.forEach(function (c) {
      var live = castLive(c);
      var dance = live && (encoreActive() || now() < state.talkingUntil);
      var hop = dance ? Math.abs(Math.sin(t * 7 + c.x)) * 26 : Math.sin(t * 2 + c.x) * 5;
      var x = c.x, y = c.y - hop;
      var soloLift = (soloSpot && soloSpot.id === c.id && now() < soloSpot.until && c.y > 1000) ? 205 : 0;
      y -= soloLift;
      ctx.save();
      var isSolo = soloSpot && soloSpot.id === c.id && now() < soloSpot.until;
      ctx.globalAlpha = soloSpot && now() < soloSpot.until && !isSolo ? 0.45 : live ? 1 : 0.32;
      if (isSolo) { ctx.translate(x, y); ctx.scale(1.28, 1.28); ctx.translate(-x, -y);
        ctx.save(); ctx.globalAlpha = 0.3; circle(x, y, 108, '#facc15'); ctx.restore();
        ctx.font = '900 30px system-ui'; ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a'; ctx.fillText('🌟 SOLO', x, y - 150); }
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.ellipse(x, c.y + 92, 66, 16, 0, 0, 6.3); ctx.fill();
      if (c.id === 'mochi') {
        circle(x, y, 58, '#fff7ed');
        [[-42, -46], [42, -46]].forEach(function (e) { // ears
          ctx.fillStyle = '#fff7ed'; ctx.beginPath();
          ctx.moveTo(x + e[0] - 22, y + e[1] + 26); ctx.lineTo(x + e[0], y + e[1] - 26);
          ctx.lineTo(x + e[0] + 24, y + e[1] + 24); ctx.closePath(); ctx.fill();
          circle(x + e[0], y + e[1] + 4, 11, '#f9a8d4');
        });
        var mBlink = (t + c.x) % 3.7 > 3.58 ? 1.6 : 8;
        ctx.fillStyle = '#1f2937';
        ctx.beginPath(); ctx.ellipse(x - 22, y - 8, 8, mBlink, 0, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 22, y - 8, 8, mBlink, 0, 0, 6.3); ctx.fill();
        // whiskers + tail curl + cup steam
        ctx.strokeStyle = 'rgba(31,41,55,.55)'; ctx.lineWidth = 3;
        [-1, 1].forEach(function (sd) {
          for (var wi = 0; wi < 3; wi++) {
            ctx.beginPath(); ctx.moveTo(x + sd * 30, y + 6 + wi * 7);
            ctx.lineTo(x + sd * 62, y + wi * 9); ctx.stroke();
          }
        });
        ctx.strokeStyle = '#fff7ed'; ctx.lineWidth = 15; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 48, y + 88);
        ctx.quadraticCurveTo(x - 96, y + 70 + Math.sin(t * 3.2) * 14,
          x - 88, y + 18 + Math.sin(t * 3.2 + 1) * 16); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4;
        for (var st = 0; st < 2; st++) {
          ctx.beginPath();
          ctx.moveTo(x - 9 + st * 18, y + 44);
          ctx.quadraticCurveTo(x - 16 + st * 18 + Math.sin(t * 4 + st * 2) * 6, y + 26,
            x - 9 + st * 18, y + 10 - (t * 14 + st * 9) % 16);
          ctx.stroke();
        }
        circle(x, y + 8, 6, '#f472b6');
        ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 4; ctx.beginPath();
        ctx.arc(x - 9, y + 12, 10, 0.2, 2.4); ctx.stroke(); ctx.beginPath();
        ctx.arc(x + 9, y + 12, 10, 0.7, 2.9); ctx.stroke();
        ctx.fillStyle = '#db2777'; rr(x - 46, y + 44, 92, 52, 18); ctx.fill(); // apron
        ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('☕', x, y + 82);
        var paw = dance ? Math.sin(t * 9) * 22 : 0;
        circle(x - 62, y + 34 - paw, 17, '#fff7ed'); circle(x + 62, y + 34 + paw, 17, '#fff7ed');
      } else if (c.id === 'bolt') {
        ctx.fillStyle = '#334155'; rr(x - 54, y - 62, 108, 104, 22); ctx.fill();
        ctx.fillStyle = '#0f172a'; rr(x - 44, y - 50, 88, 62, 14); ctx.fill();
        var beat = 0.6 + 0.4 * Math.sin(t * 8);
        circle(x - 22, y - 24, 11 * beat + 4, '#22d3ee'); circle(x + 22, y - 24, 11 * beat + 4, '#f472b6');
        ctx.fillStyle = '#facc15';
        for (var bi = 0; bi < 5; bi++) { // EQ mouth
          var bh = 8 + Math.abs(Math.sin(t * 9 + bi * 1.3)) * 18;
          ctx.fillRect(x - 30 + bi * 14, y + 28 - bh / 2, 9, bh);
        }
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 7; ctx.beginPath();
        ctx.moveTo(x, y - 62); ctx.lineTo(x, y - 96); ctx.stroke();
        circle(x, y - 104, 12, Math.sin(t * 6) > 0 ? '#facc15' : '#f472b6');
        ctx.fillStyle = '#475569'; rr(x - 40, y + 42, 80, 54, 14); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.font = '900 26px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('DJ', x, y + 78);
        // spinning turntable + pulsing speaker rings when live
        ctx.save(); ctx.translate(x, y + 112); ctx.rotate(t * (live ? 4.5 : 0.6));
        circle(0, 0, 30, '#111827'); circle(0, 0, 11, '#f472b6');
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-3, -29, 6, 13); ctx.restore();
        if (live) for (var sr2 = 0; sr2 < 2; sr2++) {
          ctx.save(); ctx.globalAlpha = 0.35 - sr2 * 0.14;
          ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(x, y + 112, 38 + ((t * 46 + sr2 * 22) % 44), 0, 6.3);
          ctx.stroke(); ctx.restore();
        }
        var arm = dance ? Math.sin(t * 8) * 30 : 0;
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 13; ctx.beginPath();
        ctx.moveTo(x - 46, y + 52); ctx.lineTo(x - 84, y + 16 - arm); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 46, y + 52); ctx.lineTo(x + 84, y + 16 + arm); ctx.stroke();
      } else if (c.id === 'fern') {
        circle(x, y, 54, '#4ade80');
        circle(x - 30, y - 48, 19, '#4ade80'); circle(x + 30, y - 48, 19, '#4ade80');
        circle(x - 30, y - 50, 11, '#fff'); circle(x + 30, y - 50, 11, '#fff');
        circle(x - 30, y - 48, 5, '#14532d'); circle(x + 30, y - 48, 5, '#14532d');
        ctx.strokeStyle = '#14532d'; ctx.lineWidth = 5; ctx.beginPath();
        ctx.arc(x, y + 6, 30, 0.25, Math.PI - 0.25); ctx.stroke();
        circle(x - 40, y + 14, 11, '#f9a8d4'); circle(x + 40, y + 14, 11, '#f9a8d4');
        ctx.fillStyle = '#fef3c7'; ctx.beginPath(); // drum
        ctx.ellipse(x, y + 66, 58, 20, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#dc2626'; ctx.fillRect(x - 58, y + 66, 116, 30);
        ctx.fillStyle = '#fef3c7'; ctx.beginPath();
        ctx.ellipse(x, y + 96, 58, 16, 0, 0, 6.3); ctx.fill();
        // cymbal on a stand, shimmers after hits
        ctx.strokeStyle = '#92400e'; ctx.lineWidth = 6; ctx.beginPath();
        ctx.moveTo(x + 84, y + 96); ctx.lineTo(x + 84, y + 6); ctx.stroke();
        ctx.save(); ctx.translate(x + 84, y);
        ctx.rotate(dance ? Math.sin(t * 10) * 0.16 : Math.sin(t * 1.6) * 0.04);
        ctx.fillStyle = '#facc15'; ctx.beginPath();
        ctx.ellipse(0, 0, 40, 11, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#fde68a'; ctx.beginPath();
        ctx.ellipse(0, -5, 15, 7, 0, 0, 6.3); ctx.fill(); ctx.restore();
        var hit = dance ? Math.abs(Math.sin(t * 10)) * 26 : 6;
        ctx.strokeStyle = '#92400e'; ctx.lineWidth = 7; ctx.beginPath();
        ctx.moveTo(x - 56, y + 30); ctx.lineTo(x - 26, y + 58 - hit); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 56, y + 30); ctx.lineTo(x + 26, y + 58 - (26 - hit)); ctx.stroke();
      } else { // hoot
        ctx.fillStyle = '#7c4a21'; ctx.beginPath();
        ctx.ellipse(x, y, 52, 64, 0, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#fde68a'; ctx.beginPath();
        ctx.ellipse(x, y + 26, 34, 40, 0, 0, 6.3); ctx.fill();
        circle(x - 22, y - 26, 21, '#fff'); circle(x + 22, y - 26, 21, '#fff');
        var look = Math.sin(t * 0.8) * 6;
        circle(x - 22 + look, y - 26, 9, '#451a03'); circle(x + 22 + look, y - 26, 9, '#451a03');
        ctx.fillStyle = '#f59e0b'; ctx.beginPath();
        ctx.moveTo(x - 11, y - 4); ctx.lineTo(x + 11, y - 4); ctx.lineTo(x, y + 12);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#312e81'; ctx.beginPath(); // wizard hat
        ctx.moveTo(x - 46, y - 52); ctx.lineTo(x + 8, y - 138); ctx.lineTo(x + 44, y - 52);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#facc15'; starPath(x + 2, y - 84, 13, t); ctx.fill();
        ctx.fillStyle = '#1e1b4b'; ctx.beginPath();
        ctx.ellipse(x, y - 50, 58, 13, 0, 0, 6.3); ctx.fill();
        // open spellbook with turning page
        ctx.save(); ctx.translate(x, y + 92);
        ctx.fillStyle = '#312e81'; rr(-52, -8, 104, 42, 8); ctx.fill();
        ctx.fillStyle = '#fef3c7'; rr(-47, -13, 45, 38, 6); ctx.fill();
        rr(2, -13, 45, 38, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(120,53,15,.7)'; ctx.lineWidth = 3;
        for (var ln = 0; ln < 3; ln++) {
          ctx.beginPath(); ctx.moveTo(-40, -2 + ln * 10); ctx.lineTo(-10, -2 + ln * 10); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(9, -2 + ln * 10); ctx.lineTo(39, -2 + ln * 10); ctx.stroke();
        }
        var pageP = (t % 4.4) / 4.4;
        if (pageP < 0.16) {
          ctx.fillStyle = 'rgba(254,243,199,.92)';
          ctx.beginPath(); ctx.moveTo(0, -13);
          ctx.quadraticCurveTo(Math.cos(pageP / 0.16 * Math.PI) * 45, -26,
            Math.cos(pageP / 0.16 * Math.PI) * 45, 24);
          ctx.lineTo(0, 25); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        var flap = dance ? Math.sin(t * 9) * 18 : 0;
        ctx.fillStyle = '#92400e';
        ctx.beginPath(); ctx.ellipse(x - 58, y + 16 - flap, 20, 38, 0.5, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 58, y + 16 + flap, 20, 38, -0.5, 0, 6.3); ctx.fill();
      }
      // name tag
      ctx.font = '900 25px system-ui'; ctx.textAlign = 'center';
      var label = c.icon + ' ' + c.name;
      var w = ctx.measureText(label).width + 30;
      ctx.fillStyle = live ? 'rgba(219,39,119,.92)' : 'rgba(30,20,60,.8)';
      rr(x - w / 2, c.y + 104 - soloLift, w, 38, 19); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(label, x, c.y + 131 - soloLift);
      ctx.restore();
    });
  }

  // 2D fallback host if VRM/WebGL unavailable
  function drawFallbackGigi(t) {
    var av = avatar();
    if (av && av.state.ready && !av.state.failed) return;
    var x = 540, y = 880 + Math.sin(t * 1.8) * 10;
    var talking = now() < state.talkingUntil;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(x, 1330, 190, 30, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#db2777'; ctx.beginPath(); // dress
    ctx.moveTo(x - 60, y + 120); ctx.lineTo(x + 60, y + 120);
    ctx.lineTo(x + 165, y + 430); ctx.lineTo(x - 165, y + 430); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbcfe8'; rr(x - 62, y + 108, 124, 60, 24); ctx.fill();
    var wave = Math.sin(t * 3) * 0.2;
    ctx.strokeStyle = '#fcd9b8'; ctx.lineWidth = 34; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 70, y + 150); ctx.lineTo(x - 185, y + 280); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 70, y + 150);
    ctx.lineTo(x + 190, y + 40 + wave * 90); ctx.stroke();
    circle(x, y, 128, '#fcd9b8'); // head
    ctx.fillStyle = '#7c2d12'; ctx.beginPath(); // hair
    ctx.arc(x, y - 26, 134, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(x - 140, y - 60, 44, 250); ctx.fillRect(x + 96, y - 60, 44, 250);
    ctx.fillStyle = '#facc15'; starPath(x + 96, y - 118, 30, t * 0.6); ctx.fill();
    var blink = (t % 3.4) > 3.28;
    circle(x - 46, y + 6, blink ? 5 : 13, '#1f2937');
    circle(x + 46, y + 6, blink ? 5 : 13, '#1f2937');
    circle(x - 78, y + 42, 20, 'rgba(244,114,182,.65)');
    circle(x + 78, y + 42, 20, 'rgba(244,114,182,.65)');
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.ellipse(x, y + 58, 26, talking ? 10 + Math.abs(Math.sin(t * 14)) * 20 : 8, 0, 0, 6.3);
    ctx.fill();
    ctx.restore();
  }

  function fxRr(x, y, w, h, r) { fx.beginPath();
    if (fx.roundRect) fx.roundRect(x, y, w, h, r); else fx.rect(x, y, w, h); }
  function drawWalkins(t) {
    if (!fx) return;
    fx.clearRect(0, 0, 1080, 1920);
    walkins = walkins.filter(function (w) { return now() - w.born < 9000; });
    walkins.forEach(function (w) {
      var age = (now() - w.born) / 1000;
      w.x += (w.tx - w.x) * 0.07;
      var bob = Math.abs(Math.sin(t * 8 + w.tx)) * (age < 3 ? 14 : 5);
      var y = w.y - bob;
      fx.save();
      fx.fillStyle = 'rgba(0,0,0,.4)';
      fx.beginPath(); fx.ellipse(w.x, w.y + 58, 52, 13, 0, 0, 6.3); fx.fill();
      // little body + waving arm
      fx.fillStyle = w.hue; fxRr(w.x - 34, y + 34, 68, 62, 22); fx.fill();
      fx.strokeStyle = w.hue; fx.lineWidth = 13; fx.lineCap = 'round';
      fx.beginPath(); fx.moveTo(w.x + 30, y + 48);
      fx.lineTo(w.x + 62, y + 8 + Math.sin(t * 9 + w.tx) * 12); fx.stroke();
      // PFP head (photo if available, initial disc otherwise)
      fx.beginPath(); fx.arc(w.x, y, 42, 0, 6.3); fx.clip();
      if (w.img && w.img.complete && w.img.naturalWidth) {
        fx.drawImage(w.img, w.x - 42, y - 42, 84, 84);
      } else {
        fx.fillStyle = w.hue; fx.fillRect(w.x - 42, y - 42, 84, 84);
        fx.fillStyle = '#fff'; fx.font = '900 42px system-ui'; fx.textAlign = 'center';
        fx.fillText(String(w.name || '?').charAt(0).toUpperCase(), w.x, y + 15);
      }
      fx.restore();
      fx.save();
      fx.strokeStyle = w.kind === 'gift' ? '#facc15' : '#fff'; fx.lineWidth = 5;
      fx.beginPath(); fx.arc(w.x, y, 42, 0, 6.3); fx.stroke();
      fx.font = '900 24px system-ui'; fx.textAlign = 'center';
      var label = (w.kind === 'gift' ? '🎁 ' : w.kind === 'follow' ? '⭐ ' : '') + w.name;
      var lw = fx.measureText(label).width + 26;
      fx.fillStyle = 'rgba(20,10,45,.88)'; fxRr(w.x - lw / 2, y - 96, lw, 36, 18); fx.fill();
      fx.fillStyle = '#fff'; fx.fillText(label, w.x, y - 70);
      fx.restore();
    });
  }
  function drawParticles() {
    particles = particles.filter(function (p) { return p.life > 0; });
    particles.forEach(function (p) {
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.life -= p.decay; p.rot += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      if (p.kind === 'star') { starPath(0, 0, p.size, 0); ctx.fill(); }
      else if (p.kind === 'heart') {
        ctx.beginPath(); var s = p.size;
        ctx.moveTo(0, s * 0.8);
        ctx.bezierCurveTo(-s * 1.3, -s * 0.2, -s * 0.6, -s * 1.1, 0, -s * 0.35);
        ctx.bezierCurveTo(s * 0.6, -s * 1.1, s * 1.3, -s * 0.2, 0, s * 0.8);
        ctx.fill();
      } else if (p.kind === 'note') {
        ctx.font = '900 ' + (p.size * 2) + 'px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('♪', 0, 0);
      } else if (p.kind === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, 6.3); ctx.fill(); }
      ctx.restore();
    });
    floats = floats.filter(function (f) { return f.life > 0; });
    floats.forEach(function (f) {
      f.y -= 1.1; f.life -= 0.011;
      ctx.save(); ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = '900 ' + f.size + 'px system-ui'; ctx.textAlign = 'center';
      var half = ctx.measureText(f.text).width / 2 + 16;
      var fx = Math.max(half, Math.min(1080 - half, f.x));
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(20,8,40,.85)';
      ctx.strokeText(f.text, fx, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, fx, f.y);
      ctx.restore();
    });
  }

  var lastCastRender = 0;
  function frame(ts) {
    var t = ts / 1000;
    drawScene(t);
    drawCast(t);
    drawFallbackGigi(t);
    drawWalkins(t);
    drawParticles();
    if (ts - lastCastRender > 250) { // timers: queue/vote/duet/mini/banter
      lastCastRender = ts; renderCast(); updateHud(); pumpQueue();
      if (state.vote) { renderVote(); if (now() >= state.vote.until) finishVote(); }
      if (state.duet) { renderDuet(); if (now() >= state.duet.until) finishDuet(false); }
      if (state.mini) { renderMini(); if (now() >= state.mini.until) expireMini(); }
      if (state.poll) { renderPoll(); if (now() >= state.poll.until) finishPoll(); }
      if (state.countdown && now() >= state.countdown.nextAt) {
        state.countdown.n -= 1; state.countdown.nextAt = now() + 1000;
        if (state.countdown.n <= 0) finishCountdown();
        else { renderCountdown(); sfx('tick'); } }
      if (state.hype > 0) { // hype cools ~1.4/s; tier recomputed quietly
        state.hype = Math.max(0, state.hype - 0.22);
        state.hypeTier = hypeTierName();
      }
      if (state.helpUntil && now() >= state.helpUntil) {
        state.helpUntil = 0; el.help.classList.add('hidden'); }
      if (state.boardUntil && now() >= state.boardUntil) {
        state.boardUntil = 0; el.board.classList.add('hidden'); }
      if (state.photoUntil && now() >= state.photoUntil) {
        state.photoUntil = 0; el.photo.classList.add('hidden'); }
      if (now() - state.lastBanterAt > SETTINGS.banterEveryMs) {
        state.lastBanterAt = now(); banter();
      }
      if (state.combo >= 2 && now() - state.lastGiftAt > SETTINGS.comboWindowMs) updateHud();
      depthTick();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------------------------------------------------------- sim demo
  var SAMPLE = [
    ['comment', 'Maya', 'SONG please Gigi!'],
    ['comment', 'Leo', 'hello from Toronto, love this café!'],
    ['like', 'Tapper', 80],
    ['comment', 'Zahra', 'DANCE dance dance!'],
    ['gift', 'Kenji', 30, 'Rose'],
    ['comment', 'Priya', 'FORTUNE for me please'],
    ['comment', 'Sam', 'JOKE time!'],
    ['gift', 'Aisha', 250, 'Galaxy'],
    ['comment', 'Noor', 'ORDER a rainbow latte'],
    ['comment', 'Ben', 'this is amazing, best host ever'],
    ['like', 'Tapper', 120],
    ['gift', 'Luna', 999, 'Lion'],
    ['comment', 'Ivy', 'SONG encore song!'],
    ['join', 'Omar', null],
    ['follow', 'Tara', null],
    ['comment', 'Ken', 'GAME time!'],
    ['comment', 'Mia', '5'],
    ['comment', 'Rin', 'SING la la la'],
    ['comment', 'Theo', 'THEME sakura'],
    ['comment', 'Ana', 'SONG vote song!'],
    ['comment', 'Jay', '1'],
    ['comment', 'Kim', '2'],
    ['comment', 'Mia', 'SOLO FERN'],
    ['comment', 'Omar', 'POLL please'],
    ['comment', 'Tara', '1'],
    ['comment', 'Ben', 'SONG JAZZ'],
    ['comment', 'Ivy', 'BOARD'],
    ['comment', 'Noor', 'OUTFIT'],
    ['comment', 'Sam', 'PHOTO time'],
    ['comment', 'Leo', 'SEASON'],
    ['comment', 'Ana', 'HELP please'],
    ['comment', 'Jay', 'SONG FOR Maya'],
    ['comment', 'Kim', 'SPOTLIGHT'],
    ['comment', 'Rin', 'CLAIM'],
    ['comment', 'Theo', 'GAME chain time'],
    ['comment', 'Maya', 'ACOUSTIC'],
    ['comment', 'Leo', 'SYNTH'],
    ['comment', 'Zahra', 'ACOUSTIC'],
    ['comment', 'Kenji', 'FROTH'],
    ['comment', 'Priya', 'HISS'],
    ['comment', 'Sam', 'VENT'],
    ['comment', 'Noor', 'BEAN'],
    ['comment', 'Ben', 'REFILL']
  ];
  var params = new URLSearchParams(window.location.search);
  if (params.get('sim') === '1') {
    var simIdx = 0;
    var simStep = function () {
      var s = SAMPLE[simIdx % SAMPLE.length];
      var round = Math.floor(simIdx / SAMPLE.length);
      simIdx += 1;
      var name = s[1] + (round ? ' ' + (round + 1) : '');
      if (s[0] === 'comment') {
        TikLive.emit({ type: 'comment', viewer: { name: name, photoUrl: '' }, text: s[2] });
      } else if (s[0] === 'like') {
        TikLive.emit({ type: 'like', viewer: { name: name, photoUrl: '' }, count: s[2] });
      } else if (s[0] === 'gift') {
        TikLive.emit({ type: 'gift', viewer: { name: name, photoUrl: '' },
          coins: s[2], giftName: s[3] });
      } else {
        TikLive.emit({ type: s[0], viewer: { name: name, photoUrl: '' } });
      }
      if (simIdx % 6 === 0 && window.StarVoice) StarVoice.mockTranscript();
    };
    setTimeout(simStep, 900);
    setInterval(simStep, SETTINGS.simEveryMs);
  }
  window.__tikliveDemoSequence = [
    { delayMs: 300, event: { type: 'comment', viewer: { name: 'Maya', photoUrl: '' },
      text: 'SONG please Gigi!' } },
    { delayMs: 900, event: { type: 'like', viewer: { name: 'Leo', photoUrl: '' }, count: 200 } },
    { delayMs: 900, event: { type: 'comment', viewer: { name: 'Zahra', photoUrl: '' },
      text: 'DANCE dance dance!' } },
    { delayMs: 900, event: { type: 'gift', viewer: { name: 'Luna', photoUrl: '' },
      coins: 999, giftName: 'Lion' } },
    { delayMs: 900, event: { type: 'comment', viewer: { name: 'Priya', photoUrl: '' },
      text: 'FORTUNE for me please' } }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      var av = avatar();
      return {
        game: SETTINGS.gameId,
        songs: state.songs, dances: state.dances, gifts: state.gifts,
        likes: state.likes, joins: state.joins, comments: state.comments,
        vips: state.vips, vipNo: state.vipNo,
        star: Math.round(state.star), encoreActive: encoreActive(),
        setlist: state.setlist.length, lastLine: state.lastLine,
        voiceOn: state.voiceOn, micOn: state.micOn,
        voiceBackend: !!(window.StarVoice && StarVoice.hasBackend()),
        avatarReady: !!(av && av.state.ready),
        avatarFailed: !!(av && av.state.failed),
        avatarTalking: !!(av && av.state.talking),
        castLive: cast.filter(castLive).map(function (c) { return c.id; }),
        queue: state.queue.length, voteActive: !!state.vote,
        duetActive: !!state.duet, duetScore: state.duet ? Math.round(state.duet.score) : 0,
        miniActive: !!state.mini, miniKind: state.mini ? state.mini.kind : null,
        tipJar: state.tipJar, tipTier: state.tipTier,
        combo: state.combo, bestCombo: state.bestCombo,
        theme: theme().id, storyChapter: state.storyIdx + 1,
        regulars: Object.keys(state.regulars).length,
        topRegular: topRegular() ? topRegular().name : null,
        menuCollected: state.menuGot.length, walkins: walkins.length,
        soundOn: state.soundOn, ccMode: state.ccMode,
        pollActive: !!state.poll, solo: soloSpot && now() < soloSpot.until ? soloSpot.id : null,
        countdown: state.countdown ? state.countdown.kind + ':' + state.countdown.n : null,
        accessory: state.accessory, unlocked: state.unlocked.slice(),
        event: state.eventIdx >= 0 ? EVENTS[state.eventIdx].id : null,
        raidCount: state.raidCount, finaleCount: state.finaleCount,
        hype: Math.round(state.hype), hypeTier: state.hypeTier,
        hypeMult: hypeMult(), spotlightCount: state.spotlightCount,
        dedications: state.dedications, claims: state.claims,
        helpActive: !!state.helpUntil, chainBest: state.chainBest,
        chain: state.mini && state.mini.kind === 'chain' ? state.mini.chain : null,
        badges: Object.keys(state.regulars).reduce(function (n, k) {
          return n + ((state.regulars[k].badges || []).length); }, 0),
        charge: Math.round(depth.charge), frothClaims: depth.frothClaims,
        overflows: depth.overflows, shield: depth.shield,
        shieldedPenalties: depth.shieldedPenalties,
        goldenPending: depth.goldenPending, beanClaims: depth.beanClaims,
        giftsSeen: depth.giftsSeen, mode: depth.mode,
        modeRemainingMs: depth.mode ? Math.max(0, depth.modeUntil - now()) : 0,
        acousticVotes: depth.votes.acoustic, synthVotes: depth.votes.synth,
        depthDelta: depthDelta(), hazardActive: depth.hazardActive,
        hazards: depth.hazards, hazardWins: depth.hazardWins,
        chantCount: depth.chantCount,
        steadyCount: depth.hazardActive ? depth.steadyCount : null,
        steadyWins: depth.steadyWins,
        hazardInMs: depth.hazardActive ? 0 : Math.max(0, depth.hazardAt - now()),
        comeback: depth.comebackCount, comebackTarget: depth.comebackTarget,
        comebackUsed: depth.comebackUsed, comebackWins: depth.comebackWins,
        banked: depth.banked ? depth.banked.name : null,
        queueNames: state.queue.map(function (q) { return q.name; }),
        queueDetail: state.queue.map(function (q) {
          return { name: q.name, type: q.type, golden: !!q.golden }; }),
        crewXP: Object.keys(depth.crew).reduce(function (o, k) {
          o[depth.crew[k].name] = { xp: depth.crew[k].xp,
            rank: CREW_RANKS.reduce(function (r, x, i) {
              return depth.crew[k].xp >= x[0] ? i : r; }, 0) };
          return o; }, {}),
        topCrew: topCrew()
      };
    },
    reset: function () {
      state.songs = 0; state.dances = 0; state.gifts = 0; state.likes = 0;
      state.joins = 0; state.comments = 0; state.star = 0; state.encoreUntil = 0;
      state.queue = []; state.vote = null; state.duet = null; state.mini = null;
      state.lastPerformAt = 0;
      state.poll = null; state.countdown = null; soloSpot = null;
      el.board.classList.add('hidden'); el.cd.classList.add('hidden');
      el.photo.classList.add('hidden');
      state.tipJar = 0; state.tipTier = 0; state.combo = 0; state.bestCombo = 0;
      state.storyPoints = 0; state.storyIdx = -1; walkins = [];
      state.hype = 0; state.hypeTier = 'Chill'; state.helpUntil = 0;
      el.help.classList.add('hidden');
      document.body.classList.remove('sc-counting');
      el.vote.classList.add('hidden'); el.duet.classList.add('hidden');
      el.mini.classList.add('hidden'); renderQueue(); storyTick(0);
      cast.forEach(function (c) { c.liveUntil = 0; });
      speechQueue = []; el.vip.classList.add('hidden');
      depth = freshDepth(false); depth.crew = {};
      try { window.localStorage.removeItem(CREW_KEY); } catch (e) {}
      renderDepth();
      renderCast(); updateHud();
      say('Fresh stage, fresh sparkles! Comment SONG, DANCE, JOKE, FORTUNE or ORDER!',
        { emotion: 'happy', action: 'wave', pri: 2 });
    }
  });

  renderCast();
  renderDepth();
  autoEvent();
  if (state.accessory && state.unlocked.indexOf(state.accessory) >= 0) {
    wearAccessory(state.accessory, null);
  }
  el.themeLabel.textContent = theme().label;
  document.addEventListener('star-avatar-ready', function () {
    applyTheme(state.themeIdx, false);
  });
  updateHud(); storyTick(0);
  setTimeout(function () {
    var top = topRegular();
    say('Welcome to Starlight Café! I am Gigi, your host. Comment SONG, GAME, POLL or HELP — gifts summon my band, chat builds hype!' +
      (top && top.points >= 30 ? ' Shoutout to top regular ' + top.name + '!' : ''),
      { emotion: 'happy', action: 'wave', pri: 1 });
  }, 600);
})();
