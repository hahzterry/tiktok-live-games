import {createServer} from 'node:http';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {WebSocketServer} from 'ws';
import {Live} from './live.js';
import {Announcer,getRouterKey,getSpeechKey} from './voice.mjs';
import {Voices} from './audio.mjs';
import {Clerk,clean} from './host.mjs';
import {command} from '../../engine/town-commands.js';
import {spokenRule} from '../../engine/ordinance.js';
import {applicant} from './reader.mjs';

const port=Number(process.env.PEBBLE_PORT||8767);
const home=port===8767&&process.env.LOCALAPPDATA?join(process.env.LOCALAPPDATA,'Pebbleton'):null;
const config=home&&join(home,'controls.json');
const settings={voice:true,practice:false,host:true,comments:true,routerChat:true,fishAudio:true,fallback:false,
  joins:true,gifts:true,likes:true,speed:1.15,gap:1.6};
function set(data){
  for(const k of Object.keys(settings)){
    const v=data?.[k];
    if(typeof settings[k]==='boolean' && typeof v==='boolean')settings[k]=v;
    if(k==='speed'&&v>=1&&v<=1.6)settings.speed=Number(v);
    if(k==='gap'&&v>=1&&v<=15)settings.gap=Number(v);
  }
}
if(config)try{set(JSON.parse(readFileSync(config,'utf8')))}catch{}
const [key,kyla]=await Promise.all([port===8767?getRouterKey():process.env.OPENROUTER_API_KEY,
  port===8767?getSpeechKey():process.env.ASSEMBLYAI_API_KEY]);
