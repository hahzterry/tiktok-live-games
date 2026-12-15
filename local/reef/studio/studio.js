const $ = id => document.getElementById(id);
const player=createSpeaker();
let socket, room, demo, previousBoard;
const icons={like:'\ue0f2',gift:'\ue0e1',comment:'\ue40d',share:'\ue156',join:'\ue3a6',follow:'\ue1a4'};
function element(tag,text,style=''){
  const node=document.createElement(tag);
  node.className=style;
  node.textContent=text;
  return node;
}
function send(type,data) {
  if (socket.readyState===1) socket.send(JSON.stringify({type,data}));
  else $('info').textContent='Reconnecting to the local game…';
}
function activity(event) {
  const log=$('log');
  log.querySelector('.empty')?.remove();
  const row=element('div','','row');
  const label={like:'+'+event.count+' likes',gift:event.coins+' coins',comment:event.text,follow:'followed',join:'joined',share:'shared'};
  row.append(element('i',icons[event.type]),element('strong',event.viewer.name),element('span',label[event.type]));
  log.prepend(row);
  while(log.children.length>60) log.lastChild.remove();
}
function renderRoom(data) {
  if (room && data.handle!==room.handle) {
    $('log').replaceChildren(element('div','Waiting for the first interaction','empty'));
    stopDemo();
  }
  room=data;
  const local=data.status==='Local';
  $('state').textContent=local?'Offline':data.status;
  $('state').classList.toggle('live',data.status==='Live');
  $('overlayStatus').classList.toggle('live',data.playing);
  $('overlayStatus').textContent=data.playing ? 'Game connected · '+(data.overlays||1)+' view'+(data.overlays>1?'s':'') : 'No game source open';
  $('launch').hidden=data.playing;
  $('mode').textContent=local?'Practice':'@'+data.handle;
  $('handle').disabled=!local;
  if (!local) $('handle').value='@'+data.handle;
  $('connect').textContent=local?'Connect':'Disconnect';
  $('bench').disabled=$('demo').disabled=!local || !data.playing;
  if(!data.playing || !local)stopDemo();
  for(const button of document.querySelectorAll('[data-control]'))button.disabled=!data.playing;
  const settings=data.settings;
  if(!settings)return;
  for(const el of document.querySelectorAll('[data-setting]'))el.checked=settings[el.dataset.setting];
  if(document.activeElement!==$('threshold'))$('threshold').value=settings.threshold;
  if(document.activeElement!==$('speed'))$('speed').value=settings.speed;
  if(document.activeElement!==$('gap'))$('gap').value=settings.gap||1.5;
  $('gapLabel').textContent=$('gap').value+' s';
  $('gap').disabled=!settings.host;
  const toggle=key=>document.querySelector('[data-setting="'+key+'"]');
  toggle('replies').disabled=!settings.comments;
  toggle('fishAudio').disabled=toggle('routerChat').disabled=!data.routerReady;
  toggle('fallback').disabled=!settings.fishAudio||!data.routerReady;
  const fish=settings.fishAudio && data.routerReady;
  $('voiceService').textContent=fish?'Fish S3 Pro · free':'Kyla · AssemblyAI';
  $('rate').textContent=Number($('speed').value).toFixed(2)+'×';
  $('drop').disabled=!local || !settings.shark || !data.playing;
  $('listen').disabled=!data.voiceReady;
  const active=data.voiceReady && data.playing && settings.voice && (data.status==='Live'||local && settings.practice);
  $('voiceState').classList.toggle('live',active && !data.voiceError);
  $('voiceState').textContent=!data.voiceReady?'Missing voice key':data.voiceError || (!settings.voice?'Speech off':!data.playing?'Waiting for game':!active?(local?'Ready for LIVE · practice silent':'Waiting for LIVE'):data.hosting?(data.hostLine?'Hosting · '+data.lastSource:'Preparing commentary…'):data.speaking?'Speech queue · '+data.speaking:'Ready to speak'+(settings.host?' · listening':''));
  $('hostLine').textContent=data.hostLine||'';
  $('hostInfo').textContent=[data.played+' clips played', data.hosted+' host lines',
    fish && data.voicePaused?'Fish cooling down':'',
    !settings.routerChat || !data.routerReady || data.chatPaused?'Local replies':'Free AI on'].filter(Boolean).join(' · ');
  const blocked=data.voiceError?.startsWith('Click the game');
  $('voiceState').classList.toggle('blocked',!!blocked);
  $('info').textContent=data.error || (blocked?'Audio blocked. Click once inside the game window. The next viewer event will retry speech.':data.stale?'Refresh any older game sources or tabs to load this version.':'');
}
function openStudio(){
  socket=new WebSocket('ws://'+location.host+'/studio');
  socket.onmessage=message=>{
    const {type,data}=JSON.parse(message.data);
    if (type==='room') renderRoom(data);
    if (type==='activity') activity(data);
    if (type==='stats')renderBoard(data);
    if (type==='voiceTest') {
      if(data.error){$('testState').textContent=data.error;return}
      $('testState').textContent='Playing preview…';
      player.play(data,failed=>{$('testState').textContent=failed?'Playback blocked. Try again.':'Preview complete.'});
    }
  };
  socket.onclose=()=>{
    stopDemo();
    $('state').textContent='Reconnecting';
    $('state').classList.remove('live');
    $('overlayStatus').classList.remove('live');
    $('overlayStatus').textContent='Checking game…';
    $('bench').disabled=$('demo').disabled=$('drop').disabled=true;
    $('info').textContent='Waiting for the local game server…';
    setTimeout(openStudio,1500);
  };
}
openStudio();
for(const el of document.querySelectorAll('[data-setting]')){
  el.onchange=()=>{
    if(el.dataset.setting==='voice' && !el.checked){player.stop();$('testState').textContent=''}
    send('configure',{[el.dataset.setting]:el.checked});
  };
}
$('listen').onclick=()=>{$('testState').textContent='Generating sample…';send('voiceTest')};
$('skip').onclick=()=>{player.stop();$('testState').textContent='';send('skip')};
$('threshold').onchange=()=>{
  if(!$('threshold').reportValidity())return;
  send('configure',{threshold:Number($('threshold').value)});
};
$('speed').oninput=()=>{$('rate').textContent=Number($('speed').value).toFixed(2)+'×'};
$('speed').onchange=()=>send('configure',{speed:Number($('speed').value)});
$('gap').oninput=()=>{$('gapLabel').textContent=$('gap').value+' s'};
$('gap').onchange=()=>send('configure',{gap:Number($('gap').value)});
$('drop').onclick=()=>{
  if(!$('threshold').reportValidity())return;
  sample('gift',{coins:Number($('threshold').value)});
};
$('channel').onsubmit=e=>{
  e.preventDefault();
  if(room?.handle) return send('disconnect');
  const name=$('handle').value.trim().replace(/^@/,'');
  if(!/^[\w.]{2,24}$/.test(name)) return $('info').textContent='Enter your TikTok username without a URL.';
  send('connect',name);
};
function sample(type,options={}) {
  send('sample',{type,name:$('visitor').value,...options});
}
$('bench').addEventListener('click',e=>{
  const button=e.target.closest('button');
  if (!button) return;
  const {sample:action,gift}=button.dataset;
  if (gift) sample('gift',{coins:Number(gift)});
  else if (['fish','dash','open','bite','dance','rank','cheer'].includes(action)) sample('comment',{text:action});
  else if (action==='buffet')sample('like',{count:500});
  else if (action) sample(action,{count:100});
});
$('chat').onsubmit=e=>{
  e.preventDefault();sample('comment',{text:$('message').value});$('message').value='';
};
function stopDemo(){
  clearInterval(demo);
  demo=null;
  $('demo').lastChild.textContent='Run demo';
}
$('demo').onclick=()=>{
  if(demo) return stopDemo();
  const sequence=[
    ['comment','Coral','FISH'],['comment','Kai','OPEN'],['comment','Luna','FISH'],
    ['like','Finn',100],['gift','Luna',199],['comment','Kai','DASH'],['gift','Coral',1],
    ['comment','Finn','DASH'],['share','Milo'],['comment','Luna','DASH'],['gift','Kai',999],
    ['comment','Milo','DASH'],['like','Coral',400],['follow','Nori'],['join','Sandy'],
    ['comment','Nori','BITE'],['comment','Milo','BITE'],['comment','Sandy','BITE'],
    ['comment','Coral','COLOR rainbow'],['comment','Nori','CHEER @Coral'],
    ['comment','Milo','DANCE'],['comment','Kai','DANCE'],['comment','Luna','DANCE'],['comment','Luna','RANK']
  ];
  $('demo').lastChild.textContent='Stop demo';
  function next(){
    const [type,name,value]=sequence.shift();
    sample(type,{name,text:type==='comment'?value:'',coins:type==='gift'?value:1,count:type==='like'?value:1});
    if(!sequence.length)stopDemo();
  }
  demo=setInterval(next,950);
  next();
};
document.querySelectorAll('[data-control]').forEach(button=>{
  button.onclick=()=>{
    const action=button.dataset.control;
    if (action==='reset') {
      if (!confirm('Clear the current tank and all its progress?'))return;
      stopDemo();
      $('log').replaceChildren(element('div','Waiting for the first interaction','empty'));
    }
    send('control',action);
  };
});
$('guide').onclick=()=>document.querySelector('dialog').showModal();
$('close').onclick=()=>document.querySelector('dialog').close();
$('copy').onclick=async()=>{
  const url=location.origin+'/play';
  try {
    await navigator.clipboard.writeText(url);
    $('copy').querySelector('span').textContent='Copied!';
    setTimeout(()=>$('copy').querySelector('span').textContent='Copy overlay URL',1800);
  } catch { prompt('Copy this overlay URL',url); }
};
const number=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});
function renderBoard(s){
  if (!s?.fish)s={fishCount:0,fish:[],totalLikes:0,totalGifts:0,hunting:true};
  $('raidState').textContent=s.raid?s.raid+' unleashed the Shark King!':s.raids?'Tank clears this session · '+s.raids:'';
  $('fish').textContent=s.fishCount;
  $('likes').textContent=number.format(s.totalLikes);
  $('gifts').textContent=number.format(s.totalGifts);
  const waves=(s.likeDrops||0)%5;
  const buffet=!s.raid && s.buffetUntil>Date.now();
  $('progress').textContent=buffet?'BITE is live':waves+' / 5 drops';
  [...$('waves').children].forEach((b,i)=>b.classList.toggle('full',buffet||i<waves));
  $('feeder').textContent=s.topFeeder?s.topFeeder.name+' · '+number.format(s.topFeeder.likes):'No likes yet';
  $('queue').textContent=s.waiting?s.waiting+' waiting':'';
  document.querySelector('[data-control=hunt] span').textContent=s.hunting?'Hunt on':'Hunt off';
  document.querySelector('[data-control=mute] span').textContent=s.muted?'Effects off':'Effects on';
  const leaders=s.fish.slice(0,5);
  const key=JSON.stringify(leaders);
  if(key===previousBoard) return;
  previousBoard=key;
  const board=$('board');
  board.replaceChildren();
  if (!leaders.length){
    const empty=element('div','','empty');
    const turtle=element('span','','fish');
    empty.append(turtle,element('span','Join the reef to start the race'));
    board.append(empty);
  }
  leaders.forEach((fish,i)=>{
    const row=element('div','','row');
    const art=element('span','','fish');
    const stage=fish.stage||0;
    art.style.backgroundPosition=(stage%3*50)+'% '+(stage>=3?100:0)+'%';
    row.append(element('small',String(i+1)),art,element('strong',fish.name),element('b',String(fish.growth)));
    board.append(row);
  });
}
renderBoard(null);
