import {cameraRig} from './cinema.js';
import {newBook,requestCase,openCase,guess,hurry,tickCase,caseView} from './casebook.js';
import {mysteryStage} from './mystery.js';
import {newGazette,orderPaper,paperTick,paperView,paperVote,paperLine,pollLead,stories} from './gazette.js';
import {newsDesk} from './news-art.js';
import * as fairground from './market.js';
import {booth as marketBooth,drawSpeaker} from './booth.js';
import {parseChat,chatAnswer} from '../../engine/town-chat.js';
import {openParade,waveAt,paradeStats,sparkles} from './parade.js';
import {townArt} from './art.js';
import {campaignArt} from './mascots.js';
import {festivalArt} from './festival.js';
import {newFair,advanceFair,vote,bonus,townLikes,enact,encore,fairStats,termLength} from '../../engine/fair.js';
import {command} from '../../engine/town-commands.js';
import {ordinance,spokenRule,ruling} from '../../engine/ordinance.js';
// Pebbleton town hall, based on the original 121 game and its job bank.
(function () {
  'use strict';

  var SETTINGS = {
    gameId: '121-pebbleton',
    keyword: 'RULE',
    legend: { small: 'Skip line', medium: 'Gold ID', large: 'Gold + party',
              likes: 'Coffee', keyword: 'RULE' },
    queueCap: 12,
    commentCooldownMs: 1600,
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
    var seed = hashOf((entry ? entry.viewer.name + entry.formNo : '') + kind + townNow() / 7000 | 0);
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
  const sim=!document.documentElement.hasAttribute("data-town-live") || /[?&](sim|offline)=1/.test(location.search);
  let owner=sim, room='',seq=0,link,lastSent=0,playing=false,caption='',voiceKind='',blocked=false;
  const speaker=createSpeaker();
  let actor='',chatSerial=Date.now(),chatAside=null;
  const studio=sim&&parent!==window&&new URLSearchParams(location.search).has('studioRoom');
  let voiced=false,steady=false,muted=false,paused=false,lastBeat=0;
  const syncControls=()=>{
    muted=TikLive.audio.isMuted();paused=TikLive.host.isPaused()||!TikLive.isConnected();
    send('mute',muted);send('pause',paused);
    if(muted||paused)stopVoice();
  };
  if(studio)window.addEventListener('message',ev=>{
    if(ev.source!==parent||ev.origin!==location.origin||ev.data?.townHost!==1)return;
    const {type,data}=ev.data;
    if(type==='market'&&owner){
      if(fairground.request(state.market,data,Date.now())){updateMarket();refreshHud()}
      return;
    }
    if(type==='caseDemo'&&new URLSearchParams(location.search).get('studioRoom')==='practice'){
      summon(true);return;
    }
    if(type==='enabled'){
      steady=!!data.steady;
      if(voiced===!!data.on)return;
      voiced=!!data.on;
      if(voiced){TikLive.tts.setEnabled(false);syncControls();check()}
      else stopVoice();
    }else if(voiced&&['silence','speech','ruling','readDue'].includes(type))receiveStage(type,data);
  });
  TikLive.on('*',event=>{
    if(studio&&voiced&&['gift','like','join'].includes(event.type)){
      const {name,id}=event.viewer;
      send('thanks',{type:event.type,viewer:{name,id},count:event.rawCount||event.count});
    }
  });
  var store = TikLive.createStore(SETTINGS.gameId+'-demo');
  var saved = store.load() || {};
  var state = {
    book:newBook(),
    market:fairground.market(Date.now()),
    paper:newGazette(Date.now()),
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
  // The case runs on wall time. A mayor's term, coffee and parade keep their
  // full remaining time while the camera is away from town hall.
  function townNow(){
    const book=state.book;
    return (book.active?.start??state.market?.active?.start??Date.now())-book.offset;
  }
  function persist() {
    store.save({ formNo: state.formNo, citizenNo: state.citizenNo,
      citizens: state.citizens, approved: state.approved,
      denied: state.denied, jailed: state.jailed,
      jobsSeen: state.jobsSeen.slice(-200) });
  }

  var canvas = document.getElementById('pb-canvas');
  var ctx = canvas.getContext('2d');
  const art=townArt(ctx);
  const rig=cameraRig(document.getElementById('stage'),ctx,art);
  const news=newsDesk();
  const candidates=campaignArt(ctx);
  const portraits=campaignArt(document.getElementById('portraits').getContext('2d'));
  const show=festivalArt(ctx);
  state.fair=newFair();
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
  const blank=structuredClone({...state,formNo:0,citizenNo:0,citizens:0,approved:0,denied:0,jailed:0,jobsSeen:[]});
  var rngState = (townNow() % 2147483647) || 12345;
  function rng() { rngState = (rngState * 48271) % 2147483647; return rngState / 2147483647; }
  function now() { return performance.now(); }
  function coffeeActive() { return townNow() < state.coffeeUntil; }

  var SKIN = ['#f6cfa5', '#eeb98a', '#d99a63', '#b97a4a', '#8d5a33', '#6b4226'];
  var HAIR = ['#2b2118', '#5b3a1e', '#8a5a2b', '#c9a227', '#b0b0b0', '#7c3aed', '#ec4899', '#0ea5e9'];
  var OUTFIT = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#14b8a6', '#3b82f6',
    '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
  function lookFor(name) {
    var h = hashOf(name+'@town');
    h = Math.imul(h^(h>>>16),0x7feb352d);
    h = Math.imul(h^(h>>>15),0x846ca68b);
    h = (h^(h>>>16))>>>0;
    return {
      skin: SKIN[h % SKIN.length],
      hair: HAIR[(h >>> 3) % HAIR.length],
      hairStyle: (h >>> 5) % 4,          // 0 cap of hair,1 bun,2 spiky,3 bald
      outfit: OUTFIT[(h >>> 7) % OUTFIT.length],
      pants: OUTFIT[(h >>> 9) % OUTFIT.length],
      hat: (h >>> 11) % 8,
      trim:(h>>>22)%4,
      glasses: ((h >>> 18) % 4) === 0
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
      id: state.formNo,yes:0,no:0,ballots:Object.create(null),raw:String(rule).slice(0,140),
      formNo: state.formNo,
      viewer: viewer,
      rule: clean,
      job: state.formNo%100===0?'Golden Clock Keeper':generateJob(clean, viewer.name),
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
  function lineFull(){
    return queue.length>=64||queue.filter(e=>!e.guaranteed).length>=SETTINGS.queueCap;
  }
  function enqueue(entry, front) {
    if(front&&queue.length>=64){
      // Preserve priority without creating an unbounded on-screen queue.
      D.banked[entry.viewer.name]={guaranteed:true,gold:!!entry.gold,tag:'PRIORITY'};
      state.rulesReceived--;addFloat(540,640,'Gold pass saved · send a rule as the line clears',creamColor,35);
      return false;
    }
    if (!front && lineFull()) {
      addFloat(540,710,'Line full • try again soon',creamColor,32);
      return false;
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
    if (sim && speakPri != null) {
      TikLive.tts.say(text, { priority: speakPri, rate: 1.04, pitch: 0.92 });
    }
  }
  function updateHud() {
    el.citizens.textContent = TikLive.fmtNum(state.citizens);
    el.approved.textContent = TikLive.fmtNum(state.approved);
    el.denied.textContent = TikLive.fmtNum(state.denied + state.jailed);
    el.queueN.textContent = String(queue.length);
    var pct = coffeeActive() ? 100 : Math.round(state.coffee);
    el.coffeeFill.style.width = pct + '%';
    el.coffeeNum.textContent = pct + '%';
    refreshHud();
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
    if(particles.length>260)particles.splice(0,particles.length-260);
  }

  // ---------------------------------------------------------- review flow
  var DESK = { x: 302, y: 1120, h: 292 };       // applicant spot (feet)
  var OFFICER = { x: 742, y: 1150, h: 478 };
  function queueSlot(i) {
    // diagonal queue receding into town, smaller with depth
    return { x: 108+i*94, y: 995-i*29, h: 174-i*14 };
  }
  function showForm(entry) {
    el.formNo.textContent = 'No. ' + String(entry.formNo).padStart(4, '0');
    el.formFace.innerHTML = TikLive.avatarHTML(entry.viewer, 118);
    el.formName.textContent = entry.viewer.name;
    el.formSkip.textContent = entry.tag || 'GOLD PASS';
    el.formSkip.classList.toggle('hidden', !(entry.skip || entry.tag));
    el.formRule.textContent = '“' + entry.raw + '”';
    el.formRule.style.fontSize=entry.raw.length>98?'27px':entry.raw.length>75?'32px':entry.raw.length>49?'35px':'42px';
    put('visits',entry.visits>1?'Visit '+entry.visits:'New arrival');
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

  var SUSPICIOUS = /\b(?:ban(?:ned|ning)?|steal|rob|cheat|lie|lying|jail|prison|kill|fight|hate|kick|trap|scam)s?\b/i;
  function decideVerdict(entry) {
    if (entry.guaranteed) { if (typeof D !== 'undefined' && D) D.lastApproveP = 1; return 'approved'; }
    // Ballots stay changeable right up to the gavel. A unanimous jury can
    // approve a law or give the petitioner a visit without passing the law.
    if((entry.yes>=3&&!entry.no)||(entry.no>=3&&!entry.yes)){
      entry.jury=true;D.lastApproveP=entry.yes?1:0;
      return entry.yes?'approved':'visitor';
    }
    var p = SETTINGS.baseApprove + (coffeeActive() ? SETTINGS.coffeeApproveBonus : 0)
      + (bonus(state.fair,'duck',townNow()) ? 0.10 : 0)
      + depthDelta().approveBonus; // depth OPEN/CLOSED town-gate vote
    if (entry.rule.length < 14) p -= 0.18;            // lazy rule
    if (/except me/i.test(entry.rule)) p += 0.05;     // format bonus
    if (typeof D !== 'undefined' && D) D.lastApproveP = Math.round(p * 1000) / 1000;
    p=Math.max(.04,Math.min(.98,p+Math.max(-.25,Math.min(.25,((entry.yes||0)-(entry.no||0))*.08))));
    D.lastApproveP=Math.round(p*1000)/1000;
    var roll = rng();
    if (roll < p) return 'approved';
    if (SUSPICIOUS.test(entry.rule))return 'jail';
    const rest=rng();
    if(rest<.40)return 'visitor';
    if(rest<.61&&!entry.held&&!lineFull())return 'hold';
    if(rest>.86)return 'jail';
    return 'denied';
  }

  const solo=sim&&!studio&&parent===window&&!new URLSearchParams(location.search).has('clean');
  const stall=marketBooth(solo,word=>TikLive.emit({type:'comment',viewer:{name:'You',id:'solo'},text:word}));
  function updateMarket(){
    const m=state.market,t=Date.now(),g=m.active;
    if(!g){
      if(!m.waiting&&t<m.next)return;
      if(queue[0]?.gold)return;
      if(current||state.book.active||state.book.pending||townNow()<D.hazardUntil)return;
      if(!m.waiting&&(queue.length||state.paper.active||state.paper.waiting||playing||paradeStats(state.parade,townNow())||state.fair.effect?.until>townNow()))return;
      const next=fairground.openMarket(m,t,rng);
      phase='market';phaseAt=now();
      if(!sim||voiced)send('announce',{kind:'start',...fairground.view(m,t),id:next.id});
      TikLive.audio.note(587,170,'sine',.04);TikLive.audio.note(880,210,'sine',.045,130);
      refreshHud();return;
    }
    const kind=fairground.tick(m,t,(name,xp)=>awardXP({name},xp));
    if(!kind)return;
    if(kind==='return'){
      state.book.offset+=t-g.start;
      phase='idle';phaseAt=now();startNext();
    }else{
      if(!sim||voiced)send('announce',{kind,...fairground.view(m,t),id:g.id});
      if(kind==='result'&&g.winners){pourCoffee(15);TikLive.audio.fanfare()}
      else TikLive.audio.pop();
    }
    refreshHud();
  }
  const night=mysteryStage(solo,n=>takeGuess({name:'You',id:'solo'},n),()=>{
    if(!queue.length&&state.book.active?.closed)state.book.replay=true;
  });
  function summon(practice=false){
    const book=state.book;
    if(!owner||book.active)return;
    if(practice)book.next=0;
    if(!requestCase(book,Date.now()))return;
    if(!current)startNext();
    refreshHud();
  }
  let lastPick=0;
  function takeGuess(viewer,n){
    const t=Date.now();
    if(owner&&guess(state.book.active,t,viewer,n)&&t-lastPick>150){
      TikLive.audio.note([392,494,587][n-1],130,'sine',.045);
      lastPick=t;
    }
  }
  function announceCase(kind,c){
    if(!owner||(sim&&!voiced))return;
    const cue={kind,id:c.id};
    if(kind==='caseStart')Object.assign(cue,{missing:c.missing,hat:c.clearHat});
    if(kind==='evidence')cue.item=c.clearItem;
    if(kind==='lastCall')cue.vote=!c.voters?'empty':c.counts.filter(Boolean).length>1?'split':'picked';
    if(kind==='solved')Object.assign(cue,{first:c.first,culprit:c.suspects[c.answer-1].name});
    send('announce',cue);
  }
  function advanceCase(){
    const book=state.book,c=book.active;
    const kind=tickCase(book,Date.now(),(name,xp)=>awardXP({name},xp));
    if(!kind)return;
    announceCase(kind,c);
    if(kind==='evidence')TikLive.audio.chaChing();
    if(kind==='solved'){
      if(c.solved)TikLive.audio.fanfare();else TikLive.audio.thud();
    }
    if(kind==='resume'){
      phase='idle';phaseAt=now();
      if(book.replay&&solo&&!queue.length){book.next=0;requestCase(book,Date.now())}
      book.replay=false;
      startNext();updateHud();refreshHud();
    }
  }
  function currentPaper(){
    const p=state.paper.active;
    return p&&!p.paused&&!current&&!state.book.active&&!state.market.active?p:null;
  }
  function updatePaper(){
    const g=state.paper,t=townNow();
    if(!g.active&&!g.waiting&&t<g.next)return;
    const available=!current&&!queue.length&&!state.book.active&&!state.book.pending&&!state.market.active&&
      t>=D.hazardUntil&&!(state.fair.effect?.until>t)&&!paradeStats(state.parade,t);
    const kind=paperTick(g,t,available&&(!!g.active||!playing||g.waiting));
    if(!kind)return;
    const p=g.active;
    if(p&&(!sim||voiced))send('announce',{kind,id:p.id,story:p.story,result:p.result,poll:p.poll});
    if(kind==='gazette')TikLive.audio.note(740,215,'sine',.046);
    if(kind==='extra'){
      TikLive.audio.thud();
      if(p.KEEP+p.SCRAP>=3){pourCoffee(15);TikLive.audio.fanfare()}
      burst(540,495,32,['#fff7db','#e49a38','#62ebcf'],['rect','star']);
    }
    refreshHud();
  }
  function startNext() {
    if(state.book.active||state.market.active)return;
    if (typeof D !== 'undefined' && D && townNow() < D.hazardUntil) {
      phase = current ? phase : 'idle'; return; // depth FORMSTORM: gate paused
    }
    if(!current&&state.book.pending){
      const c=openCase(state.book,Date.now(),rng);
      phase='mystery';phaseAt=now();hideForm();hideIdCard();
      announceCase('caseStart',c);
      TikLive.audio.note(392,590,'triangle',.07);
      TikLive.audio.note(587,640,'triangle',.06,175);
      return;
    }
    if(!current&&state.market.waiting&&!queue[0]?.gold){updateMarket();return}
    if (current || !queue.length) { phase = current ? phase : 'idle'; return; }
    current = queue.shift();
    phase = 'walkin'; phaseAt = now();
    current.fromX = current.x; current.fromY = current.y; current.fromH = current.h;
    state.visits ||= {};
    const v='@'+current.viewer.name;
    current.visits=state.visits[v]=(state.visits[v]||0)+1;
    current.repeat=state.previous===current.raw?(state.repeats||1)+1:1;
    state.previous=current.raw;state.repeats=current.repeat;
    current.spoken=current.repeat>=3?'The town echo strikes again!':spokenRule(current.rule,17);
    showForm(current);
    announce('prepare',current);
    subtitle(current.viewer.name,current.spoken,null);
    TikLive.audio.pop();
    updateHud();
  }
  function setPhase(p) { phase = p; phaseAt = now(); }

  function applyVerdict(entry) {
    entry.verdict = entry.decision;
    state.lastVerdict = entry.verdict;
    var stampText = ruling[entry.verdict].toUpperCase().replace('!','').replace('THIRTY SECOND','30 SEC');
    el.formStamp.textContent = stampText;
    el.formStamp.className = entry.verdict === 'approved' ? ''
      : entry.verdict;
    officer.stampAt = now();
    $('stage').classList.remove('impact');void canvas.offsetWidth;$('stage').classList.add('impact');
    TikLive.audio.thud();
    if (entry.verdict === 'approved') {
      enact(state.fair,entry,townNow());
      state.citizenNo += 1;
      entry.citizenNo = state.citizenNo;
      state.citizens += 1; state.approved += 1;
      if (state.jobsSeen.indexOf(entry.job) < 0) state.jobsSeen.push(entry.job);
      subtitle('OFFICER STAMPS',
        pickLine(entry.skip ? 'skip' : 'approve', entry), 2);
      burst(OFFICER.x, 760, entry.gold ? 90 : 55,
        ['#facc15', '#4ade80', '#38bdf8', '#f472b6', '#ffffff'], ['rect', 'star', 'circle']);
      hearts(DESK.x, 820, 7);
      TikLive.audio.fanfare();
    } else if(entry.verdict==='visitor'||entry.verdict==='hold'){
      if(entry.verdict==='visitor')state.visitors=(state.visitors||0)+1;
      burst(360,847,42,['#ffba38','#fff9df','#fa7341'],['star','rect']);
      subtitle('OFFICER STAMPS',entry.verdict==='visitor'?'Thirty seconds to explore the town!':'Check the paperwork. You get one more hearing!',null);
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
    if(!['visitor','hold'].includes(entry.verdict))depthOnVerdict(entry);
    persist(); updateHud();
  }

  function finishCurrent() {
    if (!current) return;
    if(current.verdict==='hold'){
      const again=makeEntry(current.viewer,current.raw,{tag:'SECOND HEARING'});
      again.held=true;state.rulesReceived--;queue.splice(Math.min(2,queue.length),0,again);
    }
    if (['visitor','approved'].includes(current.verdict)) {
      // becomes a townsfolk wanderer inside Pebbleton
      wanderers.push({ viewer: current.viewer, look: current.look,until:current.verdict==='visitor'?townNow()+30000:0,
        x: 540, y: 910, tx: 540, ty: 930, h: 124, walk: 0, retarget: 0 });
      trimCrowd();
    }
    current = null;
    hideForm(); hideIdCard();
    phase = 'idle'; phaseAt = now();
    updateHud();
    startNext();
    if(state.book.active)return;
    if (!current) {
      if (typeof D !== 'undefined' && D && townNow() < D.hazardUntil) {
        subtitle('OFFICER STAMPS', 'Formstorm! Comment FILE x3 to clear my desk!', null);
      } else {
        subtitle('OFFICER STAMPS', pickLine('idle', null), null);
      }
    }
  }

  var officer = { stampAt: 0, waveAt: 0, mood: 'neutral',scale:1 };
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
      const waitGuest=(voiced||!sim)&&!e.heardGuest&&!e.synthetic&&dt<2500&&e.repeat<3;
      if (k >= 1 && ((!playing&&!waitGuest)||dt>=7100)) {
        setPhase('read');
        announce('read',e);
        subtitle(e.viewer.name, e.spoken, null);
        officer.waveAt = now();
      }
    } else if (phase === 'read') {
      e.walk += 0.02;
      const reading=playing&&voiceKind==='read';
      const waitForClip=e.readDue&&!e.pitch&&dt<3850;
      if (dt > (queue.length>5?2250:2950)*depthDelta().intervalMult && ((!reading&&!waitForClip)||dt>10800)) {
        setPhase('judge');
        subtitle('OFFICER STAMPS',
          e.skip ? 'A line skipper, huh? Let me see that form…'
            : coffeeActive() ? 'Great mood today. This one looks promising…'
            : 'Hmm… the town council is thinking…', 1);
      }
    } else if (phase === 'judge') {
      e.walk += 0.02;
      if(dt>1400*depthDelta().intervalMult){
        e.decision=decideVerdict(e);
        e.law=(e.jury?'Unanimous! ':'')+ordinance(e.spoken,e.id,e.decision,e.gold);
        setPhase('decision');
        announce('verdict',e);
        subtitle('OFFICER STAMPS',e.law,null);
      }
    } else if(phase==='decision'){
      const ready=e.voiced?(!playing||speaker.remaining()<1050):dt>(e.waitingVoice?5900:3500);
      if(!e.press&&((ready&&dt>1350)||dt>10300))e.press=dt;
      if(e.press&&dt-e.press>=430){setPhase('stamp');applyVerdict(e)}
    } else if (phase === 'stamp') {
      if(e.verdict==='approved'&&dt>=1440&&el.idcard.classList.contains('hidden')){hideForm();showIdCard(e)}
      if (dt > (e.verdict === 'approved' ? 2970 : 1950)) {
        setPhase('exit');
        e.exitFrom = { x: e.x, y: e.y, h: e.h };
        hideIdCard();
        hideForm();
      }
    } else if (phase === 'exit') {
      var k2 = Math.min(1, dt / 1250);
      e.walk += 0.26;
      if (e.verdict === 'approved'||e.verdict==='visitor') {
        // walks through the gate into town (recedes right/back)
        e.x = e.exitFrom.x + (540 - e.exitFrom.x) * k2;
        e.y = e.exitFrom.y + (890 - e.exitFrom.y) * k2;
        e.h = e.exitFrom.h + (124 - e.exitFrom.h) * k2;
      } else if (e.verdict === 'jail'||e.verdict==='hold') {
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
  var CREW_KEY = TikLive.roomKey('121-pebbleton-crew');
  var D = { charge: 0, sealClaims: 0, overflows: 0, overflowUntil: 0,
    openVotes: 0, closedVotes: 0, mode: null, modeUntil: 0, voters: Object.create(null),
    hazards: 0, lastHazardAt: 0, hazardUntil: 0, file: null,
    fileWins: 0, hazardWins: 0,
    nextHazardAt: townNow() + 50000, chantBy: Object.create(null), chantVotes: 0,
    comeback: null, comebackWins: 0, comebackUsed: false,
    verdictsSinceAppeal: 0, deniedPending: null,
    goldenPending: 0, goldkeyClaims: 0, giftsSeen: 0,
    shield: false, shieldedPenalties: 0, banked: Object.create(null), lastApproveP: null,
    fans: Object.create(null), rankUps: 0, sealAt: Object.create(null) };
  try { var savedCrew = JSON.parse(localStorage.getItem(CREW_KEY) || '{}');
    if (savedCrew && typeof savedCrew === 'object') D.fans=Object.assign(Object.create(null),savedCrew); } catch (e) { D.fans = Object.create(null); }
  var RANK_XP = [0, 10, 25, 50, 100];
  var RANK_NAMES = ['Visitor', 'Newcomer', 'Resident', 'Town Regular', 'Honorary Mayor'];
  let saveTimer;
  function flushCrew(){
    if(!saveTimer)return;
    clearTimeout(saveTimer);saveTimer=0;
    try{localStorage.setItem(CREW_KEY,JSON.stringify(D.fans))}catch{}
  }
  function saveCrew(){if(!saveTimer)saveTimer=setTimeout(flushCrew,500)}
  window.addEventListener('pagehide',flushCrew);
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
    if (typeof D === 'undefined' || !D || !D.mode || townNow() >= D.modeUntil) return d;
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
      D.charge = 0; D.overflows++; D.overflowUntil = townNow() + 8000;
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
    if (entry?.decision) entry = queue.find(q=>q.viewer.name===name);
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
      D.comeback = { by: Object.create(null), count: 0, voters: [], kind: 'denied',
        target: D.deniedPending.viewer.name,
        viewer: D.deniedPending.viewer, rule: D.deniedPending.rule };
    } else if (queue.length >= 4) {
      D.comeback = { by: Object.create(null), count: 0, voters: [], kind: 'queue',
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
    var t = townNow();
    D.lastHazardAt = t; D.hazardUntil = t + 8000; D.hazards++;
    D.nextHazardAt = t + 60000;
    D.file = { by: Object.create(null), count: 0 };announce('storm');
    D.chantBy = Object.create(null); D.chantVotes = 0;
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
    clearTimeout(saveTimer);saveTimer=0;
    D.charge = 0; D.sealClaims = 0; D.overflows = 0; D.overflowUntil = 0;
    D.openVotes = 0; D.closedVotes = 0; D.mode = null; D.modeUntil = 0; D.voters = Object.create(null);
    D.hazards = 0; D.lastHazardAt = 0; D.hazardUntil = 0; D.file = null;
    D.fileWins = 0; D.hazardWins = 0; D.nextHazardAt = townNow() + 50000;
    D.chantBy = Object.create(null); D.chantVotes = 0;
    D.comeback = null; D.comebackWins = 0; D.comebackUsed = false;
    D.verdictsSinceAppeal = 0; D.deniedPending = null;
    D.goldenPending = 0; D.goldkeyClaims = 0; D.giftsSeen = 0;
    D.shield = false; D.shieldedPenalties = 0; D.banked = Object.create(null); D.lastApproveP = null;
    D.fans = Object.create(null); D.rankUps = 0; D.sealAt = Object.create(null);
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
    if (townNow() < D.overflowUntil) set(dEls.seal, '💥 INK SPILL!', 'd-bad');
    else set(dEls.seal, D.charge >= 60 ? '🏅 SEAL ' + D.charge + '!' : '🖋️ ink ' + D.charge + '/60 SEAL',
      D.charge >= 60 ? 'd-ready' : '');
    set(dEls.vote, 'OPEN ' + D.openVotes + '·CLOSED ' + D.closedVotes +
      (D.mode === 'open' ? ' 🏘️' : D.mode === 'closed' ? ' 🚧' : ''), D.mode ? 'd-ready' : '');
    if (townNow() < D.hazardUntil) set(dEls.context,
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
      } else if (townNow() - (D.sealAt[name] || 0) >= 5000) {
        D.sealAt[name] = townNow();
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
          D.modeUntil = townNow() + 45000;
          D.openVotes = 0; D.closedVotes = 0; D.voters = Object.create(null);
          addFloat(540, 540, D.mode === 'open'
            ? '🏘️ Gate OPEN 45s — approvals +12, judging slower!'
            : '🚧 Gate CLOSED 45s — approvals -12, judging faster!', '#bfdbfe', 42);
          TikLive.audio.chaChing();
        }
      }
    } else if (word === 'FORMSTORM') {
      if (townNow() < D.hazardUntil || townNow() - D.lastHazardAt < 15000) {
        // desk holds — no storm right now
      } else if (!D.chantBy[name]) {
        D.chantBy[name] = 1; D.chantVotes++;
        if (D.chantVotes >= 3) startHazard(name);
        else addFloat(540, 600, '🗂️ FORMSTORM ' + D.chantVotes + '/3…', '#fda4af', 40);
      }
    } else if (word === 'FILE') {
      if (townNow() < D.hazardUntil && D.file && !D.file.by[name]) {
        D.file.by[name] = 1; D.file.count++;
        awardXP(ev.viewer, 5);
        if (D.file.count >= 3) {
          D.hazardUntil = 0; D.file = null; D.fileWins++;announce('filed');
          pourCoffee(15);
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
    if(!owner||state.book.active||state.market.active)return;
    var t = townNow();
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
    return { name: Array.from(String(ev.viewer?.name||'Viewer')).slice(0,32).join(''),
             photoUrl: (ev.viewer && ev.viewer.photoUrl) || '',
             platform: ev.platform || 'tiktok' };
  }
  function checkMayor(t){
    const election=advanceFair(state.fair,t);
    if(!election)return;
    burst(544,854,72,['#ffce41','#d692ff','#fff8dd','#85f0e0'],['star','rect']);
    TikLive.audio.fanfare();
    refreshHud();
  }
  function participate(ev,word){
    const t=townNow(),f=state.fair;
    checkMayor(t);
    if(word==='ENCORE'){
      const count=encore(f,ev.viewer,t);
      if(!count)return;
      awardXP(ev.viewer,3);
      if(count===2){pourCoffee(15);TikLive.audio.chaChing()}
      else TikLive.audio.pop();
      burst(472,843,32,['#ffd74d','#ff76ae','#91ecf5'],['star','rect']);
      addFloat(540,725,count===2?'Double encore! +15 coffee':ev.viewer.name+' extended the law!',creamColor,34);
    }else{
      const team=word.toLowerCase();
      const changed=vote(f,ev.viewer,team,t);
      if(!changed)return;
      if(changed==='new')awardXP(ev.viewer,2);
      if(t-(state.campaignSound||0)>380){
        state.campaignSound=t;TikLive.audio.pop();
        burst(team==='duck'?174:836,1015,13,[team==='duck'?'#ffbf38':'#e394ff','#fff9df'],['star']);
      }
    }
    refreshHud();
  }
  TikLive.on('comment', function (ev) {
    var text = String(ev.text || '').trim();
    // depth words exact-match, intercepted BEFORE rule enqueue/cooldown/
    // already-in-line — any other comment is a rule, these never are
    const depthWord=command(text);
    if(fairground.festivalWords.includes(depthWord)){
      const t=Date.now(),m=state.market;
      if(fairground.request(m,depthWord,t)){updateMarket();refreshHud()}
      else if(fairground.participate(m.active,ev.viewer,depthWord,t)){
        if(t-(m.chime||0)>180){m.chime=t;TikLive.audio.note(depthWord==='STIR'?784:620,125,'sine',.043)}
        refreshHud();
      }
      return;
    }
    if(depthWord==='FACT'){orderPaper(state.paper,townNow());return}
    if(depthWord==='KEEP'||depthWord==='SCRAP'){
      const changed=currentPaper()&&paperVote(state.paper,ev.viewer,depthWord,townNow());
      if(changed==='new')awardXP(ev.viewer,3);
      if(changed&&townNow()-(state.lastBallot||0)>165){
        state.lastBallot=townNow();
        TikLive.audio.note(depthWord==='KEEP'?880:523,120,'sine',.035);
        refreshHud();
      }
      return;
    }
    if(depthWord==='MYSTERY'){summon();return}
    if(['1','2','3'].includes(depthWord)){takeGuess(ev.viewer,Number(depthWord));return}
    if(depthWord==='MUTE')return;
    if(depthWord==='WAVE'){wave(ev);return}
    if(['DUCK','CAT','ENCORE'].includes(depthWord)){participate(ev,depthWord);return}
    if(depthWord==='HELP'){state.help=townNow()+7000;refreshHud();return}
    if(depthWord==='YES'||depthWord==='NO'){
      if(!current||current.decision||current.guaranteed)return;
      const id='v'+String(ev.viewer.id||ev.viewer.name).toLowerCase();
      const prev=current.ballots[id],vote=depthWord.toLowerCase();
      if(prev===vote)return;
      if(prev)current[prev]--;
      current[vote]++;current.ballots[id]=vote;
      if(!prev)awardXP(ev.viewer,1);
      burst(vote==='yes'?320:700,1320,12,[vote==='yes'?'#42e6af':'#ff7b76','#fff4bf'],['rect','star']);
      refreshHud();return;
    }

    if (['SEAL', 'OPEN', 'CLOSED', 'FORMSTORM', 'FILE', 'APPEAL', 'GOLDKEY']
        .indexOf(depthWord) >= 0) {
      handleDepthWord(ev, depthWord);
      return;
    }
    if (!text || text.charAt(0) === '!') return;
    var viewer = viewerOf(ev);
    const parsed=parseChat(text);
    if(parsed.kind!=='law'){
      if(!owner||command(parsed.text)||!cooldowns.check('chat:'+viewer.name.toLowerCase(),4000))return;
      const xp=D.fans[viewer.name]?.xp||0;
      if(!sim||voiced)send('announce',{kind:'chat',id:++chatSerial,viewer:viewer.name,rule:text.slice(0,120),xp});
      else{
        const answer=chatAnswer(parsed.kind,{...snapshotStats(),xp},parsed.text);
        if(answer)chatAside={text:answer,until:Date.now()+4800};
      }
      refreshHud();return;
    }
    text=parsed.text;
    if (!cooldowns.check('rule:' + viewer.name.toLowerCase(),
        SETTINGS.commentCooldownMs)) return;
    if (findEntry(viewer.name)) {
      addFloat(540, 560, '🧍 ' + viewer.name + ' is already in line', '#bfdbfe', 36);
      return;
    }
    var banked = D.banked[viewer.name];
    if(!banked?.guaranteed&&lineFull()){
      addFloat(540,710,'Line full • try again soon',creamColor,32);
      return;
    }
    var entry = makeEntry(viewer, text);
    entry.actor=parsed.actor;
    entry.x = -140; entry.y = 1010; entry.h = 252;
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

  function startParade(name,coins){
    const t=townNow(),before=state.parade;
    state.parade=openParade(before,t,name,coins);
    if(before!==state.parade){
      TikLive.audio.note(659,242,'sine',.05);
      TikLive.audio.note(988,375,'sine',.04,143);
      if(!current&&!queue.length&&!name)announce('parade');
    }
    refreshHud();
  }
  function wave(ev){
    const t=townNow(),count=waveAt(state.parade,t,ev.viewer);
    if(!count)return;
    awardXP(ev.viewer,5);
    hearts(200+count*160,977,6);
    if(count===3){pourCoffee(25);TikLive.audio.fanfare()}
    else TikLive.audio.note(count===1?523:659,295,'sine',.07);
    refreshHud();
  }
  function addLikes(batch) {
    const before=Math.floor(state.likes/100);
    state.likes += batch;
    if(Math.floor(state.likes/100)>before)startParade('',0);
    hearts(OFFICER.x-120,955,Math.min(12,1+Math.floor(batch/9)));
    state.cheerUntil=townNow()+770;
    addCharge(Math.floor(batch / 10)); // depth: likes raise stamp ink
    pourCoffee((state.pendingCoffee||batch)*SETTINGS.coffeePerLike);
    state.pendingCoffee=0;
  }
  window.addEventListener('crowd-power',()=>pourCoffee(30));
  function pourCoffee(units){
    if (!coffeeActive()) {
      state.coffee = Math.min(SETTINGS.coffeeGoal,state.coffee+units);
      if (state.coffee >= SETTINGS.coffeeGoal) {
        state.coffeeUntil = townNow() + SETTINGS.coffeeWindowSec * 1000;
        announce('coffee');
        state.coffee = 0;
        subtitle('OFFICER STAMPS', pickLine('coffee', null), 2);
        burst(OFFICER.x, 700, 60, ['#facc15', '#f59e0b', '#ffffff'], ['star', 'circle']);
        addFloat(540, 520, '☕ COFFEE TIME!', '#fde68a', 54);
        TikLive.audio.chaChing();
        officer.waveAt = now();
      }
    }
    updateHud();
  }
  TikLive.on('like', function (ev) {
    fairground.whisk(state.market.active,ev.rawCount||ev.count||1);
    hurry(state.book.active,Date.now(),ev.rawCount||ev.count||1);
    const time=townNow(),f=state.fair,count=ev.count||1;
    checkMayor(time);
    const unlocked=f.unlocked;
    state.pendingCoffee=(state.pendingCoffee||0)+townLikes(f,count,time);
    if(!unlocked&&f.unlocked){
      TikLive.audio.fanfare();hearts(480,974,18);
      burst(544,811,40,['#ffdc5e','#ff94e9','#fffde4'],['star']);
      refreshHud()
    }
    state.pendingLikes=(state.pendingLikes||0)+count;state.likeAt ||= time+320;
  });

  TikLive.on('gift', function (ev) {
    fairground.whisk(state.market.active,20);
    var viewer = viewerOf(ev);
    if(state.book.active){
      hurry(state.book.active,Date.now(),50);
      state.book.active.sponsor=viewer.name;
    }
    state.gifts += 1;
    startParade(viewer.name,ev.coins||1);
    depthGift(ev); // depth: gifts raise ink, earn XP, drop golden keys
    delete D.banked[viewer.name];
    var coins = ev.coins || 0;
    var entry = findEntry(viewer.name);
    if(entry?.decision)entry=queue.find(q=>q.viewer.name===viewer.name);
    if (!entry) {
      entry = makeEntry(viewer,
        'the town throws a parade for every visitor',
        { skip: true, gold: true, guaranteed: true });
      entry.synthetic=true;
      entry.x = -140; entry.y = 1010; entry.h = 252;
      if(!enqueue(entry,true)){pourCoffee(12);TikLive.audio.chaChing();return}
    } else {
      entry.skip = true; entry.gold = true; entry.guaranteed = true;
      var idx = queue.indexOf(entry);
      if (idx > 0) { queue.splice(idx, 1); queue.unshift(entry); }
      if (entry === current && !entry.verdict) {
        el.formSkip.classList.remove('hidden');
      }
    }
    pourCoffee(12);
    burst(OFFICER.x, 760, coins >= 500 ? 110 : 55,
      ['#facc15', '#f59e0b', '#ffffff', '#f472b6'], ['star', 'rect', 'circle']);
    addFloat(540, 540, '⚡ ' + viewer.name + ' SKIPPED THE LINE!', '#fde68a', 46);
    if (!current) {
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
      h: 118 + rng() * 28, walk: rng() * 6, retarget: 0 });
    trimCrowd();
    if (kind === 'follow' || kind === 'share') {
      awardXP(viewer, kind === 'follow' ? 5 : 3); // depth Town Hall XP
      addCharge(5); // depth: follows/shares raise stamp ink
      hearts(540, 760, 6);
      if (!current) {
        subtitle('OFFICER STAMPS',
          pickLine(kind, { viewer: viewer, formNo: 0, job: '', rule: '' }), null);
      }
      pourCoffee(4);
    }
    updateHud();
  }
  TikLive.on('join', function (ev) { ambientJoin(ev, 'join'); });
  TikLive.on('follow', function (ev) { ambientJoin(ev, 'follow'); });
  TikLive.on('share', function (ev) { ambientJoin(ev, 'share'); });


  let lastUI=0,lastKey='',mirror=null;
  const creamColor='#fff5cc';
  const put=(id,text)=>{const el=$(id);if(el.textContent!==text)el.textContent=text};
  function renderRace(t){
    const f=state.fair,s=fairStats(f,t),m=s.mayor;
    const tag=$('campaign'),stage=$('stage');
    const type=s.law?f.effect.kind:'';
    if(stage.dataset.law!==type)stage.dataset.law=type;
    tag.classList.toggle('won',!!m);
    tag.classList.toggle('hurry',!m&&s.remaining>0&&s.remaining<=7);
    const first=m==='duck'?'PIP THE DUCK':m==='cat'?'MOCHI THE CAT':'TIED VOTE';
    const caption=m==='both'?'BOTH WIN!':first+' WINS!';
    const celebrating=m&&!f.unlocked&&t-f.won<4000;
    const goal=!!m&&!s.joint&&!celebrating;
    const who=!m&&t-f.cheer<2150&&f.supporter?f.supporter+' voted '+f.lastTeam.toUpperCase():'';
    put('campaign-title',m?(celebrating?caption:(s.joint?'JOINT MAYORS':first)+'  ·  '+s.remaining+'s'):who||'VOTE FOR MAYOR');
    put('duck-count',TikLive.fmtNum(s.duck));put('cat-count',TikLive.fmtNum(s.cat));
    put('race-clock',s.remaining?s.remaining+'s':'VS');
    $('result').hidden=!m;
    if(m)put('result',celebrating?'DUCK '+s.duck+'   •   CAT '+s.cat:s.joint?'Both bonuses are active!':m==='duck'?'Approval odds +10 pts':'Double coffee from likes');
    $('goal').hidden=!goal;
    tag.classList.toggle('goal',goal);
    if(goal)put('goal',s.likes+'/100 likes to unlock both');
    const progress=goal?s.likes/100:m?Math.min(1,s.remaining/(m==='both'?termLength/2000:termLength/1000)):
      s.duck+s.cat?s.duck/(s.duck+s.cat):.5;
    $('split-left').style.width=(progress*100).toFixed(1)+'%';
    return s;
  }
  function refreshHud(){
    const t=townNow(), remaining=Math.ceil((D.hazardUntil-t)/1000);
    const g=state.market.active,play=g&&fairground.view(state.market,Date.now());
    $('stage').classList.toggle('market',!!g);
    const race=renderRace(t),law=race.law;
    const voting=current&&!current.decision&&!current.guaranteed;
    const coffee=coffeeActive();
    $('poll').hidden=!voting||remaining>0;
    $('prompt').hidden=!!voting&&remaining<=0;
    $('idle').hidden=!!current;
    $('stage').classList.toggle('speaking',playing);
    $('stage').classList.toggle('storm',remaining>0);
    $('stage').classList.toggle('judging',phase==='judge');
    $('jury').hidden=!voting;
    $('jury').firstElementChild.style.width=(current&&current.yes+current.no?100*current.yes/(current.yes+current.no):50)+'%';
    put('yes',String(current?.yes||0));put('no',String(current?.no||0));
    const posted=law?Array.from(state.fair.effect.rule):[];
    $('idle').classList.toggle('posted',!!law);
    put('idle-rule',law?posted.slice(0,48).join('')+(posted.length>48?'…':''):[
      'Pizza falls from the sky','All homework is illegal','Every Tuesday is pajama day','Pets get to vote for mayor','Everyone must dance','Donuts count as breakfast','Cats run the bakery','The streets fill with bubbles'
    ][Math.floor(t/6500)%8]);
    const paper=currentPaper();
    news.layout(paper,t);
    const line=paper?paper.result?(paper.KEEP+paper.SCRAP>=3?'Team bonus  ·  +15 coffee!':'3 XP for every voter!'):
      'Type KEEP or SCRAP   ·   '+Math.max(0,Math.ceil((paper.end-t)/1000))+'s':
      remaining>0?'Type FILE to clear the desk  ·  '+(D.file?.count||0)+'/3  ·  '+remaining+'s':
      state.book.pending?'Night Watch starts after this hearing':
      state.help>t?'OPEN or CLOSED to vote on the gate':
      !current&&Date.now()>=state.book.next&&Math.floor(t/5500)%2?'Type MYSTERY to solve a case':
      current?.jury?'Jury ruling  ·  '+current.yes+' YES   '+current.no+' NO':
      current?.gold?'Gold pass  •  Priority entry':D.comeback?'Type APPEAL to help  ·  '+D.comeback.count+'/3':
      D.goldenPending?'Type GOLDKEY for a gold pass':'Comment your town rule!';
    const action=g?(g.closed?g.winners?'Team bonus  ·  +15 coffee':'Next round soon':
      g.game==='BAKE'?'STIR  ·  BERRY or CHOCO':
      play.stage==='pick'?'Type RED, BLUE or GREEN':'Watch first, then vote!'):'';
    put('prompt',action||line);
    let small=coffee?'Coffee time!  '+Math.ceil((state.coffeeUntil-t)/1000)+'s':
      D.mode&&D.modeUntil>t?'Gate '+D.mode+'  •  '+Math.ceil((D.modeUntil-t)/1000)+'s':
      D.charge>=60?'Type SEAL to claim a gold ID':D.chantVotes?'FORMSTORM  •  '+D.chantVotes+'/3 votes':
      ['Likes fill the coffee cup','3 OPEN votes boost approval','Gifts get a gold pass','3 CLOSED votes tighten the rules','Type SEAL to build ink'][Math.floor(t/4600)%5];
    if(law)small=law.title+' '+law.seconds+'s  ·  '+(law.encores<2?'ENCORE '+law.encores+'/2':'Double encore!');
    else if(!coffee&&!D.mode&&D.charge<60&&!D.chantVotes&&!race.mayor&&t%16000<8300)
      small=race.remaining?'DUCK or CAT  ·  One vote each':'Type DUCK or CAT in chat';
    const crowd=window.crowdGoal?.state();
    if(!law&&crowd?.votes)small='Coffee bonus  ·  '+crowd.votes+'/3 voters  ·  DUCK or CAT';
    if(!law&&!coffee&&!crowd?.votes&&t%12500<5600)small=(state.likes%100)+' / 100 likes to start a parade';
    if(voting&&remaining<=0&&!law&&!coffee&&!D.mode)small=current.yes&&current.no?'Split vote · Each vote shifts the odds':'3 unanimous votes decide the case';
    const parade=paradeStats(state.parade,t);
    $('parade').hidden=!parade;
    $('stage').classList.toggle('inParade',!!parade);
    if(parade){
      put('ribbonText',parade.name?'★  '+parade.name+'’s parade  ★':'★  100 likes parade  ★');
      put('paradeGoal',parade.won?'Fireworks!  +25 coffee':'Type WAVE  ·  '+parade.left+'s');
      $('parade').classList.toggle('won',parade.won);
      Array.from($('lanterns').children).forEach((lamp,i)=>lamp.classList.toggle('lit',i<parade.count));
      small=t-state.parade.lastTime<1800?state.parade.last+' waved!  +5 XP':
        parade.won?'Town square lit up by chat!':'3 different viewers trigger fireworks';
    }
    if(paper)small=paper.result?'Town Post  ·  '+state.paper.printed+' printed':
      t-paper.lastAward<1500?paper.voter+' voted!  +3 XP':
      paper.KEEP+paper.SCRAP<3?'3 voters earn the town 15 coffee':'Team bonus unlocked  ·  +15 coffee';
    else if(!current&&!parade&&!law&&!remaining&&t>=(state.paper.cooldown||0)&&t%19000<4200)
      small='Type FACT for a town headline';
    if(g)small=g.closed?(g.first?Array.from(g.first).slice(0,15).join('')+' first!  +15 XP':g.winners?'Winners earn 10 XP':'Thanks for playing!'):
      Date.now()-g.lastAt<1600?g.last:g.game==='BAKE'?'20 likes add a stir  ·  Up to 3':play.stage==='pick'?g.players+' guesses  ·  Fastest earns 15 XP':'Remember the cup with the star';
    else if(state.market.waiting)small=state.market.waiting==='CUPS'?'Star Shuffle is next!':'Cake Club is next!';
    else if(!paper&&!current&&!parade&&!law&&Date.now()>state.market.cooldown&&t%19000>9300)small='Type CUPS or BAKE for a game';
    put('hint',small);
    const pitch=law?law.title+' by '+Array.from(law.author).slice(0,16).join('')+'! '+(law.encores<2?'Type ENCORE to add four seconds.':'That was a double encore!'):
      race.joint?'Two mayors! You get double coffee from likes and better approval odds.':
      race.mayor==='duck'?'Pip is mayor! Send a town rule for better approval odds.':
      race.mayor==='cat'?'Mayor Mochi loves coffee. Tap the screen to fill my cup twice as fast!':
      race.remaining?'Pip the duck or Mochi the cat? Type DUCK or CAT to pick our mayor.':
      ['What’s the one law this town needs? Give me your best idea!','Type DUCK for better approval odds or CAT for double coffee.','Give me a rule about music. If it passes, we all dance!'][Math.floor(t/6900)%3];
    const fallback=paper?(paper.result?'Comment a rule for the next hearing!':paper.poll?paperLine('poll',{story:paper.story,poll:pollLead(paper)}):paper.reply?stories[paper.story][1]:'Should we print this? Vote KEEP or SCRAP in chat!'):
      phase==='idle'?pitch:
      phase==='walkin'||phase==='read'?current?.pitch||current?.spoken||el.subText.textContent:
      phase==='decision'||phase==='stamp'?current?.law||el.subText.textContent:el.subText.textContent;
    const isViewer=playing?voiceKind==='read':phase==='walkin'||phase==='read';
    const editor=playing?voiceKind==='editor':paper?.reply&&!paper.poll&&!paper.result;
    put('speakerName',editor?'Town Advocate':isViewer?(current?.pitch&&current.pitch!==current.spoken?'Advocate for ':'')+(current?.viewer.name||'Applicant'):'Officer Stamps');
    if(playing&&actor){
      put('speakerName',actor+'  ·  Chat');
      $('dialogue').dataset.actor=actor;drawSpeaker(actor,t,steady);
    }else delete $('dialogue').dataset.actor;
    $('dialogue').classList.toggle('reader',isViewer||editor);
    const aside=!current&&chatAside?.until>Date.now()?chatAside.text:'';
    const script=caption||aside||(g?fairground.marketLine(g.closed?'result':g.final?'last':g.cue?'action':'start',play):fallback);
    let visible=script;
    if(!owner&&mirror)visible=mirror.text;
    else if(playing||phase==='decision'){
      // Reveal the ruling with the audio. With speech off, use the silent clock.
      const progress=playing?speaker.progress():Math.max(0,(now()-phaseAt-(current.waitingVoice?2700:0))/3150);
      const words=script.split(/\s+/);
      const n=Math.min(words.length,Math.floor(progress*words.length)+1);
      visible=words.slice(0,n).join(' ');
    }
    put('caption',visible);$('caption').style.fontSize=script.length>115?'29px':script.length>88?'32px':script.length>74?'35px':'41px';
    put('ink',String(D.charge));put('mode',D.mode?D.mode.toUpperCase():D.openVotes+' / '+D.closedVotes);
    $('pb-mood').hidden=true;
    $('unlock').hidden=!blocked||!owner;
    if(current)put('review',current.yes>=3&&!current.no||current.no>=3&&!current.yes?'Unanimous!':
      phase==='judge'?'Last call!':current.yes&&current.no?'Split vote!':'Vote in chat');
  }
  function send(type,data){
    if(studio&&voiced){parent.postMessage({town:1,type,data},location.origin);return}
    if(link?.readyState===1)link.send(JSON.stringify({type,data}));
  }
  function announce(kind,e){
    if(!owner||(sim&&!voiced)||state.book.active)return;
    send('announce',{kind,id:e?.id||townNow(),rule:e?.spoken,gold:e?.gold,jury:e?.jury,
      viewer:e?.synthetic?'':e?.viewer?.name,actor:e?.actor,repeat:e?.repeat>=3,
      result:e?.decision,yes:e?.yes,no:e?.no});
  }
  function snapshotStats(){
    return {phase,fair:fairStats(state.fair,townNow()),queue:queue.length,people:state.citizens,denied:state.denied,jailed:state.jailed,coffee:Math.round(state.coffee),
      activity:state.market.active?.game.toLowerCase(),lastVerdict:state.lastVerdict,
      likes:state.likes,gifts:state.gifts,ink:D.charge,busy:!!(currentPaper()||state.market.active||state.book.active||current||queue.length||D.hazardUntil>townNow()),
      caseReady:!state.book.active&&!state.book.pending&&Date.now()>=state.book.next,
      name:current?.viewer.name,rule:current?.rule,yes:current?.yes,no:current?.no,job:current?.job,verdict:current?.verdict,
      active:coffeeActive(),storm:!!D.file,waiting:queue.slice(0,5).map(q=>q.viewer.name)};
  }
  function publish(){
    lastSent=now();
    if(link?.readyState!==1||!owner||link.bufferedAmount>140000)return;
    send('snapshot',{room,seq,state,queue,current,phase,elapsed:now()-phaseAt,stats:snapshotStats(),D,rngState,
      wanderers,sub:el.subText.textContent,who:el.subWho.textContent,window:TikLive.commentWindow(),
      dialogue:{text:$('caption').textContent,playing,caption,voiceKind,actor}});
  }
  function restore(f){
    if(!f||f.room!==room)return;
    seq=f.seq;state=f.state;state.fair||=newFair();D=f.D;queue=f.queue;current=f.current;phase=f.phase;phaseAt=now()-f.elapsed;
    state.book||=newBook();
    state.market||=fairground.market(Date.now());
    actor=f.dialogue?.actor||'';
    state.paper||=newGazette(townNow());
    rngState=f.rngState;wanderers=f.wanderers;TikLive.restoreCommentWindow(f.window);
    for(const k of ['fans','banked','sealAt','chantBy','voters'])D[k]=Object.assign(Object.create(null),D[k]);
    mirror=f.dialogue;playing=!!mirror?.playing;voiceKind=mirror?.voiceKind||'';caption=mirror?.caption||'';
    const hasId=current?.verdict==='approved'&&phase==='stamp'&&f.elapsed>=1440;
    const key=(current?.id||0)+'-'+(hasId?'id':phase==='exit'?'exit':'form');
    if(key!==lastKey){
      lastKey=key;
      hideIdCard();hideForm();
      if(hasId)showIdCard(current);
      else if(current&&phase!=='exit')showForm(current);
    }
    if(current&&phase!=='exit'&&!hasId){
      if(current.tag||current.skip){
        el.formSkip.classList.remove('hidden');el.formSkip.textContent=current.tag||'GOLD PASS';
      }
      if(current.verdict&&el.formStamp.classList.contains('hidden')){
        el.formStamp.className=current.verdict==='approved'?'':current.verdict;
        el.formStamp.textContent=ruling[current.verdict].toUpperCase().replace('!','').replace('THIRTY SECOND','30 SEC');
        officer.stampAt=now()-f.elapsed;
      }
    }
    subtitle(f.who,f.sub,null);updateHud();
  }
  function stopVoice(){if(playing)speaker.stop();playing=false;caption='';refreshHud()}
  async function check(){
    const lock=await speaker.check();
    if(lock!==undefined&&owner){blocked=lock;send('audioLock',blocked)}
    refreshHud()
  }
  document.addEventListener('click',()=>{if(owner&&blocked)check()},true);
  function connect(){
    link=new WebSocket('ws://'+location.host+(location.search.includes('monitor=1')?'/monitor':'/stage'));
    link.onopen=()=>send('visibility',document.hidden);
    link.onmessage=msg=>{
      const {type,data}=JSON.parse(msg.data);
      receiveStage(type,data);
    };
    link.onclose=()=>{owner=false;stopVoice();setTimeout(connect,1200)};
  }
  function receiveStage(type,data){
      if(type==='tank'){
        flushCrew();
        owner=false;room=data;seq=0;lastKey='';mirror=null;stopVoice();
        state=structuredClone(blank);current=null;phase='idle';queue=[];particles=[];floats=[];
        wanderers=structuredClone(ambient);cooldowns.reset();TikLive.restoreCommentWindow();
        store=TikLive.createStore('pebbleton-'+(room||'practice'));
        CREW_KEY='pebbleton-crew-'+(room||'practice');
        let savedCrew;
        try{savedCrew=localStorage.getItem(CREW_KEY)}catch{}
        if(room)Object.assign(state,store.load(86400000)||{});
        resetDepthAll();
        if(room && savedCrew)try{D.fans=Object.assign(Object.create(null),JSON.parse(savedCrew));saveCrew()}catch{}
        hideIdCard();hideForm();updateHud();
      }else if(type==='owner'){
        owner=data;mirror=null;stopVoice();if(owner){publish();check()}
      }else if(type==='snapshot'){restore(data)}
      else if(type==='event'&&owner&&data.seq>seq){
        seq=data.seq;TikLive.emit(data.e);if(data.e.type==='gift')publish()
      }else if(type==='readDue'&&owner&&current?.id===data.turn&&phase==='read'){
        current.readDue=true;
      }else if(type==='ruling'&&owner&&current?.id===data.turn&&phase==='decision'){
        current.law=data.line;current.waitingVoice=true;
      }else if(type==='speech'&&owner){
        const c=state.book.active;
        if((data.marketId&&data.marketId!==state.market.active?.id)||(data.kind==='guest'&&phase!=='walkin')){
          send('spoken',{id:data.id,skipped:true});return;
        }
        if(data.paperId&&(currentPaper()?.id!==data.paperId||
          data.kind==='poll'&&currentPaper().poll!==pollLead(currentPaper()))){
          send('spoken',{id:data.id,skipped:true});return;
        }
        if(c||data.caseId){
          if(!c||data.caseId!==c.id||data.kind!==(c.closed?'solved':c.finalCall?'lastCall':c.second?'evidence':'caseStart')){
            send('spoken',{id:data.id,skipped:true});return;
          }
        }else if(data.turn && (current?.id!==data.turn || data.kind==='read'&&phase!=='read' || data.kind==='verdict'&&phase!=='decision')){
          send('spoken',{id:data.id,skipped:true});return;
        }
        if(studio&&(muted||paused)){send('spoken',{id:data.id,skipped:true});return}
        if(data.kind==='read'&&current)current.pitch=data.line;
        if(data.kind==='verdict'){current.law=data.line;current.voiced=true}
        if(data.kind==='guest'&&current)current.heardGuest=true;
        playing=true;caption=data.line;voiceKind=data.kind;actor=data.actor||'';refreshHud();
        speaker.play(data,(failed,locked)=>{
          blocked=!!locked;playing=false;caption='';refreshHud();send('spoken',{id:data.id,failed,blocked});
          if(blocked)send('audioLock',true);
        });
      }else if(type==='silence')stopVoice()
  }
  document.addEventListener('visibilitychange',()=>send('visibility',document.hidden));

  const heartShape=new Path2D('M0 16 C-8 9 -21 0 -17 -10 Q-10 -21 0 -10 Q10 -21 17 -10 C21 0 8 9 0 16Z');
  const starShape=new Path2D('M0 -17 L4 -6 16 -5 7 3 10 14 0 8 -10 14 -7 3 -16 -5 -4 -6Z');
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
        ctx.scale(p.size/25,p.size/25);
        ctx.fill(heartShape);
        ctx.lineWidth=2;ctx.strokeStyle='#a72b47';ctx.stroke(heartShape);
        ctx.beginPath();ctx.ellipse(-10,-8,4,2,-.7,0,Math.PI*2);ctx.fillStyle='#ffdfa7';ctx.fill();
      } else if (p.shape === 'star') {
        ctx.scale(p.size/21,p.size/21);
        ctx.fill(starShape);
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
    floats.slice(-1).forEach(function (f) {
      var age = (t - f.born) / f.life;
      var y = 736 - age*72;
      if (f.fid && TikLive.floats) {
        TikLive.floats.update(f.fid, { x: f.x - 300, y: y - 30, w: 600, h: 60 });
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - age * age)) * fade;
      ctx.font = f.size + 'px Lilita, system-ui';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var label = (f.count > 1 ? f.text + ' ×' + f.count : f.text).replace(/^[^\p{L}\p{N}]+/u,'');
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(10,22,48,.85)';
      if(label.length>40)label=label.slice(0,39)+"…";
      ctx.strokeText(label, 508, y,890);
      ctx.fillStyle = f.color;
      ctx.fillText(label, 508, y,890);
      ctx.restore();
    });
  }
  function trimCrowd(){
    if(wanderers.length<=9)return;
    const ordinary=wanderers.findIndex(w=>!w.until);
    wanderers.splice(Math.max(0,ordinary),1);
  }
  function updateWanderers(t) {
    wanderers=wanderers.filter(w=>!w.until||w.until>townNow());
    wanderers.forEach(function (w) {
      if (t > w.retarget) {
        w.tx = w.until?380+rng()*150:150+rng()*780;
        w.ty = 936 + rng() * 48;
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
      ty: 880 + (i % 2) * 70, h: 128, walk: i * 1.7, retarget: 0 });
  });

  const ambient=structuredClone(wanderers);
  var lastHudSecond = -1;
  function advance(t){
    if(!owner)return;
    checkMayor(townNow());
    if(state.pendingLikes && townNow()>=state.likeAt){
      addLikes(state.pendingLikes);state.pendingLikes=state.likeAt=0;
    }
    if(state.book.active)advanceCase();
    else{
      updateMarket();
      if(!state.market.active)updateFlow(t);
    }
    updatePaper();
    if(!sim && t-lastSent>=215)publish();
    if(studio&&voiced){
      if(muted!==TikLive.audio.isMuted()||paused!==(TikLive.host.isPaused()||!TikLive.isConnected()))syncControls();
      if(t-lastBeat>300){
        lastBeat=t;
        const {phase,busy,coffee,fair,caseReady,activity,lastVerdict,active}=snapshotStats();
        if(fair.law)delete fair.law.author;
        send('beat',{phase,busy,coffee,fair,caseReady,activity,lastVerdict,active});
      }
    }
  }
  setInterval(()=>{if(owner&&document.hidden)advance(now())},180);
  let prevFrame=0,booth=1,lastPortrait=-Infinity;
  function frame(t) {
    const delta=Math.max(0,Math.min(80,t-prevFrame));prevFrame=t;
    advance(t);
    if(state.book.active){
      night.render(state.book.active,t,Date.now(),steady,queue.length);
      requestAnimationFrame(frame);return;
    }
    night.hide();
    const elapsed=Math.max(0,t-phaseAt);
    const paper=currentPaper();
    stall.draw(state.market.active,Date.now(),steady);
    const angle=rig.choose(t,phase,elapsed,current,steady,playing&&voiceKind!=='read',!!paper||!!state.market.active||!!(playing&&actor));
    if(t-lastUI>160){lastUI=t;refreshHud()}

    updateWanderers(t);
    officer.scale+=((phase==='idle'?1:.79)-officer.scale)*(1-Math.exp(-delta/165));
    const stamp=townNow(),fair=state.fair;
    const groove=fair.effect?.kind==='disco'&&fair.effect.until>stamp;
    if(t-lastPortrait>65){portraits.ballot(fair,t,stamp);lastPortrait=t}
    if(angle!=='square'){
      rig.close(t,phase,elapsed,current,officer,playing&&(voiceKind==='read')===(angle==='advocate'),coffeeActive(),D.hazardUntil>townNow());
    }else{
    art.town(t,D.mode,phase,D.hazardUntil>townNow(),coffeeActive(),['approved','visitor'].includes(current?.verdict));
    show.behind(fair,t,stamp);
    // depth order: wanderers + queue (back), current, officer+desk
    var actors = [];
    wanderers.forEach(function (w) { actors.push({ y: w.y, w: w }); });
    queue.slice(0,5).forEach(function (q,i) { actors.push({ y: q.y, q: q, index:i }); });
    actors.sort(function (a, b) { return a.y - b.y; });
    actors.forEach(function (a) {
      if (a.w) {
        art.extra(a.w,a.w.y-(groove?Math.abs(Math.sin(t/158))*29:0),t,true);
        if(a.w.until)art.timer(a.w.x,a.w.y-a.w.h*1.35-10,Math.ceil((a.w.until-townNow())/1000));
      } else {
        const wave=(770-(state.cheerUntil-townNow())-a.index*76)/395;
        const hop=wave>0&&wave<1?Math.sin(wave*Math.PI)*31:groove?Math.abs(Math.sin(t/158+a.index*.56))*32:0;
        art.extra(a.q,a.q.y-hop,t,Math.abs(queueSlot(a.index).x-a.q.x)>6||hop>0);
        if (a.q.skip) {
          ctx.save();ctx.translate(a.q.x+a.q.h*.34,a.q.y-a.q.h-34);
          ctx.fillStyle='#ffdc4c';ctx.fill(starShape);ctx.restore();
        }
      }
    });
    booth=Math.max(0,Math.min(1,booth+(current?-delta/224:delta/495)));
    candidates.booth(fair,t,stamp,booth);
    if (current) {
      var mood = phase === 'stamp' || phase === 'exit'
        ? (['visitor','approved'].includes(current.verdict) ? 'celebrate'
          : current.verdict === 'jail' ? 'jail' : 'sad')
        : 'neutral';
      ctx.save();
      if (current.spin) {
        ctx.translate(current.x, current.y - current.h / 2);
        ctx.rotate(current.spin);
        ctx.translate(-current.x, -(current.y - current.h / 2));
      }
      art.citizen(current.viewer, current.look, current.x, current.y,
        current.h,current.walk,mood,phase==='exit'?'':current.viewer.name,t,phase==='walkin'||phase==='exit',playing&&voiceKind==='read',current.gold);
      ctx.restore();
    }
    officer.mood=current?.verdict;
    art.officer(t,phase,officer,coffeeActive(),playing&&!actor&&!['read','editor'].includes(voiceKind),phase==='stamp',D.hazardUntil>townNow());
    if(paper)news.paint(paper,t,stamp,playing&&voiceKind==='editor',steady);
    show.foreground(fair,t,stamp);
    }
    if(angle!=='seal'){
      sparkles(ctx,state.parade,stamp,$('stage').classList.contains('steady'));
      ctx.save();
      if(angle!=='square'){
        ctx.beginPath();ctx.rect(0,0,216,1920);ctx.rect(850,0,230,1920);ctx.clip();
      }
      drawParticles(t);
      ctx.restore();
      if(angle==='square')drawFloats(t);
    }
    // coffee window countdown (1s HUD tick)
    var sec = Math.floor(townNow() / 1000);
    if (sec !== lastHudSecond) {
      lastHudSecond = sec;
      if (coffeeActive()) {
        el.mood.classList.remove('hidden');
        el.moodSecs.textContent =
          String(Math.max(0, Math.ceil((state.coffeeUntil - townNow()) / 1000)));
      } else {
        el.mood.classList.add('hidden');
      }
      updateHud();
    }
    requestAnimationFrame(frame);
  }
  updateHud();
  if(!sim)connect();
  requestAnimationFrame(frame);

  // ---------------------------------------------------------- sim demo
  var params = new URLSearchParams(window.location.search);
  if(solo&&params.get('mystery')==='1')summon(true);
  if(solo&&params.get('fact')==='1')orderPaper(state.paper,townNow());
  if(solo&&params.get('market'))fairground.request(state.market,params.get('market').toUpperCase(),Date.now());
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
        game: SETTINGS.gameId,fair:fairStats(state.fair,townNow()),
        market:fairground.view(state.market,Date.now()),marketQueued:state.market.waiting,marketWins:state.market.won,
        marketCooldown:Math.max(0,Math.ceil((state.market.cooldown-Date.now())/1000)),
        phase: phase,shot:state.book.active?'mystery':$('stage').dataset.shot,jury:!!current?.jury,
        mystery:caseView(state.book,Date.now()),caseQueued:state.book.pending,caseWins:state.book.wins,
        gazette:paperView(state.paper,townNow()),printed:state.paper.printed,paperQueued:state.paper.waiting,
        paperCooldown:Math.max(0,Math.ceil(((state.paper.cooldown||0)-townNow())/1000)),
        caseCooldown:Math.max(0,Math.ceil((state.book.next-Date.now())/1000)),
        parade:paradeStats(state.parade,townNow()),
        queue: queue.length,
        current: current ? current.viewer.name : null,
        currentRule: current ? current.rule : null,yes:current?.yes||0,no:current?.no||0,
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
        mode: D.mode && townNow() < D.modeUntil ? D.mode : null,
        modeRemainingMs: D.mode ? Math.max(0, D.modeUntil - townNow()) : 0,
        depthDelta: depthDelta(), lastApproveP: D.lastApproveP,
        hazards: D.hazards, hazardActive: townNow() < D.hazardUntil,
        hazardInMs: Math.max(0, D.nextHazardAt - townNow()),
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
      if(voiced){send('reset');stopVoice()}
      queue = []; current = null; phase = 'idle';state.fair=newFair();
      state.market=fairground.market(Date.now());chatAside=null;
      state.book=newBook();state.paper=newGazette(townNow());night.hide();
      state.pendingCoffee=state.likeAt=state.pendingLikes=0;state.parade=null;
      particles=[];floats=[];cooldowns.reset();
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
