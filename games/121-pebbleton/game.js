/* Pebbleton — Comment Your Rule.
   Recreation of the town-gate format studied 2026-12-11
   (LIVE_STUDY_PEBBLETON_2026-12-11.md): viewers comment a rule
   ("in this town, everyone ___ except me"), their blocky citizen
   queues to Officer Stamps' desk, an ENTRY FORM shows the rule +
   a generated job, the officer judges it in subtitles (TTS via
   engine bus, default off), APPROVED citizens get a numbered ID
   card, denied ones get launched, suspicious ones go to town jail.
   Likes buy the officer coffee -> approval window. Any gift =
   skip the line + guaranteed approval + gold ID.
   ?sim=1 demos itself with sample rules. No host needed. */
(function () {
  'use strict';

  var SETTINGS = {
    gameId: '121-pebbleton',
    keyword: 'RULE',
    legend: { small: 'Skip line', medium: 'Gold ID', large: 'Gold + party',
              likes: 'Coffee', keyword: 'RULE' },
    queueCap: 12,
    commentCooldownMs: 4000,
    coffeePerLike: 0.35,        // likes to fill the mood meter
    coffeeGoal: 100,
    coffeeWindowSec: 25,        // approval window once meter fills
    baseApprove: 0.68,
    coffeeApproveBonus: 0.27,
    jailShareOfRejects: 0.3,
    reviewMs: 8600,             // full walk-in -> verdict -> exit cycle
    simRuleEveryMs: 5200        // ?sim=1 auto-rule cadence
  };

  // ---------------------------------------------------------- job bank
  // Keyword topics -> jobs; plus prefix x noun x suffix templates.
  // Bank size is computed and exposed in state (100+ by construction).
  var JOB_TOPICS = [
    [/soulmate|girlfriend|boyfriend|crush|love|date|marry|single|heart/,
      ['Deputy Soulmate Director', 'Official Girlfriend Inspector', 'Town Boyfriend Specialist', 'Head of Heart Affairs']],
    [/party|parties|dance|club|music|sing|song|dj|disco/,
      ['Town Party Star', 'Chief Dance Inspector', 'Minister of Music', 'Head of Party Affairs']],
    [/sneeze|cough|sick|cold|allerg|nose/,
      ['Chief Sneeze Inspector', 'Senior Sniffle Supervisor', 'Town Tissue Officer']],
    [/cat|dog|pet|animal|bird|fish|hamster|bunny/,
      ['Town Pet Ambassador', 'Chief Cat Supervisor', 'Head of Animal Affairs', 'Official Dog Inspector']],
    [/money|rich|broke|coin|gold|bank|pay|poor|million/,
      ['Town Treasure Keeper', 'Deputy Coin Director', 'Head of Piggy-Bank Affairs']],
    [/school|university|exam|study|homework|teacher|class|grade/,
      ['Senior University Supervisor', 'Chief Homework Inspector', 'Town Exam Ambassador']],
    [/superpower|power|magic|hero|fly|invisible|strong/,
      ['Head of Superpower Affairs', 'Town Hero Coordinator', 'Chief Magic Inspector']],
    [/food|eat|pizza|burger|cake|hungry|snack|coffee|tea/,
      ['Town Snack Director', 'Chief Cake Inspector', 'Minister of Munchies', 'Head of Coffee Affairs']],
    [/sleep|tired|nap|dream|bed|wake|alarm/,
      ['Town Nap Coordinator', 'Chief Dream Inspector', 'Deputy Snooze Director']],
    [/game|gamer|roblox|minecraft|play|win|rank|tier|pro|noob/,
      ['Town Game Champion', 'Royal Tier Advisor', 'Chief Victory Inspector', 'Head of High-Score Affairs']],
    [/friend|bestie|alone|lonely|popular|famous/,
      ['Town Friend Ambassador', 'Chief Bestie Inspector', 'Head of Popularity Affairs']],
    [/tall|short|height|small|big|tiny|giant/,
      ['Town Height Inspector', 'Deputy Tallness Director', 'Chief Measuring Officer']],
    [/hair|bald|hat|fashion|style|drip|outfit|shoes/,
      ['Town Style Ambassador', 'Chief Hair Inspector', 'Head of Fashion Affairs']],
    [/car|drive|road|bike|bus|train|fast|speed/,
      ['Town Traffic Director', 'Chief Speed Inspector', 'Head of Road Affairs']],
    [/rain|snow|sun|weather|hot|cold|storm|cloud/,
      ['Town Weather Watcher', 'Chief Rain Inspector', 'Deputy Sunshine Director']],
    [/phone|internet|wifi|online|stream|live|follow|viral/,
      ['Town Wi-Fi Wizard', 'Chief Signal Inspector', 'Head of Viral Affairs']],
    [/king|queen|crown|royal|prince|princess|boss/,
      ['Town Crown Keeper', 'Royal Deputy Director', 'Chief Throne Inspector']],
    [/ghost|scary|monster|dark|haunted|spooky/,
      ['Town Ghost Inspector', 'Chief Spooky Officer', 'Head of Haunted Affairs']],
    [/baby|kid|child|mom|dad|family|brother|sister|bro|sis/,
      ['Minister of Family', 'Town Sibling Supervisor', 'Chief Household Inspector']],
    [/work|job|boss|office|busy|meeting|email/,
      ['Town Meeting Manager', 'Chief Busy Inspector', 'Deputy Deadline Director']],
    [/sport|football|soccer|goal|team|run|gym|muscle/,
      ['Town Goal Inspector', 'Chief Fitness Director', 'Head of Team Affairs']],
    [/book|read|story|write|poem|library/,
      ['Town Story Keeper', 'Chief Book Inspector', 'Head of Library Affairs']],
    [/flower|garden|tree|plant|nature|park/,
      ['Town Garden Ambassador', 'Chief Flower Inspector', 'Head of Park Affairs']],
    [/space|moon|star|alien|rocket|planet/,
      ['Town Moon Watcher', 'Chief Star Inspector', 'Head of Rocket Affairs']],
    [/kingdom|castle|knight|dragon|sword|magic/,
      ['Town Dragon Inspector', 'Chief Castle Keeper', 'Head of Knight Affairs']],
    [/kind|nice|help|smile|happy|joy|good/,
      ['Minister of Kindness', 'Town Smile Ambassador', 'Chief Good-Deed Inspector']],
    [/language|speak|arabic|english|spanish|talk|word/,
      ['Town Language Ambassador', 'Chief Word Inspector', 'Head of Talking Affairs']],
    [/except|only|everyone|everybody|nobody|always|never/,
      ['Professional Except Expert', 'Junior Except Assistant', 'Chief Everyone Inspector', 'Deputy Only-Me Director']]
  ];
  var JOB_PREFIX = ['Chief', 'Deputy', 'Senior', 'Official', 'Royal', 'Town', 'Head of', 'Minister of'];
  var JOB_SUFFIX = ['Inspector', 'Director', 'Ambassador', 'Supervisor', 'Coordinator', 'Keeper', 'Champion', 'Specialist'];
  var JOB_NOUNS = ['Pebble', 'Gate', 'Queue', 'Stamp', 'Form', 'Bell', 'Bench', 'Lamp',
    'Fountain', 'Market', 'Bakery', 'Bridge', 'Clock', 'Flag', 'Path', 'Corner'];
  function jobBankSize() {
    var n = 0;
    JOB_TOPICS.forEach(function (t) { n += t[1].length; });
    return n + JOB_PREFIX.length * JOB_SUFFIX.length + JOB_NOUNS.length * 2;
  }
  var STOP = { everyone: 1, everybody: 1, except: 1, this: 1, town: 1, that: 1, with: 1,
    have: 1, has: 1, gets: 1, get: 1, goes: 1, go: 1, are: 1, is: 1, the: 1, and: 1,
    but: 1, not: 1, all: 1, they: 1, them: 1, their: 1, when: 1, what: 1, very: 1,
    just: 1, only: 1, always: 1, never: 1, people: 1, person: 1, someone: 1, anyone: 1 };
  function hashOf(s) {
    var h = 0; s = String(s || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }
  function titleWord(w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : w; }
  function generateJob(rule, name) {
    var low = String(rule || '').toLowerCase();
    var seed = hashOf(low + '|' + String(name || ''));
    for (var i = 0; i < JOB_TOPICS.length; i++) {
      if (JOB_TOPICS[i][0].test(low)) {
        var pool = JOB_TOPICS[i][1];
        return pool[seed % pool.length];
      }
    }
    // keyword extraction: longest content word becomes the department
    var words = low.replace(/[^a-z\s-]/g, ' ').split(/\s+/)
      .filter(function (w) { return w.length >= 4 && !STOP[w]; })
      .sort(function (a, b) { return b.length - a.length; });
    if (words.length) {
      var noun = titleWord(words[seed % Math.min(words.length, 3)]);
      var pre = JOB_PREFIX[seed % JOB_PREFIX.length];
      if (pre === 'Head of' || pre === 'Minister of') return pre + ' ' + noun + ' Affairs';
      return pre + ' ' + noun + ' ' + JOB_SUFFIX[(seed >>> 3) % JOB_SUFFIX.length];
    }
    return 'Town ' + JOB_NOUNS[seed % JOB_NOUNS.length] + ' ' +
      JOB_SUFFIX[(seed >>> 3) % JOB_SUFFIX.length];
  }

  // ---------------------------------------------------------- officer lines
  var LINES = {
    read: [
      'Let me get this straight. {rule}?',
      'Hmm. {rule}. Interesting. Bold, even.',
      'Reading your form… {rule}.',
      'So. {rule}. The town has questions.'
    ],
    approve: [
      '{rule}? That\'s a solid rule. I\'d sign it myself. Come on in, {name}!',
      'Honestly? I love that. Welcome to Pebbleton, {name}!',
      'Approved! {job} — the town needs exactly one of those.',
      'Stamp of approval! Wear that citizen card with pride, {name}.',
      'Wholesome. Chaotic. Approved. Next!'
    ],
    deny: [
      '{rule}? I\'ve heard worse. Much worse. Denied. Next!',
      'Bold rule. Too bold. The gate stays closed today, {name}.',
      'Hmm, no. Pebbleton is not ready for that. Denied!',
      'Application declined. The spring will see you out.'
    ],
    jail: [
      'Oh, {rule}? Something about you seems suspicious. Straight to town jail!',
      'That rule has criminal energy. Jail, {name}. No stamp for you.',
      'Nice try. The town jail has a lovely bench with your name on it.'
    ],
    skip: [
      'A line skipper, huh? {rule}? Fancy. Stamp of approval!',
      'Skipping the line? Bold. Paid in full, though. Approved, {name}!',
      'VIP treatment! {job}, gold card, straight in!'
    ],
    coffee: [
      'Coffee! Now THAT is how you run a town gate.',
      'Great mood today. More people get in, folks!',
      'Ahh. Perfect coffee. Approvals for everyone!'
    ],
    idle: [
      'Next! Comment your rule — “in this town, everyone… except me”.',
      'The gate is open. Who\'s brave enough to state a rule?',
      'Forms ready. Stamp ready. I need a rule, people.',
      'Tap the screen, buy the officer a coffee. Just saying.'
    ],
    join: ['Welcome to Pebbleton, {name}! State your rule when ready.'],
    follow: ['A follower! {name}, the town notices loyalty.'],
    share: ['{name} shared the town! Pebbleton grows stronger.']
  };
  function pickLine(kind, entry) {
    var pool = LINES[kind] || LINES.idle;
    var seed = hashOf((entry ? entry.viewer.name + entry.formNo : '') + kind + Date.now() / 7000 | 0);
    var line = pool[Math.abs(seed) % pool.length];
    if (entry) {
      line = line.replace('{name}', entry.viewer.name)
                 .replace('{job}', entry.job)
                 .replace('{rule}', ruleFragment(entry.rule));
    }
    return line;
  }
  function ruleFragment(rule) {
    var r = String(rule || '').replace(/^in this town,?\s*/i, '').replace(/[.!\s]+$/, '');
    if (r.length > 72) r = r.slice(0, 72).trim() + '…';
    return r.charAt(0).toUpperCase() + r.slice(1);
  }

  var SAMPLE_RULES = [
    'everyone goes to parties except me',
    'everyone has a soulmate except me',
    'everyone sneezes every second except me',
    'my bro has a girlfriend',
    'everyone gets rank S tier but me I got F',
    'everyone has superpowers except me',
    'everyone speaks Arabic except me',
    'everyone goes to university except me lol',
    'everyone has their own best friend except me',
    'Roblox is banned',
    'everyone is tall except me',
    'everyone loves pizza except me',
    'everyone has a cat except me',
    'everyone wakes up early except me',
    'everyone is rich except me',
    'everyone can dance except me'
  ];
  var SAMPLE_NAMES = ['Kennedi', 'Mr selene', 'cirno', 'Zahra', 'Hamster', 'SHM01',
    'twinkle.toes', 'NoXkickRS', 'zaz', 'Llove.mp100', 'Scarlett', '368.david'];

  // ---------------------------------------------------------- state
  var store = TikLive.createStore(SETTINGS.gameId);
  var saved = store.load() || {};
  var state = {
    formNo: Number(saved.formNo) || 646,
    citizenNo: Number(saved.citizenNo) || 3003,
    citizens: Number(saved.citizens) || 0,
    approved: Number(saved.approved) || 0,
    denied: Number(saved.denied) || 0,
    jailed: Number(saved.jailed) || 0,
    rulesReceived: 0, gifts: 0, likes: 0, joins: 0,
    coffee: 0, coffeeUntil: 0,
    lastVerdict: '', lastJob: '', lastRule: '',
    jobsSeen: Array.isArray(saved.jobsSeen) ? saved.jobsSeen : []
  };
  function persist() {
    store.save({ formNo: state.formNo, citizenNo: state.citizenNo,
      citizens: state.citizens, approved: state.approved,
      denied: state.denied, jailed: state.jailed,
      jobsSeen: state.jobsSeen.slice(-200) });
  }

  var canvas = document.getElementById('pb-canvas');
  var ctx = canvas.getContext('2d');
  function $(id) { return document.getElementById(id); }
  var el = {
    citizens: $('pb-citizens'), approved: $('pb-approved'), denied: $('pb-denied'),
    queueN: $('pb-queue-n'), coffeeRow: $('pb-coffee-row'),
    coffeeFill: $('pb-coffee-fill'), coffeeNum: $('pb-coffee-num'),
    mood: $('pb-mood'), moodSecs: $('pb-mood-secs'),
    form: $('pb-form'), formNo: $('pb-form-no'), formFace: $('pb-form-face'),
    formName: $('pb-form-name'), formSkip: $('pb-form-skip'),
    formRule: $('pb-form-rule'), formJob: $('pb-form-job'),
    formStamp: $('pb-form-stamp'),
    idcard: $('pb-idcard'), idDate: $('pb-id-date'), idFace: $('pb-id-face'),
    idName: $('pb-id-name'), idNo: $('pb-id-no'), idJob: $('pb-id-job'),
    subWho: $('pb-subtitle-who'), subText: $('pb-subtitle-text'),
    voice: $('pb-voice')
  };

  var queue = [];        // entries waiting (not counting current)
  var current = null;    // entry at the desk
  var phase = 'idle';    // idle|walkin|read|judge|stamp|exit
  var phaseAt = 0;
  var wanderers = [];    // ambient townsfolk {viewer,x,y,tx,ty,h,look,walk}
  var particles = [];
  var floats = [];
  var cooldowns = TikLive.createCooldowns();
  var rngState = (Date.now() % 2147483647) || 12345;
  function rng() { rngState = (rngState * 48271) % 2147483647; return rngState / 2147483647; }
  function now() { return performance.now(); }
  function coffeeActive() { return Date.now() < state.coffeeUntil; }

  var SKIN = ['#f6cfa5', '#eeb98a', '#d99a63', '#b97a4a', '#8d5a33', '#6b4226'];
  var HAIR = ['#2b2118', '#5b3a1e', '#8a5a2b', '#c9a227', '#b0b0b0', '#7c3aed', '#ec4899', '#0ea5e9'];
  var OUTFIT = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#14b8a6', '#3b82f6',
    '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
  function lookFor(name) {
    var h = hashOf(name);
    return {
      skin: SKIN[h % SKIN.length],
      hair: HAIR[(h >>> 3) % HAIR.length],
      hairStyle: (h >>> 5) % 4,          // 0 cap of hair,1 bun,2 spiky,3 bald
      outfit: OUTFIT[(h >>> 7) % OUTFIT.length],
      pants: OUTFIT[(h >>> 9) % OUTFIT.length],
      hat: (h >>> 11) % 5,               // 0 none,1 cap,2 beanie,3 crown,4 bow
      glasses: ((h >>> 13) % 4) === 0
    };
  }

  function normaliseRule(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/^(in this town|in the town|this town)\s*[:,]?\s*/i, '');
    if (t.length > 110) t = t.slice(0, 110).trim() + '…';
    return t;
  }
  function makeEntry(viewer, rule, opts) {
    opts = opts || {};
    state.formNo += 1;
    var clean = normaliseRule(rule) || 'everyone is welcome except me';
    var entry = {
      id: state.formNo,
      formNo: state.formNo,
      viewer: viewer,
      rule: clean,
      job: generateJob(clean, viewer.name),
      skip: !!opts.skip,
      tag: opts.tag || '',
      gold: !!opts.gold,
      guaranteed: !!opts.guaranteed,
      verdict: '',
      look: lookFor(viewer.name),
      x: -140, y: 1052, h: 300, walk: rng() * 6,
      born: now()
    };
    state.rulesReceived += 1;
    state.lastRule = clean;
    state.lastJob = entry.job;
    return entry;
  }
  function enqueue(entry, front) {
    if (queue.length >= SETTINGS.queueCap && !front) {
      // full: swap out the oldest non-guaranteed waiter
      var idx = queue.findIndex(function (q) { return !q.guaranteed; });
      if (idx < 0) return false;
      queue.splice(idx, 1);
    }
    if (front) queue.unshift(entry); else queue.push(entry);
    updateHud();
    return true;
  }
  function findEntry(name) {
    var low = String(name || '').toLowerCase();
    if (current && current.viewer.name.toLowerCase() === low) return current;
    return queue.filter(function (q) {
      return q.viewer.name.toLowerCase() === low;
    })[0] || null;
  }

  function subtitle(who, text, speakPri) {
    el.subWho.textContent = who;
    el.subText.textContent = text;
    if (speakPri != null) {
      TikLive.tts.say(text, { priority: speakPri, rate: 1.04, pitch: 0.92 });
    }
  }
  function updateHud() {
    el.citizens.textContent = TikLive.fmtNum(state.citizens);
    el.approved.textContent = TikLive.fmtNum(state.approved);
    el.denied.textContent = TikLive.fmtNum(state.denied + state.jailed);
    el.queueN.textContent = String(queue.length + (current ? 1 : 0));
    var pct = coffeeActive() ? 100 : Math.round(state.coffee);
    el.coffeeFill.style.width = pct + '%';
    el.coffeeNum.textContent = pct + '%';
    el.coffeeRow.classList.toggle('hot', coffeeActive());
  }

  // ---------------------------------------------------------- floats/particles
  function addFloat(x, y, text, color, size) {
    if (TikLive.floats && TikLive.floats.recapUp()) return;
    var f = { x: x, y: y, text: text, color: color || '#fff',
      size: size || 40, born: now(), life: 1900 };
    if (TikLive.floats) {
      var w = Math.max(170, Math.min(760, text.length * f.size * 0.58));
      var spot = TikLive.floats.claim(x - w / 2, y - 30, w, 60,
        { ttl: 2000, source: 'canvas', text: text });
      if (spot.merged) {
        var surv = floats.filter(function (o) { return o.text === text; })[0];
        if (surv) { surv.count = spot.count; surv.born = now(); }
        return;
      }
      f.x = spot.x + w / 2; f.y = spot.y + 30; f.fid = spot.id;
    }
    f.count = 1;
    floats.push(f);
    if (floats.length > 6) floats.shift();
  }
  function burst(x, y, n, colors, shapes) {
    for (var i = 0; i < n; i++) {
      particles.push({
        x: x, y: y,
        vx: (rng() - 0.5) * 520, vy: -160 - rng() * 420,
        g: 760, size: 9 + rng() * 15, rot: rng() * 6.3, vr: (rng() - 0.5) * 9,
        color: colors[(rng() * colors.length) | 0],
        shape: shapes[(rng() * shapes.length) | 0],
        born: now(), life: 1500 + rng() * 900
      });
    }
    if (particles.length > 260) particles.splice(0, particles.length - 260);
  }
  function hearts(x, y, n) {
    for (var i = 0; i < n; i++) {
      particles.push({ x: x + (rng() - 0.5) * 160, y: y, vx: (rng() - 0.5) * 90,
        vy: -130 - rng() * 160, g: -60, size: 22 + rng() * 20, rot: 0, vr: 0,
        color: '#f43f5e', shape: 'heart', born: now(), life: 1700 });
    }
  }

  // ---------------------------------------------------------- review flow
  var DESK = { x: 318, y: 1150, h: 348 };       // applicant spot (feet)
  var OFFICER = { x: 742, y: 1150, h: 478 };
  function queueSlot(i) {
    // diagonal queue receding into town, smaller with depth
    return { x: 508 - i * 4, y: 1042 - i * 48, h: 248 - i * 16 };
  }
  function showForm(entry) {
    el.formNo.textContent = 'No. ' + String(entry.formNo).padStart(4, '0');
    el.formFace.innerHTML = TikLive.avatarHTML(entry.viewer, 118);
    el.formName.textContent = entry.viewer.name;
    el.formSkip.textContent = entry.tag || '⚡ SKIPPED THE LINE';
    el.formSkip.classList.toggle('hidden', !(entry.skip || entry.tag));
    el.formRule.textContent = '“' + entry.rule + '”';
    el.formJob.textContent = entry.job;
    el.formStamp.className = 'hidden';
    el.form.classList.remove('hidden');
    // restart entry animation
    el.form.style.animation = 'none'; void el.form.offsetWidth;
    el.form.style.animation = '';
  }
  function hideForm() { el.form.classList.add('hidden'); }
  function showIdCard(entry) {
    el.idDate.textContent = new Date().toLocaleDateString('en-CA',
      { month: 'short', day: 'numeric', year: 'numeric' });
    el.idFace.innerHTML = TikLive.avatarHTML(entry.viewer, 150);
    el.idName.textContent = entry.viewer.name;
    el.idNo.textContent = String(entry.citizenNo).padStart(6, '0');
    el.idJob.textContent = entry.job;
    el.idcard.classList.toggle('gold', !!entry.gold);
    el.idcard.classList.remove('hidden');
  }
  function hideIdCard() { el.idcard.classList.add('hidden'); }

  var SUSPICIOUS = /ban|steal|rob|cheat|lie|lying|jail|prison|kill|fight|hate|kick|trap|scam/i;
  function decideVerdict(entry) {
    if (entry.guaranteed) { if (typeof D !== 'undefined' && D) D.lastApproveP = 1; return 'approved'; }
    var p = SETTINGS.baseApprove + (coffeeActive() ? SETTINGS.coffeeApproveBonus : 0)
      + depthDelta().approveBonus; // depth OPEN/CLOSED town-gate vote
    if (entry.rule.length < 14) p -= 0.18;            // lazy rule
    if (/except me/i.test(entry.rule)) p += 0.05;     // format bonus
    if (typeof D !== 'undefined' && D) D.lastApproveP = Math.round(p * 1000) / 1000;
    var roll = rng();
    if (roll < p) return 'approved';
    if (SUSPICIOUS.test(entry.rule) || rng() < SETTINGS.jailShareOfRejects) return 'jail';
    return 'denied';
  }

  function startNext() {
    if (typeof D !== 'undefined' && D && Date.now() < D.hazardUntil) {
      phase = current ? phase : 'idle'; return; // depth FORMSTORM: gate paused
    }
    if (current || !queue.length) { phase = current ? phase : 'idle'; return; }
    current = queue.shift();
    phase = 'walkin'; phaseAt = now();
    current.fromX = current.x; current.fromY = current.y; current.fromH = current.h;
    showForm(current);
    subtitle(current.viewer.name.toUpperCase(),
      'In this town, ' + current.rule + '.', 1);
    TikLive.audio.pop();
    updateHud();
  }
  function setPhase(p) { phase = p; phaseAt = now(); }

  function applyVerdict(entry) {
    entry.verdict = decideVerdict(entry);
    state.lastVerdict = entry.verdict;
    var stampText = entry.verdict === 'approved' ? 'APPROVED'
      : entry.verdict === 'jail' ? 'TOWN JAIL' : 'DENIED';
    el.formStamp.textContent = stampText;
    el.formStamp.className = entry.verdict === 'approved' ? ''
      : entry.verdict === 'jail' ? 'jail' : 'denied';
    officer.stampAt = now();
    TikLive.audio.thud();
    if (entry.verdict === 'approved') {
      state.citizenNo += 1;
      entry.citizenNo = state.citizenNo;
      state.citizens += 1; state.approved += 1;
      if (state.jobsSeen.indexOf(entry.job) < 0) state.jobsSeen.push(entry.job);
      subtitle('OFFICER STAMPS',
        pickLine(entry.skip ? 'skip' : 'approve', entry), 2);
      showIdCard(entry);
      burst(OFFICER.x, 760, entry.gold ? 90 : 55,
        ['#facc15', '#4ade80', '#38bdf8', '#f472b6', '#ffffff'], ['rect', 'star', 'circle']);
      hearts(DESK.x, 820, 7);
      TikLive.audio.fanfare();
      addFloat(DESK.x, 640, '✅ CITIZEN No. ' + String(entry.citizenNo).padStart(6, '0'),
        '#4ade80', 42);
    } else if (entry.verdict === 'jail') {
      state.jailed += 1;
      subtitle('OFFICER STAMPS', pickLine('jail', entry), 2);
      TikLive.audio.sad();
      addFloat(DESK.x, 640, '⛓️ TOWN JAIL', '#fdba74', 46);
    } else {
      state.denied += 1;
      subtitle('OFFICER STAMPS', pickLine('deny', entry), 2);
      TikLive.audio.sad();
      addFloat(DESK.x, 640, '🚫 DENIED', '#fca5a5', 46);
    }
    depthOnVerdict(entry); // depth APPEAL comeback / council session
    persist(); updateHud();
  }

  function finishCurrent() {
    if (!current) return;
    if (current.verdict === 'approved') {
      // becomes a townsfolk wanderer inside Pebbleton
      wanderers.push({ viewer: current.viewer, look: current.look,
        x: 620, y: 930, tx: 620, ty: 930, h: 205, walk: 0, retarget: 0 });
      if (wanderers.length > 9) wanderers.shift();
    }
    current = null;
    hideForm(); hideIdCard();
    phase = 'idle'; phaseAt = now();
    updateHud();
    startNext();
    if (!current) {
      if (typeof D !== 'undefined' && D && Date.now() < D.hazardUntil) {
        subtitle('OFFICER STAMPS', 'Formstorm! Comment FILE x3 to clear my desk!', null);
      } else {
        subtitle('OFFICER STAMPS', pickLine('idle', null), null);
      }
    }
  }

  var officer = { stampAt: 0, waveAt: 0, mood: 'neutral' };
  function updateFlow(t) {
    var dt = t - phaseAt;
    // queue citizens ease toward their slots
    queue.forEach(function (q, i) {
      var s = queueSlot(Math.min(i, 5));
      q.x += (s.x - q.x) * 0.045;
      q.y += (s.y - q.y) * 0.045;
      q.h += (s.h - q.h) * 0.045;
      q.walk += Math.abs(s.x - q.x) > 4 ? 0.16 : 0.012;
    });
    if (!current) { startNext(); return; }
    var e = current;
    if (phase === 'walkin') {
      var k = Math.min(1, dt / 1250);
      var ease = 1 - Math.pow(1 - k, 3);
      e.x = e.fromX + (DESK.x - e.fromX) * ease;
      e.y = e.fromY + (DESK.y - e.fromY) * ease;
      e.h = e.fromH + (DESK.h - e.fromH) * ease;
      e.walk += 0.22;
      if (k >= 1) {
        setPhase('read');
        subtitle('OFFICER STAMPS', pickLine('read', e), 1);
        officer.waveAt = now();
      }
    } else if (phase === 'read') {
      e.walk += 0.02;
      if (dt > 2100 * depthDelta().intervalMult) { // depth OPEN slower / CLOSED faster
        setPhase('judge');
        subtitle('OFFICER STAMPS',
          e.skip ? 'A line skipper, huh? Let me see that form…'
            : coffeeActive() ? 'Great mood today. This one looks promising…'
            : 'Hmm… the town council is thinking…', 1);
      }
    } else if (phase === 'judge') {
      e.walk += 0.02;
      if (dt > 1700 * depthDelta().intervalMult) { setPhase('stamp'); applyVerdict(e); }
    } else if (phase === 'stamp') {
      if (dt > (e.verdict === 'approved' ? 2400 : 1700)) {
        setPhase('exit');
        e.exitFrom = { x: e.x, y: e.y, h: e.h };
        hideIdCard();
        if (e.verdict !== 'approved') hideForm();
      }
    } else if (phase === 'exit') {
      var k2 = Math.min(1, dt / 1250);
      e.walk += 0.26;
      if (e.verdict === 'approved') {
        // walks through the gate into town (recedes right/back)
        e.x = e.exitFrom.x + (640 - e.exitFrom.x) * k2;
        e.y = e.exitFrom.y + (930 - e.exitFrom.y) * k2;
        e.h = e.exitFrom.h + (205 - e.exitFrom.h) * k2;
      } else if (e.verdict === 'jail') {
        // marched off left toward the jail cell
        e.x = e.exitFrom.x + (-170 - e.exitFrom.x) * k2;
        e.y = e.exitFrom.y - Math.sin(k2 * Math.PI) * 26;
      } else {
        // spring launch gag: arcs up and out
        e.x = e.exitFrom.x + (-260 - e.exitFrom.x) * k2;
        e.y = e.exitFrom.y - Math.sin(k2 * Math.PI) * 620;
        e.spin = k2 * 5.2;
      }
      if (k2 >= 1) finishCurrent();
    }
  }

  /* ---- DEPTH PASS (bespoke Pebbleton; rule/verdict/coffee/gift core
     unchanged): stamp-INK charge — SEAL pumps (+6, 5s per-viewer
     gate), rules (+3), gifts (+6/+10/+14 by tier), likes (+1 per 10),
     follows/shares (+5) raise it; at 60-99 SEAL claims the TOWN SEAL
     for the claimer: front of queue + guaranteed approval + gold ID
     (banked if they have not commented a rule yet). At 100 unspent
     the INK SPILLS: charge resets, coffee mood is halved (floored
     at 0) and any coffee window ends — citizens, counts, queue,
     forms and paid skips are never touched. OPEN vs CLOSED town-gate
     vote, first to 3 distinct, switchable, 45s (OPEN: approval
     +12pts but read/judge x1.15 slower; CLOSED: approval -12pts but
     x0.75 faster; guaranteed/gift approvals unaffected). FORMSTORM
     hazard: 3 distinct chanting FORMSTORM (or periodic while anyone
     waits/at desk) vs FILE x3 distinct in 8s (+10 ink, coffee +15)
     or it bites (ink -15 and coffee -20, both floored at 0, coffee
     window ends); the gate pauses (no new applicant called) while
     forms bury the desk. APPEAL x3 comeback: opens for the latest
     denied/jailed viewer (re-queued at the front, guaranteed, normal
     ID) or the back of a 4+ queue (lifted to front, guaranteed),
     once per council session — re-armed after 3 further verdicts.
     A GOLDEN KEY to claim every 5 gifts (GOLDKEY: front/banked +
     guaranteed + gold ID + a shield vs the next ink spill or
     formstorm bite). Town Hall XP ranks persisted in localStorage.
     CRITICAL: any comment is a rule here, so all depth words
     (SEAL/OPEN/CLOSED/FORMSTORM/FILE/APPEAL/GOLDKEY) are exact-match
     single words (case-insensitive) intercepted BEFORE rule enqueue,
     cooldown and already-in-line checks — verified no collision with
     SUSPICIOUS/job-topic parsing (none matches those patterns as a
     rule) — so a depth word is never queued, judged, shown on a
     form, or read aloud (depth feedback is floats/strip only, no
     TTS). "seal please" etc. is still a rule. Inactive
     FILE/APPEAL/GOLDKEY are no-ops with no XP. ---- */
  var CREW_KEY = '121-pebbleton-crew';
  var D = { charge: 0, sealClaims: 0, overflows: 0, overflowUntil: 0,
    openVotes: 0, closedVotes: 0, mode: null, modeUntil: 0, voters: {},
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, file: null,
    fileWins: 0, hazardWins: 0,
    nextHazardAt: Date.now() + 50000, chantBy: {}, chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    verdictsSinceAppeal: 0, deniedPending: null,
    goldenPending: 0, goldkeyClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0, banked: {}, lastApproveP: null,
    fans: {}, rankUps: 0, sealAt: {} };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans = savedCrew; } catch (e) { D.fans = {}; }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Visitor', 'Newcomer', 'Resident', 'Town Regular', 'Honorary Mayor'];
  function saveCrew() { try { localStorage.setItem(CREW_KEY, JSON.stringify(D.fans)); } catch (e) {} }
  function awardXP(viewer, amt) {
    if (!viewer || !viewer.name) return;
    var b = D.fans[viewer.name] || (D.fans[viewer.name] = { xp: 0, rank: 0 });
    var before = b.rank; b.xp += amt;
    while (b.rank < RANK_XP.length - 1 && b.xp >= RANK_XP[b.rank + 1]) b.rank++;
    if (b.rank > before) { D.rankUps += b.rank - before;
      addFloat(540, 560, '🎖️ ' + viewer.name + ' is now ' + RANK_NAMES[b.rank] + '!', '#fde68a', 40); }
    saveCrew();
  }
  function topFan() {
    var best = null;
    for (var n in D.fans) { var v = D.fans[n].xp;
      if (!best || v > best.v) best = { name: n, v: v, rank: RANK_NAMES[D.fans[n].rank] }; }
    return best;
  }
  function depthDelta() {
    var d = { approveBonus: 0, intervalMult: 1 };
    if (typeof D === 'undefined' || !D || !D.mode || Date.now() >= D.modeUntil) return d;
    if (D.mode === 'open') { d.approveBonus = 0.12; d.intervalMult = 1.15; }
    else if (D.mode === 'closed') { d.approveBonus = -0.12; d.intervalMult = 0.75; }
    return d;
  }
  function consumeShield(reason) {
    if (!D.shield) return false;
    D.shield = false; D.shieldedPenalties++;
    addFloat(540, 540, '🗝️ Golden key shield absorbs the ' + reason + '!', '#fde68a', 42);
    renderDepth();
    return true;
  }
  function addCharge(n) {
    if (n <= 0) return;
    if (D.charge + n >= 100) {
      D.charge = 0; D.overflows++; D.overflowUntil = Date.now() + 8000;
      if (!consumeShield('ink spill')) {
        // floored penalty: coffee halved (never below 0), window ends;
        // citizens/counts/queue/forms/paid skips untouched
        state.coffee = Math.floor(state.coffee / 2);
        state.coffeeUntil = 0;
        addFloat(540, 520, '💥 INK SPILL! Coffee halved — claim SEAL at 60-99!', '#fca5a5', 46);
        TikLive.audio.sad();
        updateHud();
      }
    } else D.charge += n;
    renderDepth();
  }
  // Front-of-queue / guaranteed / gold lift, banked if not queued yet.
  function liftEntry(name, opts) {
    var entry = findEntry(name);
    if (entry && entry === current && (phase === 'stamp' || phase === 'exit')) entry = null;
    if (entry) {
      if (opts.guaranteed) entry.guaranteed = true;
      if (opts.gold) entry.gold = true;
      if (opts.tag) entry.tag = opts.tag;
      var idx = queue.indexOf(entry);
      if (idx > 0) { queue.splice(idx, 1); queue.unshift(entry); }
      if (entry === current && (phase === 'walkin' || phase === 'read' || phase === 'judge')) {
        el.formSkip.textContent = entry.tag || '⚡ SKIPPED THE LINE';
        el.formSkip.classList.remove('hidden');
      }
      updateHud();
      return entry;
    }
    var b = D.banked[name] || (D.banked[name] = {});
    if (opts.guaranteed) b.guaranteed = true;
    if (opts.gold) b.gold = true;
    if (opts.tag) b.tag = opts.tag;
    return null;
  }
  function checkComeback() {
    if (typeof D === 'undefined' || !D) return;
    if (D.comeback && D.comeback.kind === 'queue' && D.comeback.count === 0
        && D.deniedPending) {
      D.comeback = null; // appeal desk prioritises a denied viewer
    }
    if (D.comeback) {
      var c = D.comeback, stale = false;
      if (c.kind === 'denied') {
        stale = false; // snapshot target; a newer denial queues behind it
      } else {
        stale = !queue.some(function (q) { return q.viewer.name === c.target; });
      }
      if (stale) D.comeback = null; else return;
    }
    if (D.comebackUsed) return;
    if (D.deniedPending) {
      D.comeback = { by: {}, count: 0, voters: [], kind: 'denied',
        target: D.deniedPending.viewer.name,
        viewer: D.deniedPending.viewer, rule: D.deniedPending.rule };
    } else if (queue.length >= 4) {
      D.comeback = { by: {}, count: 0, voters: [], kind: 'queue',
        target: queue[queue.length - 1].viewer.name };
    } else return;
    addFloat(540, 600, '⚖️ APPEAL x3 to bring back ' + D.comeback.target + '!', '#bfdbfe', 42);
    renderDepth();
  }
  function depthOnVerdict(entry) {
    if (typeof D === 'undefined' || !D) return;
    if (D.comebackUsed) {
      D.verdictsSinceAppeal++;
      if (D.verdictsSinceAppeal >= 3) { // next council session
        D.comebackUsed = false; D.verdictsSinceAppeal = 0;
      }
    }
    if (entry.verdict === 'approved') {
      if (D.deniedPending && D.deniedPending.viewer.name === entry.viewer.name) {
        D.deniedPending = null;
      }
      if (D.comeback && D.comeback.target === entry.viewer.name) D.comeback = null;
    } else {
      D.deniedPending = { viewer: entry.viewer, rule: entry.rule };
    }
    checkComeback();
    renderDepth();
  }
  function startHazard(caller) {
    var t = Date.now();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.file = { by: {}, count: 0 };
    D.chantBy = {}; D.chantVotes = 0;
    addFloat(540, 520, '🗂️ FORMSTORM! Comment FILE x3!', '#fda4af', 52);
    burst(OFFICER.x, 760, 40, ['#ffffff', '#fde68a', '#bfdbfe'], ['rect']);
    TikLive.audio.sad();
    officer.waveAt = now();
    renderDepth();
  }
  function hazardBite() {
    D.file = null; D.hazardWins++;
    if (consumeShield('formstorm')) { renderDepth(); return; }
    D.charge = Math.max(0, D.charge - 15);   // floored at 0
    state.coffee = Math.max(0, state.coffee - 20); // floored at 0
    state.coffeeUntil = 0;
    addFloat(540, 520, '🗂️ Forms bury the desk — ink -15, coffee -20. Queue safe!', '#fca5a5', 42);
    TikLive.audio.sad();
    updateHud();
    renderDepth();
  }
  function resetDepthAll() {
    D.charge = 0; D.sealClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.openVotes = 0; D.closedVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = {};
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.file = null;
    D.fileWins = 0; D.hazardWins = 0; D.nextHazardAt = Date.now() + 50000;
    D.chantBy = {}; D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.verdictsSinceAppeal = 0; D.deniedPending = null;
    D.goldenPending = 0; D.goldkeyClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0; D.banked = {}; D.lastApproveP = null;
    D.fans = {}; D.rankUps = 0; D.sealAt = {};
    try { localStorage.removeItem(CREW_KEY); } catch (e) {}
    renderDepth();
  }
  var dEls = { seal: document.getElementById('d-seal'), vote: document.getElementById('d-vote'),
    context: document.getElementById('d-context'), rank: document.getElementById('d-rank') };
  function renderDepth() {
    if (typeof D === 'undefined' || !D || typeof dEls === 'undefined' || !dEls) return;
    var set = function (el, txt, cls) { if (!el) return;
      if (el.textContent !== txt) el.textContent = txt;
      el.className = 'd-chip' + (cls ? ' ' + cls : ''); };
    if (Date.now() < D.overflowUntil) set(dEls.seal, '💥 INK SPILL!', 'd-bad');
    else set(dEls.seal, D.charge >= 60 ? '🏅 SEAL ' + D.charge + '!' : '🖋️ ink ' + D.charge + '/60 SEAL',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, 'OPEN ' + D.openVotes + '·CLOSED ' + D.closedVotes +
      (D.mode === 'open' ? ' 🏘️' : D.mode === 'closed' ? ' 🚧' : ''), D.mode ? 'd-ready' : '');
    if (Date.now() < D.hazardUntil) set(dEls.context,
      '🗂️ FILE ' + (D.file ? D.file.count : 0) + '/3', 'd-bad');
    else if (D.comeback) set(dEls.context, '⚖️ APPEAL ' + D.comeback.count + '/3 @' + D.comeback.target.slice(0, 8), 'd-ready');
    else if (D.chantVotes > 0) set(dEls.context, '🗂️ FORMSTORM ' + D.chantVotes + '/3', 'd-bad');
    else if (D.goldenPending > 0) set(dEls.context, '🗝️ GOLDKEY ×' + D.goldenPending + '!', 'd-ready');
    else if (D.shield) set(dEls.context, '🗝️ shield up', 'd-ready');
    else if (D.giftsSeen % 5 > 0) set(dEls.context, '🗝️ key ' + (D.giftsSeen % 5) + '/5 gifts', '');
    else set(dEls.context, '🗂️ FORMSTORM→FILE', '');
    var top = topFan();
    set(dEls.rank, top ? '🏆' + top.name.slice(0, 8) + '·' + top.rank + '·' + top.v + 'XP'
      : '🏆 Town Hall XP', '');
  }
  function handleDepthWord(ev, word) {
    var name = ev.viewer.name;
    if (word === 'SEAL') {
      if (D.charge >= 60) {
        D.charge = 0; D.sealClaims++; awardXP(ev.viewer, 10);
        var found = liftEntry(name, { guaranteed: true, gold: true, tag: '🏅 TOWN SEAL' });
        addFloat(540, 540, '🏅 ' + name + ' claims the TOWN SEAL!' +
          (found ? ' Front + gold ID!' : ' Banked for their rule!'), '#fde68a', 44);
        burst(OFFICER.x, 760, 55, ['#facc15', '#ffffff', '#4ade80'], ['star', 'rect']);
        TikLive.audio.fanfare();
        checkComeback();
      } else if (Date.now() - (D.sealAt[name] || 0) >= 5000) {
        D.sealAt[name] = Date.now();
        addCharge(6);
      }
    } else if (word === 'OPEN' || word === 'CLOSED') {
      var vside = word === 'OPEN' ? 'open' : 'closed';
      var prev = D.voters[name];
      if (prev !== vside) {
        if (prev === 'open') D.openVotes--; else if (prev === 'closed') D.closedVotes--;
        D.voters[name] = vside;
        if (vside === 'open') D.openVotes++; else D.closedVotes++;
        if (!prev) awardXP(ev.viewer, 2);
        if (D.openVotes >= 3 || D.closedVotes >= 3) {
          D.mode = D.openVotes >= 3 ? 'open' : 'closed';
          D.modeUntil = Date.now() + 45000;
          D.openVotes = 0; D.closedVotes = 0; D.voters = {};
          addFloat(540, 540, D.mode === 'open'
            ? '🏘️ Gate OPEN 45s — approvals +12, judging slower!'
            : '🚧 Gate CLOSED 45s — approvals -12, judging faster!', '#bfdbfe', 42);
          TikLive.audio.chaChing();
        }
      }
    } else if (word === 'FORMSTORM') {
      if (Date.now() < D.hazardUntil || Date.now() - D.lastHazardAt < 15000) {
        // desk holds — no storm right now
      } else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else addFloat(540, 600, '🗂️ FORMSTORM ' + D.chantVotes + '/3…', '#fda4af', 40);
      }
    } else if (word === 'FILE') {
      if (Date.now() < D.hazardUntil && D.file && !D.file.by[name]) {
        D.file.by[name] = 1; D.file.count++;
        awardXP(ev.viewer, 5);
        if (D.file.count >= 3) {
          D.hazardUntil = 0; D.file = null; D.fileWins++;
          if (!coffeeActive()) {
            state.coffee = Math.min(SETTINGS.coffeeGoal, state.coffee + 15);
          }
          addFloat(540, 540, '🗂️ FILED! Desk clear — +10 ink, coffee +15!', '#4ade80', 44);
          TikLive.audio.fanfare();
          updateHud();
          addCharge(10);
        } else addFloat(540, 600, '🗂️ FILE ' + D.file.count + '/3…', '#bfdbfe', 40);
      }
    } else if (word === 'APPEAL') {
      if (D.comeback && !D.comeback.by[name]) {
        D.comeback.by[name] = 1; D.comeback.count++;
        D.comeback.voters.push(name);
        awardXP(ev.viewer, 10);
        if (D.comeback.count >= 3) {
          var c = D.comeback;
          D.comeback = null; D.comebackUsed = true; D.verdictsSinceAppeal = 0;
          D.comebackWins++;
          var existing = findEntry(c.target);
          if (c.kind === 'denied' && (!existing ||
              (existing === current && (phase === 'stamp' || phase === 'exit')))) {
            var entry = makeEntry(c.viewer, c.rule,
              { guaranteed: true, tag: '⚖️ APPEAL GRANTED' });
            entry.x = -140; entry.y = 1010; entry.h = 252;
            enqueue(entry, true);
          } else {
            liftEntry(c.target, { guaranteed: true, tag: '⚖️ APPEAL GRANTED' });
          }
          if (D.deniedPending && D.deniedPending.viewer.name === c.target) {
            D.deniedPending = null;
          }
          addFloat(540, 540, '⚖️ APPEAL GRANTED — ' + c.target + ' is back at the front!', '#4ade80', 44);
          burst(DESK.x, 760, 45, ['#4ade80', '#ffffff', '#facc15'], ['star', 'circle']);
          TikLive.audio.fanfare();
          updateHud();
        } else addFloat(540, 600, '⚖️ APPEAL ' + D.comeback.count + '/3…', '#bfdbfe', 40);
      }
    } else if (word === 'GOLDKEY') {
      if (D.goldenPending > 0) {
        D.goldenPending--; D.goldkeyClaims++; D.shield = true;
        awardXP(ev.viewer, 15);
        var gfound = liftEntry(name, { guaranteed: true, gold: true, tag: '🗝️ GOLDEN KEY' });
        addFloat(540, 540, '🗝️ ' + name + ' claims the GOLDEN KEY!' +
          (gfound ? ' Front + gold ID + shield!' : ' Banked + shield up!'), '#fde68a', 44);
        burst(OFFICER.x, 760, 55, ['#facc15', '#f59e0b', '#ffffff'], ['star', 'rect']);
        TikLive.audio.fanfare();
        checkComeback();
      }
    }
    renderDepth();
  }
  function depthGift(ev) {
    D.giftsSeen++;
    if (D.giftsSeen % 5 === 0) {
      D.goldenPending++;
      addFloat(540, 540, '🗝️ A GOLDEN KEY gleams at town hall — comment GOLDKEY!', '#fde68a', 44);
    }
    var tier = ev.tier || (ev.coins >= 500 ? 'large' : ev.coins >= 100 ? 'medium' : 'small');
    awardXP(ev.viewer, tier === 'small' ? 5 : tier === 'medium' ? 8 : 20);
    addCharge(tier === 'small' ? 6 : tier === 'medium' ? 10 : 14);
  }
  renderDepth();
  // depth: periodic formstorm, hazard expiry, gate-vote expiry, comeback watch
  setInterval(function () {
    var t = Date.now();
    if (t >= D.nextHazardAt && t >= D.hazardUntil && t - D.lastHazardAt >= 15000) {
      if (queue.length || current) startHazard(null);
      else D.nextHazardAt = t + 10000; // empty gate: storm waits for applicants
    }
    if (D.file && t >= D.hazardUntil) hazardBite();
    if (D.mode && t >= D.modeUntil) { D.mode = null; D.modeUntil = 0; }
    checkComeback();
    renderDepth();
  }, 250);

  // ---------------------------------------------------------- events
  function viewerOf(ev) {
    return { name: String((ev.viewer && ev.viewer.name) || 'Viewer'),
             photoUrl: (ev.viewer && ev.viewer.photoUrl) || '',
             platform: ev.platform || 'tiktok' };
  }
  TikLive.on('comment', function (ev) {
    var text = String(ev.text || '').trim();
    // depth words exact-match, intercepted BEFORE rule enqueue/cooldown/
    // already-in-line — any other comment is a rule, these never are
    var depthWord = text.toUpperCase();
    if (['SEAL', 'OPEN', 'CLOSED', 'FORMSTORM', 'FILE', 'APPEAL', 'GOLDKEY']
        .indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord);
      return;
    }
    if (text.length < 2 || text.charAt(0) === '!') return;
    var viewer = viewerOf(ev);
    if (!cooldowns.check('rule:' + viewer.name.toLowerCase(),
        SETTINGS.commentCooldownMs)) return;
    if (findEntry(viewer.name)) {
      addFloat(540, 560, '🧍 ' + viewer.name + ' is already in line', '#bfdbfe', 36);
      return;
    }
    var entry = makeEntry(viewer, text);
    entry.x = -140; entry.y = 1010; entry.h = 252;
    var banked = D.banked[viewer.name]; // depth SEAL/GOLDKEY banked lift
    if (banked) {
      if (banked.guaranteed) entry.guaranteed = true;
      if (banked.gold) entry.gold = true;
      if (banked.tag) entry.tag = banked.tag;
    }
    if (enqueue(entry, !!(banked && banked.guaranteed))) {
      if (banked) delete D.banked[viewer.name];
      awardXP(viewer, 2); // depth Town Hall XP
      addCharge(3); // depth: rules raise stamp ink
      checkComeback();
      addFloat(300, 700, '📋 ' + viewer.name + ' joined the queue', '#ffffff', 38);
      TikLive.audio.pop();
    }
  });

  var likeMeter = TikLive.createLikeMeter(800, function (batch) {
    state.likes += batch;
    addCharge(Math.floor(batch / 10)); // depth: likes raise stamp ink
    if (!coffeeActive()) {
      state.coffee = Math.min(SETTINGS.coffeeGoal,
        state.coffee + batch * SETTINGS.coffeePerLike);
      if (state.coffee >= SETTINGS.coffeeGoal) {
        state.coffeeUntil = Date.now() + SETTINGS.coffeeWindowSec * 1000;
        state.coffee = 0;
        subtitle('OFFICER STAMPS', pickLine('coffee', null), 2);
        burst(OFFICER.x, 700, 60, ['#facc15', '#f59e0b', '#ffffff'], ['star', 'circle']);
        addFloat(540, 520, '☕ COFFEE TIME!', '#fde68a', 54);
        TikLive.audio.chaChing();
        officer.waveAt = now();
      }
    }
    updateHud();
  });
  TikLive.on('like', function (ev) {
    likeMeter.add(ev.count || 1);
    if ((ev.count || 1) >= 10) hearts(OFFICER.x - 120, 900, 3);
  });

  TikLive.on('gift', function (ev) {
    var viewer = viewerOf(ev);
    state.gifts += 1;
    depthGift(ev); // depth: gifts raise ink, earn XP, drop golden keys
    delete D.banked[viewer.name];
    var coins = ev.coins || 0;
    var entry = findEntry(viewer.name);
    if (!entry) {
      var giftName = ev.giftName || 'gifts';
      entry = makeEntry(viewer,
        'everyone sends ' + giftName + ' except me',
        { skip: true, gold: true, guaranteed: true });
      entry.x = -140; entry.y = 1010; entry.h = 252;
      enqueue(entry, true);
    } else {
      entry.skip = true; entry.gold = true; entry.guaranteed = true;
      var idx = queue.indexOf(entry);
      if (idx > 0) { queue.splice(idx, 1); queue.unshift(entry); }
      if (entry === current && (phase === 'read' || phase === 'judge')) {
        el.formSkip.classList.remove('hidden');
      }
    }
    if (!coffeeActive()) {
      state.coffee = Math.min(SETTINGS.coffeeGoal, state.coffee + 12);
    }
    burst(OFFICER.x, 760, coins >= 500 ? 110 : 55,
      ['#facc15', '#f59e0b', '#ffffff', '#f472b6'], ['star', 'rect', 'circle']);
    addFloat(540, 540, '⚡ ' + viewer.name + ' SKIPPED THE LINE!', '#fde68a', 46);
    if (!current || entry !== current) {
      subtitle('OFFICER STAMPS',
        viewer.name + ' skipped the line! Gold card treatment.', 1);
    }
    TikLive.audio.chaChing();
    officer.waveAt = now();
    updateHud();
  });

  function ambientJoin(ev, kind) {
    var viewer = viewerOf(ev);
    state.joins += 1;
    wanderers.push({ viewer: viewer, look: lookFor(viewer.name),
      x: rng() < 0.5 ? -80 : 1160, y: 880 + rng() * 90,
      tx: 180 + rng() * 720, ty: 850 + rng() * 120,
      h: 190 + rng() * 30, walk: rng() * 6, retarget: 0 });
    if (wanderers.length > 9) wanderers.shift();
    if (kind === 'follow' || kind === 'share') {
      awardXP(viewer, kind === 'follow' ? 5 : 3); // depth Town Hall XP
      addCharge(5); // depth: follows/shares raise stamp ink
      hearts(540, 760, 6);
      if (!current) {
        subtitle('OFFICER STAMPS',
          pickLine(kind, { viewer: viewer, formNo: 0, job: '', rule: '' }), null);
      }
      if (!coffeeActive()) {
        state.coffee = Math.min(SETTINGS.coffeeGoal, state.coffee + 4);
      }
    }
    updateHud();
  }
  TikLive.on('join', function (ev) { ambientJoin(ev, 'join'); });
  TikLive.on('follow', function (ev) { ambientJoin(ev, 'follow'); });
  TikLive.on('share', function (ev) { ambientJoin(ev, 'share'); });

  el.voice.addEventListener('click', function () {
    var on = !TikLive.tts.isEnabled();
    TikLive.tts.setEnabled(on);
    el.voice.textContent = on ? '🗣 Voice on' : '🗣 Voice off';
    if (on) TikLive.tts.say('Officer Stamps reporting for duty.',
      { priority: 2, pitch: 0.92 });
  });

  // ---------------------------------------------------------- canvas art
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
    var g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
    var b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function drawShop(x, y, w, h, wall, roof, sign, signBg, awningA, awningB, flip) {
    // side face (fake 3D)
    var depth = w * 0.16 * (flip ? -1 : 1);
    ctx.fillStyle = shade(wall, 0.78);
    ctx.beginPath();
    ctx.moveTo(x + (flip ? 0 : w), y + h * 0.18);
    ctx.lineTo(x + (flip ? 0 : w) + depth, y + h * 0.10);
    ctx.lineTo(x + (flip ? 0 : w) + depth, y + h * 0.92);
    ctx.lineTo(x + (flip ? 0 : w), y + h);
    ctx.closePath(); ctx.fill();
    // front wall
    ctx.fillStyle = wall; ctx.fillRect(x, y + h * 0.16, w, h * 0.84);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x, y + h * 0.16, w, h * 0.05);
    // roof
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.05, y + h * 0.18);
    ctx.lineTo(x + w * 0.5, y - h * 0.06);
    ctx.lineTo(x + w * 1.05, y + h * 0.18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(roof, 0.8);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y - h * 0.06);
    ctx.lineTo(x + w * 1.05, y + h * 0.18);
    ctx.lineTo(x + w * 0.5, y + h * 0.18);
    ctx.closePath(); ctx.fill();
    // upper windows
    for (var i = 0; i < 2; i++) {
      var wx = x + w * (0.16 + i * 0.44), wy = y + h * 0.24, ww = w * 0.26, wh = h * 0.2;
      ctx.fillStyle = '#fff'; rr(wx - 4, wy - 4, ww + 8, wh + 8, 8); ctx.fill();
      ctx.fillStyle = '#a5d8ff'; ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.15, wy + wh); ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx + ww * 0.8, wy); ctx.lineTo(wx + ww * 0.4, wy + wh);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(30,58,138,.5)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // flower box
      ctx.fillStyle = '#92400e'; ctx.fillRect(wx - 2, wy + wh + 6, ww + 4, 12);
      for (var f = 0; f < 5; f++) {
        ctx.fillStyle = ['#f472b6', '#facc15', '#ef4444', '#a78bfa'][f % 4];
        ctx.beginPath();
        ctx.arc(wx + 8 + f * (ww - 12) / 4, wy + wh + 4, 7, 0, 6.3); ctx.fill();
      }
    }
    // sign
    ctx.fillStyle = signBg; rr(x + w * 0.08, y + h * 0.5, w * 0.84, h * 0.13, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 ' + Math.round(h * 0.085) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(sign, x + w / 2, y + h * 0.568);
    // striped awning
    var ay = y + h * 0.66, ah = h * 0.11, stripes = 7;
    for (var s = 0; s < stripes; s++) {
      ctx.fillStyle = s % 2 ? awningA : awningB;
      var sx = x + w * 0.04 + (w * 0.92 / stripes) * s;
      ctx.beginPath();
      ctx.moveTo(sx, ay); ctx.lineTo(sx + w * 0.92 / stripes, ay);
      ctx.lineTo(sx + w * 0.92 / stripes + 7, ay + ah);
      ctx.lineTo(sx + 7, ay + ah);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.arc(sx + w * 0.92 / stripes / 2 + 7, ay + ah, w * 0.92 / stripes / 2, 0, Math.PI);
      ctx.fill();
    }
    // shop window + door
    ctx.fillStyle = '#fff'; rr(x + w * 0.1, y + h * 0.79, w * 0.46, h * 0.19, 8); ctx.fill();
    ctx.fillStyle = '#bae6fd'; ctx.fillRect(x + w * 0.13, y + h * 0.81, w * 0.4, h * 0.15);
    ctx.fillStyle = shade(signBg, 0.75);
    rr(x + w * 0.66, y + h * 0.78, w * 0.24, h * 0.22, 8); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(x + w * 0.7, y + h * 0.9, 6, 0, 6.3); ctx.fill();
  }
  function drawBunting(x1, y1, x2, y2, sag, t) {
    var cols = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#facc15'];
    ctx.strokeStyle = 'rgba(30,41,59,.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
    ctx.stroke();
    var n = 11;
    for (var i = 1; i < n; i++) {
      var k = i / n;
      var px = (1 - k) * (1 - k) * x1 + 2 * (1 - k) * k * (x1 + x2) / 2 + k * k * x2;
      var py = (1 - k) * (1 - k) * y1 + 2 * (1 - k) * k * (Math.max(y1, y2) + sag) + k * k * y2;
      var sway = Math.sin(t / 480 + i * 1.3) * 5;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.moveTo(px - 17, py); ctx.lineTo(px + 17, py);
      ctx.lineTo(px + sway, py + 40);
      ctx.closePath(); ctx.fill();
    }
  }
  function drawLamp(x, y, s, t) {
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 215 * s); ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath(); ctx.ellipse(x, y, 30 * s, 10 * s, 0, 0, 6.3); ctx.fill();
    var glow = 0.75 + Math.sin(t / 700 + x) * 0.12;
    var grad = ctx.createRadialGradient(x, y - 238 * s, 4, x, y - 238 * s, 86 * s);
    grad.addColorStop(0, 'rgba(254,240,138,' + (0.75 * glow) + ')');
    grad.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y - 238 * s, 86 * s, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(x, y - 238 * s, 24 * s, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 5 * s; ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(x - 30 * s, y - 252 * s); ctx.lineTo(x, y - 282 * s);
    ctx.lineTo(x + 30 * s, y - 252 * s); ctx.closePath(); ctx.fill();
  }
  function drawTree(x, y, s, t) {
    ctx.fillStyle = '#7c4a21';
    rr(x - 13 * s, y - 120 * s, 26 * s, 120 * s, 9 * s); ctx.fill();
    var sway = Math.sin(t / 900 + x * 0.01) * 4 * s;
    [[0, -190, 86], [-58, -140, 62], [58, -140, 62], [0, -120, 70]].forEach(function (b, i) {
      ctx.fillStyle = ['#22c55e', '#16a34a', '#4ade80', '#15803d'][i % 4];
      ctx.beginPath(); ctx.arc(x + b[0] * s + sway, y + b[1] * s, b[2] * s, 0, 6.3); ctx.fill();
    });
    ctx.fillStyle = '#ef4444';
    [[-40, -180], [30, -210], [55, -130], [-62, -120]].forEach(function (a) {
      ctx.beginPath(); ctx.arc(x + a[0] * s + sway, y + a[1] * s, 9 * s, 0, 6.3); ctx.fill();
    });
  }
  function drawCobblestone(t) {
    var grad = ctx.createLinearGradient(0, 730, 0, 1920);
    grad.addColorStop(0, '#e8dcc3'); grad.addColorStop(0.35, '#ded0b2');
    grad.addColorStop(1, '#c9b48c');
    ctx.fillStyle = grad; ctx.fillRect(0, 730, 1080, 1190);
    // plaza medallion under the desk
    ctx.fillStyle = 'rgba(180,83,9,.14)';
    ctx.beginPath(); ctx.ellipse(540, 1165, 520, 120, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,.3)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(540, 1165, 470, 102, 0, 0, 6.3); ctx.stroke();
    // perspective stone rows
    var row = 0;
    for (var y = 748; y < 1960; y += 25 + row * 4, row++) {
      var h = 18 + row * 4;
      var w = 68 + row * 11;
      var off = (row % 2) * w * 0.5;
      for (var x = -w; x < 1080 + w; x += w) {
        var tone = 0.92 + ((hashOf(row + ':' + Math.round(x)) % 17) / 100);
        ctx.fillStyle = shade('#e6d9bd', tone);
        ctx.beginPath();
        ctx.ellipse(x + off + w / 2, y + h / 2, w * 0.46, h * 0.44, 0, 0, 6.3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(146,124,84,.4)'; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    // queue path dots to the desk
    ctx.fillStyle = 'rgba(29,78,216,.4)';
    for (var i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(452 - i * 18, 1046 + i * 15, 15, 7, 0, 0, 6.3); ctx.fill();
    }
  }
  function drawTown(t) {
    // sky
    var sky = ctx.createLinearGradient(0, 0, 0, 780);
    sky.addColorStop(0, '#38bdf8'); sky.addColorStop(0.55, '#7dd3fc');
    sky.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1080, 780);
    // sun + clouds
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(952, 300, 52, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(253,224,71,.35)';
    ctx.beginPath(); ctx.arc(952, 300, 84, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    [[150, 300, 1], [520, 262, 0.8], [820, 352, 0.66]].forEach(function (c, i) {
      var cx = ((c[0] + t * 0.008 * (i + 1)) % 1300) - 110;
      [[0, 0, 52], [48, 8, 40], [-48, 10, 38], [8, -22, 40]].forEach(function (b) {
        ctx.beginPath();
        ctx.arc(cx + b[0] * c[2], c[1] + b[1] * c[2], b[2] * c[2], 0, 6.3); ctx.fill();
      });
    });
    // distant rooftops / hills
    ctx.fillStyle = '#86c98f';
    ctx.beginPath();
    ctx.moveTo(0, 700);
    ctx.quadraticCurveTo(240, 520, 520, 660);
    ctx.quadraticCurveTo(800, 530, 1080, 680);
    ctx.lineTo(1080, 780); ctx.lineTo(0, 780); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(100,150,190,.55)';
    [[330, 470, 90, 210], [470, 430, 110, 250], [620, 480, 84, 200]].forEach(function (b) {
      ctx.fillRect(b[0], b[1], b[2], b[3]);
      ctx.beginPath();
      ctx.moveTo(b[0] - 8, b[1]); ctx.lineTo(b[0] + b[2] / 2, b[1] - 52);
      ctx.lineTo(b[0] + b[2] + 8, b[1]); ctx.closePath(); ctx.fill();
    });
    drawCobblestone(t);
    // back-row shops (smaller, centre)
    drawShop(338, 520, 196, 268, '#fde68a', '#b45309', 'CAFÉ', '#b45309', '#f59e0b', '#fff7ed', false);
    drawShop(548, 520, 196, 268, '#bfdbfe', '#1e40af', 'BOOKS', '#1d4ed8', '#3b82f6', '#eff6ff', true);
    // PEBBLETON arch sign
    ctx.fillStyle = '#92400e';
    rr(352, 448, 376, 74, 18); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#fff7ed';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★ PEBBLETON ★', 540, 487);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(372, 520, 22, 130); ctx.fillRect(686, 520, 22, 130);
    // foreground shops
    drawShop(-12, 470, 340, 520, '#fef3c7', '#dc2626', 'BAKERY', '#ea580c', '#ef4444', '#fff7ed', false);
    drawShop(772, 470, 348, 520, '#e0f2fe', '#0369a1', 'TOYS', '#f97316', '#f59e0b', '#fff7ed', true);
    // jail cell far left (gag destination)
    ctx.fillStyle = '#cbd5e1'; rr(6, 1010, 150, 190, 12); ctx.fill();
    ctx.fillStyle = '#475569'; rr(6, 1010, 150, 44, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('JAIL', 81, 1034);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 9;
    for (var b = 0; b < 4; b++) {
      ctx.beginPath();
      ctx.moveTo(34 + b * 32, 1062); ctx.lineTo(34 + b * 32, 1194); ctx.stroke();
    }
    // spring pad (denial launch gag)
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 8;
    ctx.beginPath();
    for (var s2 = 0; s2 <= 5; s2++) {
      var sy = 1212 - s2 * 13, sx = 238 + (s2 % 2 ? 30 : -30);
      if (s2 === 0) ctx.moveTo(238, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.fillStyle = '#dc2626'; rr(192, 1128, 96, 20, 9); ctx.fill();
    // bunting + lamps + trees
    drawBunting(40, 470, 540, 430, 92, t);
    drawBunting(540, 430, 1040, 470, 92, t);
    drawLamp(356, 1006, 0.92, t);
    drawLamp(724, 1006, 0.92, t);
    drawTree(96, 1018, 0.76, t);
    drawTree(968, 1018, 0.86, t);
    // barrier between queue and desk
    for (var i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f8fafc' : '#dc2626';
      ctx.save();
      ctx.translate(452 + i * 34, 1028);
      ctx.transform(1, 0, -0.5, 1, 0, 0);
      ctx.fillRect(0, 0, 34, 30);
      ctx.restore();
    }
    ctx.fillStyle = '#475569';
    ctx.fillRect(448, 1024, 12, 110); ctx.fillRect(648, 1024, 12, 110);
  }

  // Blocky citizen: PFP head when a photo exists, else a drawn face
  // with randomised skin/hair/hat. (x,y) = feet centre, h = height.
  function drawCitizen(viewer, look, x, y, h, walk, mood, label) {
    var bob = Math.abs(Math.sin(walk)) * h * 0.022;
    var swing = Math.sin(walk);
    ctx.save();
    ctx.fillStyle = 'rgba(60,45,20,.3)';
    ctx.beginPath(); ctx.ellipse(x, y + h * 0.012, h * 0.3, h * 0.045, 0, 0, 6.3); ctx.fill();
    var legH = h * 0.3, torsoH = h * 0.34, headS = h * 0.3;
    var hipY = y - legH - bob;
    // legs (blocky, swinging)
    [-1, 1].forEach(function (side) {
      var lx = x + side * h * 0.1 + swing * side * h * 0.07;
      var lift = Math.max(0, swing * side) * h * 0.05;
      ctx.fillStyle = shade(look.pants, side < 0 ? 0.88 : 1);
      rr(lx - h * 0.075, hipY, h * 0.15, legH - lift, h * 0.03); ctx.fill();
      ctx.fillStyle = '#1f2937';
      rr(lx - h * 0.085, y - lift - h * 0.055, h * 0.19, h * 0.06, h * 0.025); ctx.fill();
    });
    // arms
    [-1, 1].forEach(function (side) {
      var ax = x + side * h * 0.27;
      var ay = hipY - torsoH + h * 0.05;
      var handY = hipY - h * 0.02 + swing * side * h * 0.05;
      if (mood === 'celebrate') handY = ay - h * 0.24;
      ctx.strokeStyle = shade(look.outfit, 0.9);
      ctx.lineWidth = h * 0.11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.lineTo(ax + side * h * 0.06, handY); ctx.stroke();
      ctx.fillStyle = look.skin;
      ctx.beginPath(); ctx.arc(ax + side * h * 0.06, handY, h * 0.055, 0, 6.3); ctx.fill();
    });
    // torso with stripe + pocket
    var tx = x - h * 0.24, ty = hipY - torsoH;
    ctx.fillStyle = look.outfit;
    rr(tx, ty, h * 0.48, torsoH + h * 0.03, h * 0.06); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(tx, ty + torsoH * 0.62, h * 0.48, h * 0.045);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    rr(x + h * 0.08, ty + torsoH * 0.3, h * 0.11, h * 0.11, h * 0.02); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = Math.max(2, h * 0.012);
    rr(tx, ty, h * 0.48, torsoH + h * 0.03, h * 0.06); ctx.stroke();
    // head
    var hx = x - headS / 2, hy = ty - headS - bob * 0.4;
    ctx.fillStyle = look.skin;
    rr(hx, hy, headS, headS, headS * 0.16); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.stroke();
    var drewPhoto = false;
    if (viewer && viewer.photoUrl) {
      drewPhoto = TikLive.drawAvatar(ctx, viewer, x, hy + headS / 2, headS * 0.47, {});
    }
    if (!drewPhoto) {
      // hair
      ctx.fillStyle = look.hair;
      if (look.hairStyle === 0) {
        ctx.beginPath();
        ctx.arc(x, hy + headS * 0.24, headS * 0.52, Math.PI, 0);
        ctx.lineTo(x + headS * 0.52, hy + headS * 0.3);
        ctx.lineTo(x - headS * 0.52, hy + headS * 0.3);
        ctx.closePath(); ctx.fill();
      } else if (look.hairStyle === 1) {
        ctx.beginPath(); ctx.arc(x, hy + headS * 0.16, headS * 0.5, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.arc(x + headS * 0.34, hy - headS * 0.05, headS * 0.2, 0, 6.3); ctx.fill();
      } else if (look.hairStyle === 2) {
        for (var sp = -2; sp <= 2; sp++) {
          ctx.beginPath();
          ctx.moveTo(x + sp * headS * 0.18 - headS * 0.09, hy + headS * 0.14);
          ctx.lineTo(x + sp * headS * 0.18, hy - headS * 0.22);
          ctx.lineTo(x + sp * headS * 0.18 + headS * 0.09, hy + headS * 0.14);
          ctx.closePath(); ctx.fill();
        }
      }
      // face
      var eyeY = hy + headS * 0.52;
      ctx.fillStyle = '#1f2937';
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.ellipse(x + side * headS * 0.18, eyeY, headS * 0.045, headS * 0.07, 0, 0, 6.3);
        ctx.fill();
      });
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = Math.max(2.5, h * 0.014);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (mood === 'sad' || mood === 'jail') {
        ctx.arc(x, hy + headS * 0.88, headS * 0.16, Math.PI * 1.15, Math.PI * 1.85);
      } else if (mood === 'celebrate') {
        ctx.arc(x, hy + headS * 0.66, headS * 0.17, 0, Math.PI);
      } else {
        ctx.arc(x, hy + headS * 0.68, headS * 0.14, Math.PI * 0.15, Math.PI * 0.85);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(244,114,182,.5)';
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.ellipse(x + side * headS * 0.34, hy + headS * 0.7, headS * 0.09, headS * 0.055, 0, 0, 6.3);
        ctx.fill();
      });
      if (look.glasses) {
        ctx.strokeStyle = '#111827'; ctx.lineWidth = Math.max(3, h * 0.016);
        [-1, 1].forEach(function (side) {
          ctx.beginPath();
          ctx.arc(x + side * headS * 0.18, eyeY, headS * 0.14, 0, 6.3); ctx.stroke();
        });
        ctx.beginPath();
        ctx.moveTo(x - headS * 0.04, eyeY); ctx.lineTo(x + headS * 0.04, eyeY); ctx.stroke();
      }
    }
    // hat
    if (look.hat === 1) {
      ctx.fillStyle = shade(look.outfit, 0.75);
      ctx.beginPath(); ctx.arc(x, hy + headS * 0.1, headS * 0.54, Math.PI, 0); ctx.fill();
      rr(x - headS * 0.62, hy + headS * 0.06, headS * 0.62, headS * 0.1, headS * 0.05); ctx.fill();
    } else if (look.hat === 2) {
      ctx.fillStyle = shade(look.pants, 0.8);
      rr(hx - headS * 0.04, hy - headS * 0.16, headS * 1.08, headS * 0.34, headS * 0.14); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, hy - headS * 0.2, headS * 0.13, 0, 6.3); ctx.fill();
    } else if (look.hat === 3) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      var cw = headS * 0.72, cx0 = x - cw / 2, cy0 = hy - headS * 0.05;
      ctx.moveTo(cx0, cy0);
      for (var p = 0; p < 3; p++) {
        ctx.lineTo(cx0 + cw * (p + 0.5) / 3, cy0 - headS * 0.34);
        ctx.lineTo(cx0 + cw * (p + 1) / 3, cy0);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3; ctx.stroke();
    } else if (look.hat === 4) {
      ctx.fillStyle = '#ec4899';
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.ellipse(x + side * headS * 0.24, hy - headS * 0.04,
          headS * 0.22, headS * 0.13, side * 0.5, 0, 6.3); ctx.fill();
      });
      ctx.beginPath(); ctx.arc(x, hy - headS * 0.04, headS * 0.09, 0, 6.3); ctx.fill();
    }
    if (label) {
      ctx.font = '800 ' + Math.round(h * 0.105) + 'px system-ui, sans-serif';
      var tw = Math.min(h * 1.5, ctx.measureText(label).width + h * 0.16);
      var ly = hy - h * 0.14;
      ctx.fillStyle = 'rgba(10,22,48,.78)';
      rr(x - tw / 2, ly - h * 0.075, tw, h * 0.15, h * 0.075); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x, ly + 1, tw - h * 0.08);
    }
    ctx.restore();
  }

  function drawOfficer(t) {
    var x = OFFICER.x, y = OFFICER.y, h = OFFICER.h;
    var bob = Math.sin(t / 620) * 4;
    var stamping = now() - officer.stampAt < 520;
    var stampK = stamping ? Math.sin((now() - officer.stampAt) / 520 * Math.PI) : 0;
    var waving = now() - officer.waveAt < 1400;
    // body behind desk
    var torsoH = h * 0.36, headS = h * 0.31;
    var ty = y - h * 0.47 + bob;
    ctx.fillStyle = 'rgba(60,45,20,.3)';
    ctx.beginPath(); ctx.ellipse(x, y + 6, h * 0.42, h * 0.05, 0, 0, 6.3); ctx.fill();
    // arms: left rests, right stamps / waves
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = h * 0.11;
    ctx.beginPath(); ctx.moveTo(x - h * 0.27, ty + h * 0.06);
    ctx.lineTo(x - h * 0.38, ty + torsoH * 0.82); ctx.stroke();
    var handX = x + h * 0.34, handY = ty + torsoH * 0.8 - stampK * h * 0.3;
    if (waving) {
      handX = x + h * 0.42 + Math.sin(t / 110) * h * 0.05;
      handY = ty - h * 0.3;
    }
    ctx.beginPath(); ctx.moveTo(x + h * 0.27, ty + h * 0.06);
    ctx.lineTo(handX, handY); ctx.stroke();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.arc(x - h * 0.38, ty + torsoH * 0.84, h * 0.055, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(handX, handY, h * 0.055, 0, 6.3); ctx.fill();
    // stamp in right hand
    if (!waving) {
      ctx.fillStyle = '#92400e';
      rr(handX - h * 0.035, handY - h * 0.13, h * 0.07, h * 0.1, h * 0.02); ctx.fill();
      ctx.fillStyle = '#dc2626';
      rr(handX - h * 0.075, handY - h * 0.045, h * 0.15, h * 0.045, h * 0.015); ctx.fill();
    }
    // uniform torso
    ctx.fillStyle = '#2563eb';
    rr(x - h * 0.27, ty, h * 0.54, torsoH + h * 0.1, h * 0.07); ctx.fill();
    ctx.fillStyle = '#1e40af';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.13, ty); ctx.lineTo(x, ty + torsoH * 0.42);
    ctx.lineTo(x + h * 0.13, ty); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.09, ty + 2); ctx.lineTo(x, ty + torsoH * 0.36);
    ctx.lineTo(x + h * 0.09, ty + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.035, ty + h * 0.03); ctx.lineTo(x + h * 0.035, ty + h * 0.03);
    ctx.lineTo(x + h * 0.02, ty + torsoH * 0.62); ctx.lineTo(x, ty + torsoH * 0.72);
    ctx.lineTo(x - h * 0.02, ty + torsoH * 0.62); ctx.closePath(); ctx.fill();
    // gold buttons + badge
    ctx.fillStyle = '#facc15';
    [0.3, 0.52, 0.74].forEach(function (k) {
      ctx.beginPath(); ctx.arc(x - h * 0.17, ty + torsoH * k, h * 0.022, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(x + h * 0.17, ty + torsoH * k, h * 0.022, 0, 6.3); ctx.fill();
    });
    ctx.beginPath(); ctx.arc(x + h * 0.18, ty + torsoH * 0.24, h * 0.045, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3; ctx.stroke();
    // epaulettes
    ctx.fillStyle = '#facc15';
    rr(x - h * 0.3, ty - h * 0.015, h * 0.17, h * 0.05, h * 0.02); ctx.fill();
    rr(x + h * 0.13, ty - h * 0.015, h * 0.17, h * 0.05, h * 0.02); ctx.fill();
    // head
    var hx = x - headS / 2, hy = ty - headS + bob * 0.3;
    ctx.fillStyle = '#f6cfa5';
    rr(hx, hy, headS, headS, headS * 0.16); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3; ctx.stroke();
    // ears + nose + moustache
    ctx.fillStyle = '#f6cfa5';
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.ellipse(x + side * headS * 0.52, hy + headS * 0.55, headS * 0.09, headS * 0.13, 0, 0, 6.3);
      ctx.fill();
    });
    ctx.fillStyle = '#e8b07d';
    ctx.beginPath();
    ctx.ellipse(x, hy + headS * 0.62, headS * 0.07, headS * 0.1, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#5b3a1e';
    rr(x - headS * 0.24, hy + headS * 0.74, headS * 0.48, headS * 0.11, headS * 0.055); ctx.fill();
    // eyes + brows + glasses
    var blink = (t % 3400) < 130;
    ctx.fillStyle = '#1f2937';
    [-1, 1].forEach(function (side) {
      if (blink) {
        ctx.fillRect(x + side * headS * 0.19 - headS * 0.06, hy + headS * 0.5, headS * 0.12, 5);
      } else {
        ctx.beginPath();
        ctx.ellipse(x + side * headS * 0.19, hy + headS * 0.5, headS * 0.045, headS * 0.07, 0, 0, 6.3);
        ctx.fill();
      }
      ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = Math.max(4, h * 0.016); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + side * headS * 0.3, hy + headS * 0.38);
      ctx.lineTo(x + side * headS * 0.09, hy + headS * 0.35);
      ctx.stroke();
    });
    ctx.strokeStyle = '#111827'; ctx.lineWidth = Math.max(4, h * 0.018);
    [-1, 1].forEach(function (side) {
      ctx.beginPath(); ctx.arc(x + side * headS * 0.19, hy + headS * 0.5, headS * 0.155, 0, 6.3); ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(x - headS * 0.035, hy + headS * 0.5);
    ctx.lineTo(x + headS * 0.035, hy + headS * 0.5); ctx.stroke();
    // cap with badge + brim
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath(); ctx.arc(x, hy + headS * 0.16, headS * 0.56, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - headS * 0.56, hy + headS * 0.1, headS * 1.12, headS * 0.14);
    ctx.fillStyle = '#172554';
    ctx.beginPath();
    ctx.ellipse(x, hy + headS * 0.26, headS * 0.62, headS * 0.1, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(x, hy - headS * 0.12, headS * 0.13, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = '900 ' + Math.round(headS * 0.16) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', x, hy - headS * 0.115);
    drawDesk(t);
  }
  function drawDesk(t) {
    var x = OFFICER.x, y = OFFICER.y;
    var w = 430, topY = y - 168;
    // desk body
    ctx.fillStyle = '#b45309';
    rr(x - w / 2, topY, w, 176, 16); ctx.fill();
    ctx.fillStyle = '#92400e';
    rr(x - w / 2, topY + 128, w, 48, 16); ctx.fill();
    // front panel with town emblem
    ctx.fillStyle = '#1d4ed8';
    rr(x - w / 2 + 26, topY + 34, w - 52, 104, 14); ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#eff6ff';
    ctx.beginPath(); ctx.arc(x, topY + 86, 42, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6; ctx.stroke();
    ctx.font = '44px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏘️', x, topY + 88);
    ctx.fillStyle = '#fff';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText('PEBBLETON GATE', x, topY + 22);
    // desktop
    ctx.fillStyle = '#d97706';
    rr(x - w / 2 - 18, topY - 26, w + 36, 34, 12); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.fillRect(x - w / 2 - 18, topY - 26, w + 36, 9);
    // papers, bell, coffee, red/green buttons, stamp pad
    ctx.fillStyle = '#fffdf5';
    ctx.save(); ctx.translate(x - 128, topY - 34); ctx.rotate(-0.09);
    ctx.fillRect(-62, -8, 124, 16); ctx.restore();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.arc(x - 196, topY - 34, 24, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#64748b'; ctx.fillRect(x - 224, topY - 36, 56, 9);
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(x - 196, topY - 62, 8, 0, 6.3); ctx.fill();
    // coffee cup with steam
    ctx.fillStyle = '#fff';
    rr(x + 148, topY - 66, 52, 42, 8); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.beginPath(); ctx.ellipse(x + 174, topY - 64, 24, 7, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(x + 208, topY - 46, 15, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    [-12, 10].forEach(function (dx, i) {
      ctx.beginPath();
      var sx = x + 174 + dx;
      ctx.moveTo(sx, topY - 78);
      ctx.quadraticCurveTo(sx + Math.sin(t / 340 + i * 2) * 9, topY - 104, sx, topY - 128);
      ctx.stroke();
    });
    // verdict buttons
    [['#22c55e', x + 66], ['#ef4444', x + 116]].forEach(function (b) {
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.ellipse(b[1], topY - 26, 24, 9, 0, 0, 6.3); ctx.fill();
      ctx.fillStyle = b[0];
      ctx.beginPath(); ctx.arc(b[1], topY - 40, 19, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.arc(b[1] - 6, topY - 50, 6, 0, 6.3); ctx.fill();
    });
    // stamp pad
    ctx.fillStyle = '#1e3a8a';
    rr(x - 58, topY - 40, 86, 16, 6); ctx.fill();
  }

  function drawParticles(t) {
    particles = particles.filter(function (p) { return t - p.born < p.life; });
    particles.forEach(function (p) {
      var age = (t - p.born) / 1000;
      var px = p.x + p.vx * age;
      var py = p.y + p.vy * age + 0.5 * p.g * age * age;
      var alpha = 1 - (t - p.born) / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      ctx.rotate(p.rot + p.vr * age);
      ctx.fillStyle = p.color;
      if (p.shape === 'heart') {
        ctx.font = Math.round(p.size * 1.7) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('❤️', 0, 0);
      } else if (p.shape === 'star') {
        ctx.font = Math.round(p.size * 1.9) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 0);
      } else if (p.shape === 'circle') {
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.5, 0, 6.3); ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      }
      ctx.restore();
    });
  }
  function drawFloats(t) {
    var fade = TikLive.floats ? TikLive.floats.fadeFactor() : 1;
    floats = floats.filter(function (f) {
      var alive = t - f.born < f.life;
      if (!alive && f.fid && TikLive.floats) TikLive.floats.release(f.fid);
      return alive;
    });
    floats.forEach(function (f) {
      var age = (t - f.born) / f.life;
      var y = f.y - age * 96;
      if (f.fid && TikLive.floats) {
        TikLive.floats.update(f.fid, { x: f.x - 300, y: y - 30, w: 600, h: 60 });
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - age * age)) * fade;
      ctx.font = '900 ' + f.size + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var label = f.count > 1 ? f.text + ' ×' + f.count : f.text;
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(10,22,48,.85)';
      ctx.strokeText(label, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(label, f.x, y);
      ctx.restore();
    });
  }
  function updateWanderers(t) {
    wanderers.forEach(function (w) {
      if (t > w.retarget) {
        w.tx = 150 + rng() * 780;
        w.ty = 845 + rng() * 130;
        w.retarget = t + 2600 + rng() * 3200;
      }
      var dx = w.tx - w.x, dy = w.ty - w.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 8) {
        w.x += dx / dist * 1.15;
        w.y += dy / dist * 1.15;
        w.walk += 0.14;
      } else {
        w.walk += 0.015;
      }
    });
  }
  // seed ambient townsfolk so the town is alive at load
  ['Mabel', 'Old Tom', 'Pippa', 'Bram'].forEach(function (name, i) {
    wanderers.push({ viewer: { name: name, photoUrl: '' }, look: lookFor(name),
      x: 200 + i * 210, y: 880 + (i % 2) * 70, tx: 200 + i * 210,
      ty: 880 + (i % 2) * 70, h: 198, walk: i * 1.7, retarget: 0 });
  });

  var lastHudSecond = -1;
  function frame(t) {
    updateFlow(t);
    updateWanderers(t);
    drawTown(t);
    // depth order: wanderers + queue (back), current, officer+desk
    var actors = [];
    wanderers.forEach(function (w) { actors.push({ y: w.y, w: w }); });
    queue.forEach(function (q) { actors.push({ y: q.y, q: q }); });
    actors.sort(function (a, b) { return a.y - b.y; });
    actors.forEach(function (a) {
      if (a.w) {
        drawCitizen(a.w.viewer, a.w.look, a.w.x, a.w.y, a.w.h, a.w.walk,
          'neutral', a.w.viewer.name);
      } else {
        drawCitizen(a.q.viewer, a.q.look, a.q.x, a.q.y, a.q.h, a.q.walk,
          'neutral', a.q.viewer.name);
        if (a.q.skip) {
          ctx.font = '900 34px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚡', a.q.x + a.q.h * 0.34, a.q.y - a.q.h - 34);
        }
      }
    });
    if (current) {
      var mood = phase === 'stamp' || phase === 'exit'
        ? (current.verdict === 'approved' ? 'celebrate'
          : current.verdict === 'jail' ? 'jail' : 'sad')
        : 'neutral';
      ctx.save();
      if (current.spin) {
        ctx.translate(current.x, current.y - current.h / 2);
        ctx.rotate(current.spin);
        ctx.translate(-current.x, -(current.y - current.h / 2));
      }
      drawCitizen(current.viewer, current.look, current.x, current.y,
        current.h, current.walk, mood, current.viewer.name);
      ctx.restore();
      if (current.gold) {
        ctx.font = '900 44px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👑', current.x, current.y - current.h - 58);
      }
    }
    drawOfficer(t);
    drawParticles(t);
    drawFloats(t);
    // coffee window countdown (1s HUD tick)
    var sec = Math.floor(Date.now() / 1000);
    if (sec !== lastHudSecond) {
      lastHudSecond = sec;
      if (coffeeActive()) {
        el.mood.classList.remove('hidden');
        el.moodSecs.textContent =
          String(Math.max(0, Math.ceil((state.coffeeUntil - Date.now()) / 1000)));
      } else {
        el.mood.classList.add('hidden');
      }
      updateHud();
    }
    requestAnimationFrame(frame);
  }
  updateHud();
  requestAnimationFrame(frame);

  // ---------------------------------------------------------- sim demo
  var params = new URLSearchParams(window.location.search);
  if (params.get('sim') === '1') {
    var simIdx = 0;
    var simRule = function () {
      var name = SAMPLE_NAMES[simIdx % SAMPLE_NAMES.length] +
        (simIdx >= SAMPLE_NAMES.length ? ' ' + (1 + (simIdx / SAMPLE_NAMES.length | 0)) : '');
      var rule = SAMPLE_RULES[simIdx % SAMPLE_RULES.length];
      simIdx += 1;
      TikLive.emit({ type: 'comment',
        viewer: { name: name, photoUrl: '' },
        text: 'in this town, ' + rule });
      if (simIdx % 3 === 0) {
        TikLive.emit({ type: 'like',
          viewer: { name: 'Tapper' + simIdx, photoUrl: '' }, count: 60 });
      }
      if (simIdx % 5 === 0) {
        TikLive.emit({ type: 'gift',
          viewer: { name: name, photoUrl: '' },
          coins: 999, giftName: 'Lion' });
      }
    };
    setTimeout(simRule, 700);
    setInterval(simRule, SETTINGS.simRuleEveryMs);
  }
  window.__tikliveDemoSequence = [
    { delayMs: 300, event: { type: 'comment', viewer: { name: 'Kennedi', photoUrl: '' },
      text: 'in this town, everyone goes to parties except me' } },
    { delayMs: 900, event: { type: 'like', viewer: { name: 'Maya', photoUrl: '' }, count: 200 } },
    { delayMs: 900, event: { type: 'comment', viewer: { name: 'Zahra', photoUrl: '' },
      text: 'in this town, everyone has a soulmate except me' } },
    { delayMs: 900, event: { type: 'gift', viewer: { name: 'Zahra', photoUrl: '' },
      coins: 999, giftName: 'Lion' } },
    { delayMs: 900, event: { type: 'comment', viewer: { name: 'Hamster', photoUrl: '' },
      text: 'in this town, everyone sneezes every second except me' } }
  ];

  TikLive.registerGame(SETTINGS.gameId, {
    settings: SETTINGS,
    getState: function () {
      return {
        game: SETTINGS.gameId,
        phase: phase,
        queue: queue.length,
        current: current ? current.viewer.name : null,
        currentRule: current ? current.rule : null,
        formNo: state.formNo,
        citizenNo: state.citizenNo,
        citizens: state.citizens,
        approved: state.approved,
        denied: state.denied,
        jailed: state.jailed,
        rulesReceived: state.rulesReceived,
        gifts: state.gifts,
        likes: state.likes,
        joins: state.joins,
        coffee: Math.round(state.coffee),
        coffeeActive: coffeeActive(),
        lastVerdict: state.lastVerdict,
        lastJob: state.lastJob,
        lastRule: state.lastRule,
        jobsSeen: state.jobsSeen.length,
        jobBankSize: jobBankSize(),
        charge: D.charge, sealClaims: D.sealClaims, overflows: D.overflows,
        openVotes: D.openVotes, closedVotes: D.closedVotes,
        mode: D.mode && Date.now() < D.modeUntil ? D.mode : null,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - Date.now()) : 0,
        depthDelta: depthDelta(), lastApproveP: D.lastApproveP,
        hazards: D.hazards, hazardActive: Date.now() < D.hazardUntil,
        hazardInMs: Math.max(0, D.nextHazardAt - Date.now()),
        file: D.file ? D.file.count : null,
        fileWins: D.fileWins, hazardWins: D.hazardWins, chantVotes: D.chantVotes,
        comeback: D.comeback ? D.comeback.count : null,
        comebackTarget: D.comeback ? D.comeback.target : null,
        comebackKind: D.comeback ? D.comeback.kind : null,
        comebackUsed: D.comebackUsed, comebackWins: D.comebackWins,
        verdictsSinceAppeal: D.verdictsSinceAppeal,
        deniedPending: D.deniedPending ? D.deniedPending.viewer.name : null,
        goldenPending: D.goldenPending, goldkeyClaims: D.goldkeyClaims,
        giftsSeen: D.giftsSeen, shield: D.shield,
        shieldedPenalties: D.shieldedPenalties,
        banked: JSON.parse(JSON.stringify(D.banked)),
        queueNames: queue.map(function (q) { return q.viewer.name; }),
        queueDetail: queue.map(function (q) { return { name: q.viewer.name,
          guaranteed: q.guaranteed, gold: q.gold, skip: q.skip, tag: q.tag }; }),
        currentGuaranteed: current ? current.guaranteed : null,
        currentGold: current ? current.gold : null,
        currentTag: current ? current.tag : null,
        fanXP: JSON.parse(JSON.stringify(D.fans)), topFan: topFan(),
        rankUps: D.rankUps
      };
    },
    reset: function () {
      queue = []; current = null; phase = 'idle';
      state.coffee = 0; state.coffeeUntil = 0;
      state.rulesReceived = 0; state.gifts = 0; state.likes = 0; state.joins = 0;
      state.lastVerdict = ''; state.lastRule = ''; state.lastJob = '';
      el.mood.classList.add('hidden');
      resetDepthAll(); // depth + Town Hall XP (fresh town book)
      hideForm(); hideIdCard(); updateHud();
      subtitle('OFFICER STAMPS', pickLine('idle', null), null);
    }
  });
})();
