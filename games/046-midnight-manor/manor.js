(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const slug='046-midnight-manor';
  const stage=$('stage'), studio=new URLSearchParams(location.search).has('studioRoom');
  const live=new URLSearchParams(location.search).get('studioRoom')?.startsWith('live-');
  if(live||new URLSearchParams(location.search).has('broadcast'))stage.classList.add('broadcast');
  const show=new ManorTheatre();
  const names=['Heart','Moon','Clover'];
  const doors=names.map((name,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className='door';button.dataset.door=i+1;
    button.style.cssText=`left:${64+324*i}px;--slice:${i*50}%;--tint:${['#ff7c85','#56ddff','#5affbe'][i]}`;
    button.setAttribute('aria-label',`Hide behind door ${i+1}, ${name}`);
    button.innerHTML=`<i class="reflection"></i><i class="halo"></i><i class="case"></i><i class="lining"></i>
      <i class="page"><b>${i+1}</b></i><span class="ribbon" hidden></span>
      <span class="count"><svg viewBox="0 0 36 36"><path d="M3 34V17a15 15 0 0130 0v17l-8-5-7 5-7-5z"/><circle fill="#21192e" cx="13" cy="16" r="3"/><circle fill="#21192e" cx="23" cy="16" r="3"/></svg><span>0</span></span>`;
    button.onclick=()=>manual(String(i+1));
    $('lanes').append(button);return button;
  });
  $('keyRow').innerHTML='<svg viewBox="0 0 44 64"><circle cx="21" cy="16" r="12"/><path d="M21 27v32m0-6h14m-14-10h10"/></svg>'.repeat(3);
  const text=(el,t)=>{if(el.textContent!==String(t))el.textContent=t};
  let noteEnd=0,noteRank=0,lineEnd=0,lastTime=performance.now(),lastDraw=-1;
  let enabled=false,dirty=true,lastCue=-100,paused=false,mute=false,beat=-1;
  function message(line,rank=1,time=2.4){
    if(show.clock<noteEnd&&rank<noteRank)return;
    text($('notice'),line);$('notice').hidden=false;noteEnd=show.clock+time;noteRank=rank;
  }
  const send=data=>{if(studio && parent!==window)parent.postMessage({manor:1,...data},location.origin)};
  function narrate(event,g,data={}) {
    if(enabled && studio)send({event,state:g.snapshot(),...data});
    else if(TikLive.tts.isEnabled() && show.clock-lastCue>4){
      const line=event==='start'?'Quick! Choose one, two, or three to hide from the cat.':
        event==='reveal'?`Door ${g.danger} opened. ${g.caught?'Say save to rescue a ghost!':'Who dares to hide again?'}`:
        event==='vault'?'Watch the flashing numbers. Type all three in order!':
        event==='unlock'?'Treasure! Five stars for each solver!':event==='clue'?`Door ${g.safe} is safe!`:event==='dawn'?(g.keys>=3?'You escaped the manor!':'The Warden wins this night!'):'';
      if(line && TikLive.tts.say(line,{rate:1.1,priority:1}))lastCue=show.clock;
    }
  }
  // Music-box notes share the engine mute control.
  function chime(notes,step=100){
    notes.forEach((hz,i)=>{
      TikLive.audio.note(hz,740,'sine',.056,step*i);
      TikLive.audio.note(hz*2.005,420,'sine',.018,step*i+6);
      TikLive.audio.note(hz*3.014,180,'sine',.008,step*i+11);
    });
  }
  function effect(kind,d,g) {
    dirty=true;
    if(kind==='start'){
      noteEnd=lineEnd=0;show.sync(g);
    }
    show.move(kind,d,g);
    const ai=['start','clue','lock','dawn','reveal','gift','question','warning','rescue','team','follow','join','vault','unlock'];
    if(ai.includes(kind))narrate(kind,g,{name:d.name,chat:d.text});
    switch(kind){
      case 'vault':noteEnd=lineEnd=0;chime([196,294,392,494,587],95);break;
      case 'digit':if(d.id==='local_player')TikLive.audio.pop();break;
      case 'miss':if(d.id==='local_player'){message('Try another order',2,1.5);chime([312,233])}break;
      case 'replay':message('Watch again!',3,1.5);break;
      case 'unlock':noteEnd=lineEnd=0;chime([392,494,587,784,988,1175,1568],108);break;
      case 'bonus':message('★ '+d.name+' got it too!',2);break;
      case 'locked':message(d.name+' is locked in door '+d.door);break;
      case 'score':message(d.name+' · '+d.stars+' stars · Best streak '+d.streak,2);break;
      case 'pick':
        if(d.locked)message(d.name+' locked door '+d.door+' for 3 stars!',3);
        if(g.spots.size<4)TikLive.audio.pop();
        else if(!g.combo || g.age>g.bonusUntil)message(d.name+' chose '+d.door,1,1.35);
        break;
      case 'queued':message(d.name+' · Door '+d.door+' next hunt');break;
      case 'team':message('Three ghosts!  +20 light',3);TikLive.audio.chaChing();break;
      case 'clue':message('Door '+g.safe+' is safe!',4,2.7);TikLive.audio.chaChing();break;
      case 'warning':if(g.preview)message('Pick before the bell!',1);break;
      case 'lock':noteEnd=lineEnd=0;TikLive.audio.thud();break;
      case 'reveal':
        noteEnd=0;TikLive.audio.thud();
        if(g.crowned)message(g.keys===3?'Vault ready for the finale!':'Half the crew survived!  +1 key',4);
        break;
      case 'rescue':
        TikLive.audio.chaChing();
        message(d.count===1?d.name+' is free!':d.count+' ghosts freed!',4);break;
      case 'dawn':
        if(g.keys>=3)TikLive.audio.fanfare();else TikLive.audio.thud();
        if(g.champion)message('★ '+g.champion.name+' · '+g.champion.score+' stars',5,4.8);
        break;
      case 'gift':message(d.name+' sent '+(d.n>=4000?'a room rescue!':d.n===1?'a rescue charm!':'3 rescue charms!'),4);TikLive.audio.fanfare();break;
      case 'join':message('Welcome, '+d.name+'!',1,1.5);break;
      case 'follow':case 'share':message(d.name+' lit a candle',2);break;
      case 'boo':message(d.name+' scared up 10 light!',2);break;
    }
  }
  const game=new ManorHunt(effect,Math.random,()=>TikLive.roundSeconds(22));
  const perks={GLOW:'30 bonus light',EMBER:'BOO adds 25 light',ECHO:'SAVE frees two ghosts'};
  const solo=!stage.classList.contains('broadcast')&&!studio&&parent===window&&!new URLSearchParams(location.search).has('clean');
  $('localPlay').hidden=!solo;
  $('boo').onclick=()=>manual('BOO');
  $('lock').onclick=()=>{
    const on=$('lock').getAttribute('aria-pressed')!=='true';
    $('lock').setAttribute('aria-pressed',String(on));
    if(on)message('Pick a door to lock it in!',2);
  };
  $('save').onclick=()=>manual('SAVE');
  $('score').onclick=()=>manual('SCORE');
  function manual(cmd){
    if(stage.classList.contains('broadcast'))return;
    if(solo&&game.phase==='hide'&&/^[123]$/.test(cmd)&&$('lock').getAttribute('aria-pressed')==='true'){
      cmd='LOCK '+cmd;
      $('lock').setAttribute('aria-pressed','false');
    }
    TikLive.emit({type:'comment',viewer:{id:'local_player',name:'You'},text:cmd});
  }
  $('help').onclick=()=>{$('rulebook').hidden=false;$('back').focus()};
  $('back').onclick=()=>{$('rulebook').hidden=true;$('help').focus()};
  window.addEventListener('keydown',e=>{
    if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
    if(e.key==='Escape')$('rulebook').hidden=true;
    if(/^[123]$/.test(e.key))manual(e.key);
  });
  let lastFlash=-1;
  function vaultUI(g,timer){
    const v=g.vault;
    const t=g.age-v.showAt;
    const playing=!v.opened&&t<3.9;
    const index=t<0?-1:Math.min(2,Math.floor(t/1.3));
    const signal=g.signal;
    const seq=v.inputs.get('local_player')?.seq||'';
    if(lastFlash!==signal){
      if(signal){
        chime([[0],[392,784],[494,988],[587,1175]][signal],28);
        show.burst(540+(signal-2)*324,1110,['#ff678b','#55dcff','#63ffcd'][signal-1],13,.5);
      }
      lastFlash=signal;
    }
    if(dirty){doors.forEach(el=>{el.classList.remove('safe','open');el.querySelector('.ribbon').hidden=true});dirty=false}
    doors.forEach((el,i)=>el.classList.toggle('lit',signal===i+1));
    Array.from($('codeLights').children).forEach((lamp,i)=>{
      const lit=index===i&&!!signal;
      lamp.classList.toggle('flash',lit);
      text(lamp,v.opened?v.code[i]:lit?signal:playing?(i<index?'✦':'·'):(seq[i]||'·'));
    });
    stage.classList.toggle('unlocked',v.opened);
    text($('round'),v.practice?'Practice vault':'The final vault');
    text($('clock'),timer);text($('beat'),v.opened?'OPEN':playing?'WATCH':'TYPE');
    stage.classList.toggle('urgent',!v.opened&&timer<=5);
    $('watch').style.setProperty('--time',v.opened?g.left/7:g.left/g.limit);
    text($('keyLabel'),'3/3 KEYS');
    Array.from($('keyRow').children).forEach(k=>k.classList.add('earned'));
    const won=v.opened;
    text($('action'),won?'Treasure unlocked!':playing?'Watch the numbers':'Type the 3-digit code');
    const waiting=solo&&v.pending.has('local_player');
    text($('detail'),won?short(v.first)+' cracked the vault!':waiting?'Guess saved until the last flash':playing?'Remember the order of the flashes':solo?'Tap the three numbers in order':'Send the numbers in the order they lit up');
    let reward=v.replayed?'Last chance · 5 stars':'Likes speed up the replay';
    if(playing)reward=v.replayed?'Replay · Watch closely':'Bonus round · 5 stars';
    text($('reward'),won?v.solved.size+(v.solved.size===1?' solver':' solvers'):reward);
    text($('points'),won?'+5 ★':v.replayed||playing?'★':v.light+' / 50');
    $('meter').querySelector('i').style.width=(won?100:v.replayed?Math.min(100,g.left/11*100):v.light*2)+'%';
    $('notice').hidden=show.clock>=noteEnd;
    $('line').hidden=show.clock>=lineEnd;
  }
  const short=name=>Array.from(name).slice(0,14).join('');
  function draw(g){
    const hunt=g.phase==='hunt',res=g.phase==='rescue',dawn=g.phase==='dawn';
    const hide=g.phase==='hide',timer=Math.ceil(g.left);
    if(stage.dataset.phase!==g.phase)stage.dataset.phase=g.phase;
    const vault=g.phase==='vault';
    $('codeLights').hidden=$('treasure').hidden=!vault;
    $('localPlay').hidden=!solo||vault;
    if(vault)return vaultUI(g,timer);
    if(stage.classList.contains('unlocked'))stage.classList.remove('unlocked');
    doors.forEach(door=>door.classList.remove('lit'));
    if(beat!==timer){
      beat=timer;
      if(hide&&timer<=5)TikLive.audio.beep(timer===1?782:523,95);
      if(hunt)TikLive.audio.beep([0,165,196,247][timer],480);
      if(res&&timer===7)TikLive.audio.beep(330,290);
    }
    stage.classList.toggle('urgent',hide&&timer<=5);
    text($('round'),dawn?'Night '+g.night:`Hunt ${g.round} of 5`);
    text($('clock'),timer);text($('beat'),hide?'HIDE':hunt?'LOCKED':res&&g.caught?'SAVE':'NEXT');
    $('watch').style.setProperty('--time',(g.left/g.limit).toFixed(3));
    text($('keyLabel'),Math.min(3,g.keys)+'/3 KEYS');
    Array.from($('keyRow').children).forEach((e,i)=>e.classList.toggle('earned',i<g.keys));
    if(solo){
      $('boo').disabled=!hide||g.helpers.has('boo:local_player');
      $('lock').disabled=!hide||!!g.safe||!!g.spots.get('local_player')?.locked;
      if($('lock').disabled)$('lock').setAttribute('aria-pressed','false');
      $('save').disabled=!res||!g.caught||g.rescuers.has('local_player');
    }
    const shift=hide?Math.floor(g.age/3):show.shift;
    if(dirty||shift!==show.shift){
      show.shift=shift;
      show.sync(g);
      doors.forEach((el,i)=>{
        const open=res&&g.danger===i+1, safe=hide&&g.safe===i+1;
        el.classList.toggle('open',open);el.classList.toggle('safe',safe);
        const tag=el.querySelector('.ribbon');
        tag.hidden=!open&&!safe;
        text(tag,open?'FOUND':'SAFE');
        text(el.querySelector('.count span'),g.counts[i]);
      });
      dirty=false;
    }
    let title='Type 1, 2 or 3 to hide',subtitle='One door opens. Don’t let the cat find you!';
    if(hide){
      if(g.safe)subtitle=`Door ${g.safe} is safe. Switch if you’re unlocked!`;
      else if(timer<=5)subtitle='Last chance! Your last door counts.';
      else if(g.perk && timer>=8 && timer<=16)subtitle=perks[g.perk]+' this hunt!';
      else if(timer>=13&&timer<=17)subtitle='Try LOCK 2 for 3 stars. No switching!';
      else if(timer>=8&&timer<=11)subtitle='Type BOO for 10 light. Get a safe door at 100!';
      else if(timer>=18&&g.round%2===0)subtitle='Try 2 WIZARD or 3 CROWN to dress up!';
      else if(g.spots.size>0)subtitle=`${g.spots.size} hiding  ·  Save half to earn a key`;
      else if(g.last.length && timer>10)subtitle=`He found door ${g.last.at(-1)} last time. Dare to go back?`;
    }else if(hunt){
      title='Shhh… he’s hunting!';subtitle='Your doors are locked.';
    }else if(res){
      title=g.caught?'Type SAVE to rescue!':g.preview?'He picked door '+g.danger+'!':'The crew is safe!';
      subtitle=g.preview?'Type a number to join the next hunt':g.caught?
        `${g.caught} trapped  ·  One rescue per viewer`:
        (g.streak>1?`${g.hero.slice(0,14)} survived ${g.streak} in a row!`:`${g.saved} saved  ·  Type a door for next hunt`);
    }else{
      title=g.keys>=3?'You escaped!':g.champion?'The cat wins!':'The house is awake';
      subtitle=`${g.keys} keys  ·  New night in ${timer}s`;
    }
    text($('action'),title);text($('detail'),subtitle);
    const wards=g.wands>=4000?'Room guarded':g.wands?g.wands+(g.wands===1?' rescue charm':' rescue charms'):'';
    text($('reward'),!hide?'Next hunt · '+g.next.size+' hiding':wards||(g.safe?'Likes earn rescue charms':'Like to reveal a safe door'));
    text($('points'),(!hide?g.bank:g.taps)+' / 100');
    $('meter').querySelector('i').style.width=(!hide?Math.min(100,g.bank):g.taps)+'%';
    $('notice').hidden=show.clock>=noteEnd;
    $('line').hidden=show.clock>=lineEnd;
  }
  function reset(){
    send({event:'reset'});show.clear();game.reset();dirty=true;noteEnd=lineEnd=0;draw(game);
  }
  window.addEventListener('message',e=>{
    if(!studio||e.origin!==location.origin||e.source!==parent||e.data?.manorHost!==1)return;
    const data=e.data;
    if(data.type==='demo'&&!live){
      reset();game.openVault(true);draw(game);return;
    }
    if(data.type==='enabled'){
      const changed=enabled!==!!data.on;enabled=!!data.on;
      if(enabled&&changed){send({event:'mute',value:TikLive.audio.isMuted()});narrate('welcome',game)}
      if(!enabled)lineEnd=0;
    }else if(data.type==='line'&&enabled&&data.turn===game.number){
      if(game.grant(data.perk))message(perks[data.perk],3,3.1);
      text($('line'),data.text);lineEnd=show.clock+Math.min(7,Math.max(3,data.text.length/17));
    }
  });
  TikLive.on('*',ev=>game.event(ev));
  // The show's built-in team challenge occupies the same slot as the generic crowd meter.
  window.crowdGoal={play:e=>e,reset:()=>{},state:()=>({votes:game.spots.size,bursts:game.bursts,claps:game.taps})};
  TikLive.registerGame(slug,{settings:{roundSeconds:22},getState:()=>game.snapshot(),reset});
  function animate(now){
    const elapsed=(now-lastTime)/1000;lastTime=now;
    const frozen=TikLive.host.isPaused()||!TikLive.isConnected();
    if(mute!==TikLive.audio.isMuted()){mute=!mute;send({event:'mute',value:mute})}
    if(paused!==frozen){paused=frozen;send({event:'pause',value:paused})}
    if(!frozen){
      game.advance(Math.min(1,elapsed));
      if(dirty||now-lastDraw>=90){draw(game);lastDraw=now}
      show.frame(game,Math.min(.05,elapsed));
    }
    requestAnimationFrame(animate);
  }
  if(solo&&new URLSearchParams(location.search).has('vault'))game.openVault(true);
  draw(game);requestAnimationFrame(animate);
})();
