const $=id=>document.getElementById(id);
const player=createSpeaker();
const option=k=>document.querySelector('[data-setting="'+k+'"]');
let ws,room,demo;
function send(type,data){if(ws?.readyState===1)ws.send(JSON.stringify({type,data}))}
function stop(){clearInterval(demo);demo=null;$('demo').textContent='Run demo'}
function render(d){
 const local=d.status==='Local',s=d.stats||{},o=d.settings;
 if(room?.handle!==d.handle){$('log').replaceChildren();stop()}
 room=d;
 $('status').textContent=local?'Offline':d.status;
 $('status').classList.toggle('live',d.status==='Live');
 $('scope').textContent=local?'Practice':'@'+d.handle;
 $('join').textContent=local?'Connect':'Disconnect';
 $('handle').disabled=!local;if(!local)$('handle').value='@'+d.handle;
 $('error').textContent=d.error;
 $('source').textContent=d.playing?'Game connected':'Waiting for game';
 $('source').classList.toggle('ready',d.playing);
 $('bench').disabled=$('demo').disabled=!local||!d.playing;
 if(!local||!d.playing)stop();
 $('launch').hidden=d.playing;
 $('hint').textContent=!local?'Practice is disabled while connected.':d.playing?'Use a different name to add a second player.':'Open the game to start a practice round.';
 for(const id of ['queue','people','gifts'])$(id).textContent=s[id]||0;
 $('name').textContent=s.name||'No applicant yet';
 $('current').textContent=s.phase==='mystery'?'Night Watch · Pick 1, 2 or 3 to solve the case.':
   s.rule?'“'+s.rule+'” · '+(s.verdict||s.phase)+' · '+s.yes+' yes, '+s.no+' no':'A viewer’s comment becomes a town rule.';
 $('waiting').textContent=s.waiting?.length?'Next up · '+s.waiting.join(', '):'';
 const f=s.fair||{},law=f.law;
 $('term').textContent=(f.joint?'Joint mayors · ':f.mayor?(f.mayor==='duck'?'Mayor Pip':'Mayor Mochi')+' · ':'')+(f.remaining?f.remaining+'s':'Waiting for votes');
 $('pip').textContent=f.duck||0;$('mochi').textContent=f.cat||0;
 $('law').textContent=law?law.author+' · '+law.title+' · '+law.seconds+'s · '+law.encores+'/2 encores':
    f.joint?'Both bonuses active':f.mayor?(f.mayor==='duck'?'Approval odds +10 points':'Double coffee')+' · '+f.likes+'/100 likes to unlock both':
    f.remaining?'Each viewer gets one vote and can change sides.':'Type DUCK or CAT to start a 30-second vote.';
 for(const v of ['DUCK','CAT'])document.querySelector('[data-word='+v+']').disabled=!!f.mayor;
 document.querySelector('[data-word=ENCORE]').disabled=!law||law.encores>=2;
 for(const el of document.querySelectorAll('[data-setting]'))el.checked=o[el.dataset.setting];
 for(const id of ['gap','speed'])if(document.activeElement!==$(id))$(id).value=o[id];
 $('rate').textContent=$('speed').value+'×';$('wait').textContent=$('gap').value+' s';
 const officer=o.fishAudio&&d.router?'Fish S3 Pro':d.kyla&&(!o.fishAudio||o.fallback)?'Kyla':'Zira';
 $('providers').textContent=d.ready?'Advocate · '+(!o.fishAudio&&d.kyla?'Audrey':d.windows?'David':'Pitched voice')+'    /    Officer · '+officer:'No voice keys available';
 option('routerChat').disabled=option('fishAudio').disabled=!d.router;
 option('fallback').disabled=!d.kyla||!o.fishAudio;
 $('listen').disabled=!d.ready;
 $('audio').textContent=d.voiceError||(!o.voice?'Voice off':!d.playing?'Waiting for game':local&&!o.practice?'Practice is silent. Enable Speak in practice below.':d.line?d.provider+' · '+d.line:
   d.played+' clips played · '+d.aiLines+' AI lines'+(d.chatPaused?' · local dialogue':d.paused?' · backup voice':''));
}
function open(){
 ws=new WebSocket('ws://'+location.host+'/studio');
 ws.onmessage=m=>{
   const {type,data}=JSON.parse(m.data);
   if(type==='room')render(data);
   if(type==='preview'){
     if(data.error){$('sample').textContent=data.error;return}
     $('sample').textContent='Playing '+data.source;
     player.play(data,failed=>$('sample').textContent=failed?'Click Test voice to retry.':'Preview played.');
   }
   if(type==='activity'){
     if(!$('log').childElementCount)$('log').replaceChildren();
     let row=document.createElement('div'),name=document.createElement('b');
     name.textContent=data.viewer.name;row.append(name,document.createTextNode(data.type==='comment'?data.text:data.type==='like'?'+'+data.count+' likes':data.type));
     $('log').prepend(row);while($('log').children.length>40)$('log').lastChild.remove();
   }
 };
 ws.onclose=()=>{stop();$('status').textContent='Reconnecting';$('source').textContent='Server unavailable';setTimeout(open,1500)}
}
open();
$('connect').onsubmit=e=>{
 e.preventDefault();
 if(room?.status!=='Local')return send('disconnect');
 const h=$('handle').value.trim().replace(/^@/,'');
 if(!/^[\w.]{2,24}$/.test(h)){$('error').textContent='Enter a valid TikTok username.';return}
 send('connect',h);
};
$('listen').onclick=()=>{ $('sample').textContent='Preparing voice…';send('preview')};
$('skip').onclick=()=>{player.stop();$('sample').textContent='';send('skip')};
$('clear').onclick=()=>$('log').replaceChildren();
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(location.origin+'/play');$('copy').textContent='Copied!';setTimeout(()=>$('copy').textContent='Copy overlay URL',1800)}
 catch{$('error').textContent=location.origin+'/play'}
};
$('guide').onclick=()=>document.querySelector('dialog').showModal();
$('close').onclick=()=>document.querySelector('dialog').close();
for(const x of document.querySelectorAll('[data-setting]'))x.onchange=()=>send('configure',{[x.dataset.setting]:x.checked});
for(const id of ['gap','speed'])$(id).onchange=()=>send('configure',{[id]:Number($(id).value)});
$('gap').oninput=()=>$('wait').textContent=$('gap').value+' s';
$('speed').oninput=()=>$('rate').textContent=$('speed').value+'×';
function sample(type,text,name=$('viewer').value){send('sample',{type,text,name,count:100,coins:10})}
$('rule').onsubmit=e=>{e.preventDefault();sample('comment',$('text').value.trim()||$('text').placeholder);$('text').value=''};
for(const el of document.querySelectorAll('[data-ev],[data-word]'))el.onclick=()=>sample(el.dataset.ev||'comment',el.dataset.word);
$('reset').onclick=()=>{stop();send('reset');$('log').replaceChildren()};
$('demo').onclick=()=>{
 if(demo)return stop();
 const rounds=[['Luna','All cats get free pizza'],['Ravi','No homework on Mondays'],['Sam','Every duck must own a bicycle'],['Cleo','Make the mayor sing at breakfast'],['Jules','Everyone gets a pet dragon'],['Poppy','Donuts for every citizen']];
 let index=0;
 function tick(){
   const [n,r]=rounds[index%rounds.length];
   sample('comment',index%3===1?'CAT':'DUCK',n);
   if(room?.stats?.fair?.law)sample('comment','ENCORE',n);
   sample('comment',r,n);sample('like','',n);
   if(index%3===0)sample('gift','',n);
   if(index++>=rounds.length*2-1)stop();
 }
 demo=setInterval(tick,12500);$('demo').textContent='Stop demo';tick()
};
