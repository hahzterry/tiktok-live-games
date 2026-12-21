// ID | chat triggers | challenge title | animated emblem | guide
(() => {
  'use strict';
  const records = `
1|A GO,B GO,GO|Rally|⚡|Pick A or B. Three teammates shouting GO double fighter power for 12 seconds.
2|GOLD,BILLS,GEMS|Gold rush|🪙|Vote for the nozzle. Every 100 likes, three KEY comments open a timed cash vault.
3|LEFT,RIGHT,FLIP|Flip frenzy|📱|Three different pilots steering LEFT or RIGHT unlock 15 seconds of auto-balance and a battery refill.
4|LEFT,RIGHT,SHAKE|Ball sweep|🔵|Vote LEFT or RIGHT. Three players clear eight balls and double suction for 15 seconds.
5|SHORT,MID,LONG,BET SHORT,BET MID,BET LONG|Hill sprint|🏁|Call SHORT, MID or LONG. Three players trigger a group jump, a fuel bonus and nitro.
6|STAMP,FOIL|Stamp crew|🖨️|Comment to print your slip. Three people typing STAMP or FOIL clear a jam and double loyalty stamps for 15 seconds.
7|LEFT,MID,RIGHT|Frost field|❄️|Aim LEFT, MID or RIGHT. Three players cool the magnet and double its pull for 15 seconds.
8|Brazil,Japan,Canada|Flag parade|🚩|Send any supported country or flag. Three players start a parade. Repeat your country for double reinforcements.
9|FLAG,ME,PATCH|Meadow bloom|🌼|Plant a flag with FLAG or ME. Three players bloom the meadow. Each flag adds 10% trimming speed, up to 3×.
10|Japan,Brazil,Canada|Crowd relay|🐾|Choose a country by name or flag. Three fans give every supported runner a speed boost. Trailing runners get extra speed.
11|DOCK,AIM,CENTRE|Clean sweep|🧹|Try DOCK to help the robot. Use CENTRE to change the aim.
12|PUMP,HELP,KRAKEN|Tidal wave|🌊|Help pump the ocean with likes. Watch for the Kraken.
13|HUSH,SHH,DECOY|Quiet steps|🌙|Keep the room quiet with HUSH or try a DECOY.
14|Tokyo,Paris,Bali|Boarding rush|✈️|Pick a destination. Every comment sends a traveler to the airport.
15|CRACK,FLUSH,LIGHT|Diamond fever|💎|Light up the cave with LIGHT or try CRACK to hunt for diamonds.
16|NICE,NAUGHTY,UNWRAP|Present party|🎁|Vote NICE or NAUGHTY. Try UNWRAP when the pile grows.
17|HEAVE,BAIT,GRAB|Monster catch|🐟|Choose BAIT or HEAVE and help reel in a deep-sea monster.
18|ENCORE,DROP,MIC|Dance break|🎵|Call for an ENCORE or try DROP with the rest of the crowd.
19|HOSE,CLIMB,RESCUE|Rooftop heroes|🚁|Use CLIMB or RESCUE to help the stranded crowd.
20|TIDE,CALM,DIG|Beach party|🐚|Write a message for the bottle. Use TIDE or CALM to change the waves.
21|HOT,COOL,FLIP|Butter blitz|🧈|Choose HOT or COOL. Try FLIP to help the butter slide.
22|GENTLE,HARD,CREAM|Bubble pop|🫧|Vote GENTLE or HARD. Try CREAM for a softer touch.
23|NEON,PASTEL,SUNSET|Rainbow splash|🎨|Choose a color palette. Try NEON, PASTEL or SUNSET.
24|SAFE,SEND,HONK|Cliff convoy|🚚|Vote SAFE or SEND on the cliff road. Turn on LIGHTS in fog.
25|MUSIC,JUMP|Big top bash|🎪|Type MUSIC to build the meter and JUMP to cheer on the climb.
26|COZY,QUICK,WARM|North Pole magic|🎄|Send a Christmas wish, then vote COZY or QUICK.
27|COZY,TURBO,BREW|Snow flurry|❄️|Choose COZY or TURBO. Use SHOVEL when the blizzard hits.
28|SOAP,RINSE,SCRUB|Foam party|🫧|Vote SOAP or RINSE. Type SCRUB when the mud storm starts.
29|DASH,CREEP,BREATHE|High wire|🎗️|Balance speed and safety with DASH or CREEP. Use SHOO for birds.
30|LANTERN,BEACON,TORCH|Aurora|✨|Choose a country and try LANTERN or BEACON. Use TORCH in an eclipse.
31|RED,BLUE,WAVE|Stadium roar|🏟️|Pick RED or BLUE and type WAVE to get the stadium moving.
32|WORK,LAW,LOOT|Golden hour|🌅|Try WORK or DRIVE TAXI, then choose LAW or LOOT.
33|EXPRESS,GOURMET,SIZZLE|Chef rush|🍔|Choose EXPRESS or GOURMET. Use VENT when the kitchen heats up.
34|RED,BLUE,GREEN,YELLOW|Lucky roll|🎲|Pick a board color. Try RALLY to support your team.
35|MERCY,STRICT,OBJECTION|Jury duty|⚖️|Enter with ME. Vote MERCY or STRICT, or shout OBJECTION.
36|LOTUS,MARIGOLD,WISH|River lights|🪷|Choose LOTUS or MARIGOLD. Type SHELTER when the wind rises.
37|CHAOS,SHIELD,RESTORE|Glitch storm|👾|Vote CHAOS or SHIELD. Type RESTORE to help recover.
38|RED,BLUE,SHIELD|Team pulse|⭐|Choose RED or BLUE. Use SHIELD to protect your side.
39|RIDE,SCENIC,RAPID|Tram parade|🚋|Type RIDE to board, then choose SCENIC or RAPID.
40|DATE,CANDLE,KARAOKE|Heart shower|💗|Try DATE, then pick CANDLE or KARAOKE for the evening.
41|LEFT,RIGHT,REV|Hill climb|⛰️|Pick LEFT or RIGHT, then use GRIP on the mud.
42|THERMAL,BARRAGE,BURN|Balloon festival|🎈|Send a country to join the skies. Try BURN or THERMAL.
43|NOVA,ORBIT,WARP|Star trail|🌟|Write a word for the galaxy. Vote ORBIT or WARP.
44|TOWER,GOLD,BRICK|Tower rush|🧱|Add a block with a comment. Vote TOWER or GOLD and BRACE for quakes.
45|HUNT,LOOT,DIG|Pirate bounty|🗝️|HUNT for treasure or choose LOOT. Try DIG for buried prizes.
46|1,2,3|Ghost hunt|🗝️|Hide behind 1, 2 or 3. BOO adds light. At 100, a safe door glows. SAVE frees a ghost after the cat strikes. Save half for a key. Earn 3 keys in 5 hunts to unlock the memory vault.
47|JOIN,SHIELD,RALLY|Castle cheers|🏰|Enter with JOIN. Support your team with SHIELD or RALLY.
48|RESCUE,SABOTAGE,WINGS|Sky parade|🪽|Choose RESCUE or SABOTAGE, then help the group with WINGS.
49|DRUM,LANTERN,GARLAND|Festival lights|🏮|Vote LANTERN or GARLAND. Try UMBRELLA in the rain.
50|FEAST,FORTIFY,FANFARE|Royal party|👑|Vote FEAST or FORTIFY. Type GUARD if a dragon arrives.
51|GUARD,BANDIT,GALLOP|Caravan rush|🐎|Choose GUARD or BANDIT. CLEAR the road after a rockslide.
52|A,B,RALLY|Squad spirit|🚩|Join with A or B. Try RALLY to get your teammates involved.
53|LUCES,TAMBOR,DALE|Fiesta|💃|Vote LUCES or TAMBOR. Use VELA when the lights go out.
54|GLOW,CREW,SHAKE|Paint party|🎨|Comment to join the wall, then pick GLOW or CREW.
55|SERENADE,PARADE,POP|Wedding bells|💐|Choose SERENADE or PARADE. Try DETOUR in a traffic jam.
56|HYMN,SILENCE,RELIGHT|Candlelight|🕯️|Leave a kind message. Choose HYMN or SILENCE and help RELIGHT the candles.
57|BALLAD,ANTHEM,SOLO|Encore|🎤|Vote BALLAD or ANTHEM. Sing out for a SOLO.
58|SUNNY,NAP,STEAM|Coffee break|☕|Try SUNNY or NAP. If a dog visits, try SHOO.
59|UZUN,OYUN,ALKIS|Music night|🎶|Take a seat with a comment. Vote UZUN or OYUN and applaud with ALKIS.
60|GOLD,RED,GREEN|Golden summit|🌟|Choose GOLD, RED or GREEN. Use TARP during a monsoon.
61|ANTHEM,BLITZ,BUNKER|Flag frenzy|🏆|Pick a country. Try ANTHEM and use BRACE during quakes.
62|GALLOP,TAILWIND,TURF|Stampede|🐎|Name a country. Choose TAILWIND or TURF and watch for dust storms.
63|PROTECT,SABOTAGE,STOKE|Express rush|🚂|Pick PROTECT or SABOTAGE. Use LANTERN in a blizzard.
64|PASTEL,NEON,THREAD|Charm party|📿|Pick PASTEL or NEON, then type THREAD to help string the beads.
65|A,B,COIL|Snake dance|🐍|Join team A or B. Choose FANG or COIL for the next move.
66|KICK,SWAY,SPIN|Circle dance|🎶|Vote KICK or SWAY, then call for a SPIN.
67|STENCIL,WILDSTYLE,SPRAY|Color wave|🎨|Send ME to join. Vote STENCIL or WILDSTYLE.
68|FOAM,STEAM,SUDS|Dish dash|🫧|Choose FOAM or STEAM. Use MOP to clean up grease.
69|OASIS,MIRAGE,GALLOP|Desert lights|🌵|Pick OASIS or MIRAGE. Find SHADE during a storm.
70|BAIT,LURE,REEL|Big catch|🐟|Choose BAIT or LURE. Try REEL and watch for the heron.
71|NEON,BOUNCE,FIZZ|Slime burst|🧪|Vote NEON or BOUNCE, then use STIR in the lab.
72|SWIFT,CAREFUL,INK|Fast lane|🛂|Try SWIFT or CAREFUL. Use STACK when the paperwork piles up.
73|BOOTS,BALLOON,POP|Bubble shield|🎈|Pick BOOTS or BALLOON. Use VENT if the fog rolls in.
74|SLOW,SWING,GLOW|Vinyl night|🎧|Send a dedication, choose SLOW or SWING, and TUNE away the static.
75|FOCUS,HUSTLE,COFFEE|Coffee rush|☕|Vote FOCUS or HUSTLE, then ask the office for COFFEE.
76|DAWN,DUSK,GLOW|Lantern lights|🪷|Share a wish and pick DAWN or DUSK. Type SHELTER for gusts.
77|MARCH,BLAST,IGNITE|Mars launch|🚀|Join the expedition and pick MARCH or BLAST.
78|SUNNY,FOGGY,BLOOM|Garden bloom|🌻|Vote SUNNY or FOGGY. Type STOMP when moles appear.
79|VEIL,DASH,SNATCH|Crown race|👑|Choose VEIL or DASH. Use HIDE when the patrol passes.
80|SWIFT,HEAVY, RALLY|Crowd cheer|🥊|Vote SWIFT or HEAVY. Type DODGE when the chair appears.
81|WIDE,DEEP,POLISH|Moon dust|🌙|Choose WIDE or DEEP. Try POLISH for a cleaner moon.
82|JAB,HOOK,DUCK|Ring lights|🥊|Join with 1 or 2. Vote JAB or HOOK.
83|SING,DANCE,ENCORE|Spotlight|🎤|Ask the host to SING or DANCE, then shout ENCORE.
84|WIDE,FAST,HOIST|Sky builders|🏗️|Join RED or BLUE. Pick WIDE or FAST and BRACE for wind.
85|TIGHT,WIDE,SQUEEZE|Melon rain|🍉|Pick TIGHT or WIDE. Type SCARE if ants arrive.
86|LASER,MIRROR,SOLO|Disco fever|🪩|Choose LASER or MIRROR, then try SOLO.
87|WET,DRY,DUNE|Sand castle|🐚|Vote WET or DRY. Use SCARE when gulls appear.
88|GARDEN,MARKET,BUILD|Town fair|🏡|Join the town with a comment. Vote GARDEN or MARKET.
89|BLITZ,FORTIFY,DRUM|World tour|🌎|Send your country, then choose BLITZ or FORTIFY.
90|UP,DOWN,SOAR|Cloud burst|☁️|Vote UP or DOWN. Type ANCHOR in a gust.
91|SPEED,SAFETY,SPOTLIGHT|Quiz streak|🧠|Answer with A, B or C. Vote SPEED or SAFETY.
92|SPEED,GRIP,TRICK|Skate jam|🛹|Try SKATE, vote SPEED or GRIP, and BRACE for pigeons.
93|LEFT,RIGHT,SPIRAL|Neon spin|🌀|Pick LEFT or RIGHT, then try SPIRAL.
94|CRUISE,COMFORT,BOARD|Sky lounge|✈️|Type BOARD, then vote CRUISE or COMFORT.
95|DRILL,WRECK,BREAK|Breakthrough|🧱|Type BREAK to help. Choose DRILL or WRECK.
96|ATTACK,DEFEND,OLE|Cup fever|⚽|Name a country, then choose ATTACK or DEFEND.
97|RAKE,SIFT,MAGNET|Lucky find|🧲|Try HINT, guess a square like A1 or pick RAKE or SIFT.
98|A,B,HEAVE|Power push|💥|Pick team A or B. Shout HEAVE to support your side.
99|POWER,GLOVES,KICK|Goal rush|⚽|Try KICK. Vote POWER or GLOVES.
100|SNEAK,SPRINT,CANDLE|Midnight glow|🕯️|Type ESCAPE and choose SNEAK or SPRINT. Use RELIGHT in the dark.
101|SOFT,HARD,ERS|Hot lap|🏎️|Choose SOFT or HARD tires. Try ERS and switch to INTERS in rain.
102|SPIKES,SLIPSTREAM,SURGE|Finish sprint|🏃|Choose SPIKES or SLIPSTREAM. Try SWEEP if a peel appears.
103|BOUNCE,GULP,PUMP|Orbit party|🔵|Enter a country. Choose BOUNCE or GULP.
104|DASH,GUARD,RUN|Last sprint|🧟|Type RUN and choose DASH or GUARD. Use FLARE in fog.
105|SPICY,SWEET,ORDER|Dinner rush|🍲|Type ORDER, then choose SPICY or SWEET.
106|JAZZ,POP,PURR|Cat chorus|🎵|Pick JAZZ or POP. Try PURR or call for an ENCORE.
107|SWEET,SASSY,CHARM|Charm wave|🌹|Choose SWEET or SASSY. Use REBOOT when Mia glitches.
108|SPRINT,ENDURANCE,ANTHEM|Victory lap|🏅|Type a country, then vote SPRINT or ENDURANCE.
109|POLISH,BLAST,FOAM|Spotless sky|🫧|Choose POLISH or BLAST. Try FOAM on the windows.
110|GALLOP,STROLL,LANTERN|Castle lights|🏰|Pick GALLOP or STROLL. Ring BELLS in the mist.
111|FISH,DANCE,CHEER|Reef guard|🐠|Join with FISH. Three players can shield the school for 15 seconds.
112|HAUNT,PROTECT,LANTERN|Ghost parade|👻|Choose HAUNT or PROTECT. Use TORCH during a blackout.
113|DAWN,DUSK,AURA|Star reading|🔮|Ask a question. Vote DAWN or DUSK and try CANDLE during an eclipse.
114|RUSH,GUARD,SPARK|Spark shower|✨|Join the arena and pick RUSH or GUARD.
115|WIDE,SWIFT,GLOSS|Color takeover|🖌️|Choose WIDE or SWIFT. Type SHOO when the seagulls arrive.
116|BLITZ,ENTRENCH,CONVOY|Territory rush|🚩|Name your country. Vote BLITZ or ENTRENCH.
117|LANCE,MALLET,WINCH|Egg rain|🥚|Try HIT and choose LANCE or MALLET. Use SHOO for the hen.
118|DASH,CREEP,CLUCK|Chicken sprint|🐔|Try GO and vote DASH or CREEP. Use HONK at rush hour.
119|SUNNY,SHADE,CHURN|Sprinkle party|🍦|Order mango or mint, then vote SUNNY or SHADE. Share to sell a scoop.
120|GENTLE,STRICT,STAMP|License day|🚗|Write a driving rule. Vote GENTLE or STRICT and try RETEST.
121|DUCK,CAT,ENCORE|Coffee break|☕|Comment “In this town…” with a rule. Vote YES or NO. CUPS starts Star Shuffle. BAKE opens Cake Club. FACT opens the Post. Type MYSTERY to solve a case. Three viewers type WAVE during a parade for fireworks.
122|SONG,DANCE,FORTUNE|Star party|⭐|Ask Gigi for a SONG, DANCE or FORTUNE.
123|BOLT,ORBIT,WAVE|Crew voting|★|Type BOLT, ORBIT or WAVE. One free vote per player each round; gifts do not affect votes.
`.trim().split('\n');
  const shows = new Map();
  for(const line of records){
    const [id,keys,title,icon,cue]=line.split('|');
    const words=keys.split(',').map(k=>k.trim().toUpperCase());
    shows.set(Number(id),{words,title,icon,cue,example:words[0]});
  }
  window.showGuide=id=>shows.get(Number(id));
  const slug=window.__tiklive?.gameId;
  const stage=document.getElementById('stage');
  if(!slug || !stage || new URLSearchParams(location.search).get('classic')==='1')return;
  const n=Number(slug.slice(0,3));
  const show=n===46&&location.pathname.endsWith('/classic.html')
    ? {title:'Moonlight',icon:'🦇',words:['SNEAK','BLAZE','FLARE'],cue:'Vote SNEAK or BLAZE. Type HUSH when bats arrive.'}
    : shows.get(n);
  if(!show)return;
  const panel=document.createElement('aside');
  panel.id='crowdGoal';
  panel.innerHTML='<span></span><div><b></b><em></em></div><strong></strong>';
  const [emblem,label,timer]=panel.children;
  const [heading,caption]=label.children;
  emblem.textContent=show.icon;
  stage.appendChild(panel);
  const styles=document.createElement('link');
  styles.rel='stylesheet';
  styles.href='../../engine/show.css';
  document.head.appendChild(styles);
  const custom={1:'Team rally',2:'Pressure +40',3:'Auto-balance',4:'Double suction',5:'Pit crew boost',
    6:'Double stamps',
    7:'Frost · 2× pull',
    8:'2× reinforcements',
    9:'+10% per flag',
    10:'Relay speed boost',
    111:'School shield',121:'Coffee +30'};
  let end=0,claps=0,bursts=0,praise='',until=0,lastFx=-5000;
  // Use the existing opt-in browser voice and never speak raw chat or commands.
  const hosted=new URLSearchParams(location.search).has('studioRoom');
  let lastSpoken=0,lastAction=Date.now(),tipIndex=0;
  function commentate(line) {
    if(!hosted || Date.now()-lastSpoken<5400 || !window.TikLive.tts.isEnabled())return;
    if(window.TikLive.tts.say(line,{priority:1,rate:1.16}))lastSpoken=Date.now();
  }
  if(hosted)setInterval(()=>{
    if(Date.now()-lastAction<14500 || Date.now()-lastSpoken<18000 || window.TikLive.host.isPaused())return;
    const trigger=show.words[0].toLowerCase();
    const tips=[show.cue,n===1?'Can the blue team pull ahead? Type B to play.':
      'Three different people can start '+show.title+'. Try typing '+trigger+'.',
      'The room is '+(100-claps)+' likes away from the next celebration. Who wants to finish it?'];
    commentate(tips[tipIndex%tips.length]);tipIndex++;
  },3000);
  const votes=new Map();
  const firstParty = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reset() {
    votes.clear();end=claps=bursts=until=0;praise='';
    draw();
  }
  function rain(big=false) {
    if(firstParty.matches || performance.now()-lastFx<(big?600:2600))return;
    lastFx=performance.now();
    const layer=document.createElement('div');
    layer.className='crowdParty';
    stage.appendChild(layer);
    for(let i=0;i<(big?22:10);i++){
      const sprite=document.createElement('i');
      sprite.textContent=i%2?show.icon:'✦';
      const side=i%2?1:-1, start=i%4<2?0:1080;
      const x=start+(start?-1:1)*(50+Math.random()*410);
      const y=410+Math.random()*560;
      layer.appendChild(sprite);
      sprite.animate([
        {transform:`translate(${start}px,1210px) scale(.4)`,opacity:0},
        {transform:`translate(${x}px,${y}px) rotate(${side*24}deg)`,offset:.48,opacity:1,easing:'ease-in'},
        {transform:`translate(${x+side*160}px,1510px) rotate(${side*165}deg) scale(.4)`,opacity:0}
      ],{duration:1250+Math.random()*620,delay:Math.random()*210,fill:'both',easing:'ease-out'});
    }
    setTimeout(()=>layer.remove(),2300);
  }
  function prune(now) {
    for(const [name,t] of votes)if(now-t>=20000)votes.delete(name);
  }
  function draw(){
    const now=Date.now();
    prune(now);
    const active=now<end;
    const remaining=active?Math.ceil((end-now)/1000):votes.size?Math.ceil((votes.values().next().value+20000-now)/1000):0;
    let a=show.title,b='3 players  ·  '+show.words.slice(0,2).join(' or '),c=votes.size+'/3';
    if(window.crowdCommand)b='3 players  ·  send a country or flag';
    if(n===1){a='Crowd meter';b='100 likes light up the stadium';c=claps+'/100'}
    if(active){a=custom[n] || 'Double like power'; b=show.title+'   •   '+bursts+' combo'+(bursts===1?'':'s');c=remaining+'s'}
    else if(remaining)b=(window.crowdCommand?'Country or flag':show.words.slice(0,2).join(' or '))+'   •   '+remaining+'s';
    if(until>now)b=praise;
    if(heading.textContent!==a)heading.textContent=a;
    if(caption.textContent!==b)caption.textContent=b;
    if(timer.textContent!==c)timer.textContent=c;
    panel.classList.toggle('on',active);
    panel.style.setProperty('--filled',active?Math.max(0,(end-now)/150)+'%':n===1?claps+'%':votes.size*100/3+'%');
  }
  function play(e) {
    const now=Date.now();
    prune(now);
    if(e.type!=='like')lastAction=now;
    if(e.type==='like') {
      const total=claps+e.count;
      claps=total%100;
      if(total>=100 && now>=until) {
        praise=e.viewer.name.slice(0,18)+' hit the 100-like mark!';
        until=now+1900;rain();
        commentate('Another hundred likes! Keep it going.');
      }
      // Only change the in-game power of subsequent taps. Counts in the
      // connector, event log, gift tally and leaderboard remain authentic.
      if(now<end && !custom[n])return {...e,count:e.count*2,rawCount:e.count};
    }
    if(e.type==='gift' && e.coins>=100 && now>=until) {
      praise='Thanks, '+e.viewer.name.slice(0,22)+'!';
      until=now+1800;rain();
      commentate('Thank you for the gift! That deserves a celebration.');
    }
    if(n!==1 && e.type==='comment' && now>=end &&
       (window.crowdCommand ? window.crowdCommand(e.text) : show.words.includes(e.text.trim().toUpperCase()))) {
      const id=String(e.viewer.id || e.viewer.name).toLowerCase();
      if(!votes.has(id))votes.set(id,now);
      if(votes.size>=3){
        end=now+15000;bursts++;votes.clear();until=0;rain(true);
        commentate(show.title+' unlocked! '+(custom[n] || 'Your likes count double for fifteen seconds.'));
        window.dispatchEvent(new CustomEvent('crowd-power',{detail:{end}}));
      }
      draw();
    }
    return e;
  }
  window.crowdGoal={play,reset,state:()=>({votes:votes.size,bursts,end,claps})};
  setInterval(draw,350);
  draw();
})();