const voices=new Voices(key,kyla,home),clerk=new Clerk(key);
await voices.load();
const base='http://127.0.0.1:'+port, game='/games/121-pebbleton/';
const okHost=h=>h==='127.0.0.1:'+port||h==='localhost:'+port;
const mime={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',png:'image/png'};
const server=createServer(async(req,res)=>{
  if(!okHost(req.headers.host))return res.writeHead(403).end();
  const path=req.url.split('?')[0];
  if(path==='/play')return res.writeHead(302,{Location:game+'?clean=1'}).end();
  const file=path==='/'||path==='/dashboard'?'/studio/index.html':path.endsWith('/')?path+'index.html':path;
  const ext=file.split('.').pop();
  if(!/^\/(?:studio|engine|games\/121-pebbleton)\/[\w.-]+$/.test(file)||!Object.hasOwn(mime,ext))return res.writeHead(404).end();
  try{
    const root=file.startsWith('/studio/')?'.':'../..';
    let b=await readFile(new URL(root+file,import.meta.url));
    if(file===game+'index.html')b=b.toString().replace('data-town-hud','data-town-hud data-town-live');
    res.writeHead(200,{'Content-Type':mime[ext],'Cache-Control':'no-cache','X-Frame-Options':'SAMEORIGIN'}).end(b);
  }catch{res.writeHead(404).end()}
});
const sockets=new WebSocketServer({noServer:true,maxPayload:1500000});
server.on('upgrade',(r,s,h)=>{
  if(!okHost(r.headers.host)||r.headers.origin!=='http://'+r.headers.host||!['/studio','/stage','/monitor'].includes(r.url))return s.destroy();
  sockets.handleUpgrade(r,s,h,p=>sockets.emit('connection',p,r));
});
function send(p,type,data){if(p?.readyState===1)p.send(JSON.stringify({type,data}))}
function publish(type,data,studio=true){
  for(const p of sockets.clients)if(p.studio===studio&&p.bufferedAmount<240000)send(p,type,data);
}
let owner,frame,sequence=0,savedAt=0,played=0,quiet=0,previewAt=0,lastProvider='',lastVerdict='';
const pending=new Map(),seen=new Set(),reviews=new Set();
const isReady=()=>!!(key&&settings.fishAudio||kyla||process.platform==='win32');
const onAir=()=>settings.voice&&owner&&!owner.blocked&&isReady()&&(live.status==='Live'||live.status==='Local'&&settings.practice);
const speaker=new Announcer(async(text,item,signal)=>{
  if(item.kind==='read'){
    try{item.line=text;item.source='Applicant · David';return await applicant(text,signal)}
    catch{signal.throwIfAborted();item.pitch=true}
  }
  if(item.idle)text=await clerk.idle(frame?.stats||{},settings.routerChat,signal);
  return voices.render(text,item,signal,settings);
},clip=>{
  const item=speaker.current;
  lastProvider=item.source;
  send(owner,'speech',{...clip,line:item.line,turn:item.turn,pitch:item.pitch,kind:item.kind||'host',speed:item.kind==='read'?(item.pitch?1.2:1.05):item.idle?Math.min(settings.speed,1.13):Math.min(1.55,settings.speed+clip.boost)});
});
function pause(ms=2000){
  quiet=Math.max(quiet,Date.now()+ms);
  if(speaker.interruptIdle())send(owner,'silence');
}
function clear(room=false){
  speaker.clear(room);clerk.reset();quiet=Date.now()+2300;
  send(owner,'silence');
  if(room){played=0;lastProvider='';lastVerdict='';reviews.clear()}
}
function announce(data){
  if(!data||!['read','verdict','storm','coffee','filed'].includes(data.kind))return;
  const kind=data.kind,id=data.id;
  const tag=kind+'-'+id;
  if(reviews.has(tag))return;
  reviews.add(tag);if(reviews.size>1000)reviews.delete(reviews.values().next().value);
  pause(2200);
  if(!onAir())return;
  if(kind==='storm'||kind==='coffee'||kind==='filed'){
    speaker.enqueue(kind==='storm'?'Paperwork everywhere! Three different people type file, quick!':
      kind==='filed'?'Desk cleared! You saved my coffee.':'Coffee time! My approval odds just went up!',2,{kind});
    return;
  }
  if(!settings.comments)return;
  if(kind==='read'){
    const rule=clean(spokenRule(data.rule),92);
    if(!rule||command(rule))return;
    clerk.prepare(id,rule,settings.routerChat);
    speaker.beginHearing();send(owner,'silence');
    speaker.enqueue(rule,4,{kind,turn:id});
  }else if(['approved','denied','jail','visitor','hold'].includes(data.result)){
    lastVerdict=clerk.verdict(id,data.result,data.gold,Number(data.yes),Number(data.no));
    speaker.beginHearing();send(owner,'silence');
    send(owner,'ruling',{turn:id,line:lastVerdict});
    speaker.enqueue(lastVerdict,4,{kind,turn:id});
  }
}
function interact(e){
  if(e.type==='comment'){
    const cmd=command(e.text);
    if(cmd==='MUTE')return;
    if(!cmd && !clean(e.text,140))return;
    e.text=Array.from(e.text).slice(0,140).join('');
    if(!cmd||cmd==='FORMSTORM')pause(1600);
  }else{
    if(e.type!=='like' || (speaker.likes.get(String(e.viewer.id||e.viewer.name).toLowerCase())||0)%100+e.count>=100)pause();
    speaker.ingest(e,settings,!!onAir());
  }
  const seq=++sequence;
  pending.set(seq,e);
  send(owner,'event',{seq,e});publish('activity',e);
}
const live=new Live(e=>{
  if(seen.has(e.id))return;
  seen.add(e.id);if(seen.size>4096)seen.delete(seen.values().next().value);
  interact({type:e.type,viewer:{name:e.name,id:e.user,photoUrl:e.photo},text:e.message,coins:e.coins,count:e.amount,
    giftName:e.giftName,giftId:e.giftId});
},()=>{});
function status(){
  return {status:live.status,error:live.error||'',handle:live.handle,settings,playing:!!owner,ready:isReady(),
    router:!!key,kyla:!!kyla,windows:process.platform==='win32',queue:speaker.count,played,line:speaker.current?.line||'',provider:lastProvider,
    voiceError:owner?.blocked?'Click once inside the game window to enable audio.':speaker.error,paused:Date.now()<voices.retry,chatPaused:Date.now()<clerk.retry,aiLines:clerk.fresh,
    stats:frame?.stats||null};
}
let prior='';
setInterval(()=>{
  if(!onAir()||!settings.host||!frame||Date.now()-savedAt>6000||frame.stats?.busy){
    if(speaker.hosting)pause();
  }else if(!speaker.count&&Date.now()>=quiet&&Date.now()>=speaker.retry)speaker.enqueue('',-1,{idle:true});
  const s=status(),json=JSON.stringify(s);
  if(prior!==json){publish('room',s);prior=json}
},280).unref();
function elect(){
  const games=[...sockets.clients].filter(p=>!p.studio&&!p.monitor&&p.readyState===1);
  const next=games.find(p=>!p.hidden)||games[0];
  if(owner===next)return;
  clear();send(owner,'owner',false);owner=next;
  if(!owner)return;
  if(frame)send(owner,'snapshot',frame);
  send(owner,'owner',true);
  for(const [seq,e] of pending)send(owner,'event',{seq,e});
}
function switchRoom(handle){
  clear(true);frame=null;pending.clear();seen.clear();sequence=0;
  if(handle)live.start(handle);else live.stop();
  publish('tank',handle,false);send(owner,'owner',true);publish('room',status());
}
async function preview(p){
  if(Date.now()<previewAt)return send(p,'preview',{error:'Give the voice a moment before trying again.'});
  previewAt=Date.now()+3000;
  try {
    const item={};
    const audio=await voices.render('Welcome to Pebbleton! What law are we passing today?',item,new AbortController().signal,settings);
    send(p,'preview',{audio,speed:settings.speed,source:item.source});
  }catch{send(p,'preview',{error:'Voice preview unavailable. Check the provider or key.'})}
}
sockets.on('connection',(p,r)=>{
  p.studio=r.url==='/studio';
  p.monitor=r.url==='/monitor';
  p.on('error',()=>p.terminate());p.on('close',elect);
  if(p.studio)send(p,'room',status());
  else{send(p,'tank',live.handle);elect();if(owner!==p && frame)send(p,'snapshot',frame)}
  p.on('message',raw=>{
    let packet;try{packet=JSON.parse(raw)}catch{return}
    const {type,data}=packet||{};
    if(!p.studio && type==='visibility'){p.hidden=!!data;elect();return}
    if(p===owner){
      if(type==='snapshot'&&data?.room===live.handle&&data?.stats&&Array.isArray(data.queue)){
        frame=data;savedAt=Date.now();
        if(speaker.hearing && ['idle','stamp','exit'].includes(frame.phase))speaker.release();
        for(const seq of pending.keys()){if(seq>data.seq)break;pending.delete(seq)}
        for(const other of sockets.clients)if(!other.studio&&other!==owner&&other.bufferedAmount<140000)send(other,'snapshot',frame);
      }else if(type==='audioLock'){
        p.blocked=!!data;
        if(p.blocked)clear();else speaker.error='';
      }else if(type==='announce')announce(data);
      else if(type==='spoken' && speaker.current && data?.id===speaker.current.id){
        if(!data.failed&&!data.skipped){played++;if(speaker.current.idle)voices.note(speaker.current.line)}
        quiet=Date.now()+settings.gap*1000;
        speaker.done(data.id,data.failed?'Click inside the game once to enable audio.':'');
      }
      return;
    }
    if(!p.studio)return;
    if(type==='configure'){
      set(data);
      if(!onAir()||['routerChat','fishAudio','comments','fallback','joins','likes','gifts'].some(k=>Object.hasOwn(data||{},k)))clear();
      else if(!settings.host)pause();
      if(home)try{mkdirSync(home,{recursive:true});writeFileSync(config,JSON.stringify(settings))}catch{}
    }else if(type==='connect'&&typeof data==='string'&&/^[\w.]{2,24}$/.test(data))switchRoom(data);
    else if(type==='disconnect')switchRoom('');
    else if(type==='preview')preview(p);
    else if(type==='skip'){clear();quiet=Date.now()+8000}
    else if(type==='reset'&&live.status==='Local')switchRoom('');
    else if(type==='sample'&&owner&&live.status==='Local'&&['comment','like','gift','follow','join','share'].includes(data?.type)){
      interact({type:data.type,viewer:{name:clean(data.name,22)||'Willow'},text:String(data.text||'').slice(0,140),
        count:Math.min(1000,Math.max(1,Number(data.count)||1)),coins:Math.min(9999,Math.max(1,Number(data.coins)||1)),giftName:'Rose'});
    }
  });
});
const open=()=>{if(process.argv.includes('--open'))execFile('explorer.exe',[base])};
server.on('error',async e=>{
  if(e.code==='EADDRINUSE' && (await fetch(base).then(r=>r.text()).catch(()=>'')).includes('Pebbleton Studio'))return open();
  console.error(e.message);process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{console.log('Pebbleton Studio  '+base);open()});
