import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {WebSocketServer, WebSocket} from 'ws';
import {Live} from './live.js';
import {execFile} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {Announcer,getSpeechKey,getRouterKey} from './voice.mjs';
import {Host,readTank,eligible} from './host.mjs';
import {Voices} from './audio.mjs';

const port = Number(process.env.REEF_PORT || 8766);
const settings={shark:true,threshold:1000,voice:true,practice:false,joins:true,comments:true,likes:true,gifts:true,speed:1.18,
  host:true,replies:true,routerChat:true,fishAudio:true,fallback:true,gap:1.5};
const home=port===8766 && process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA,'ReefRush') : null;
const preferences=home && join(home,'controls.json');
function configure(patch){
  if(!patch || typeof patch!=='object')return;
  for(const key of Object.keys(settings)){
    const v=patch[key];
    if(typeof settings[key]==='boolean' && typeof v==='boolean')settings[key]=v;
    if(key==='threshold' && Number.isInteger(v) && v>=1 && v<=1000000)settings[key]=v;
    if(key==='speed' && Number.isFinite(v) && v>=1 && v<=1.6)settings[key]=v;
    if(key==='gap' && Number.isFinite(v) && v>=1 && v<=15)settings[key]=v;
  }
}
if(preferences && existsSync(preferences)){
  try {configure(JSON.parse(readFileSync(preferences,'utf8')))} catch {}
}
const [speechKey,routerKey]=await Promise.all([home?getSpeechKey():process.env.ASSEMBLYAI_API_KEY||'',
  home?getRouterKey():process.env.OPENROUTER_API_KEY||'']);
const host=new Host(routerKey), voices=new Voices(routerKey,speechKey,home);
await voices.load();
let quietUntil=0,played=0,hosted=0,lastSource='',lastActivity='';
const ready=()=>!!(speechKey || (settings.fishAudio && routerKey));
const onAir=()=>primary && ready() && settings.voice && (live.status==='Live'||(live.status==='Local' && settings.practice));
const speaker=new Announcer(async(text,item,signal)=>{
  if(item.idle)text=await host.commentary(readTank(snapshot,settings),settings,signal);
  else if(item.comment && settings.replies && speaker.queue.length<2)
    text=await host.answer(item,readTank(snapshot,settings,item.viewer),settings,signal);
  signal.throwIfAborted();
  return voices.render(text,item,signal,settings);
},clip=>{
  lastSource=speaker.current.source;
  const speed=speaker.current.idle?Math.min(1.12,settings.speed):Math.min(1.65,settings.speed+clip.boost);
  send(primary,'speech',{...clip,speed});
});
function pauseHost(ms=2500){
  quietUntil=Math.max(quietUntil,Date.now()+ms);
  if(speaker.interruptIdle())send(primary,'silence');
}
function silence(room=false){
  speaker.clear(room);
  quietUntil=Date.now()+2500;
  if(room){host.reset();lastActivity='';played=hosted=0;lastSource=''}
  send(primary,'silence');
}
let sampleAudio, nextTest=0;
async function voiceTest(peer) {
  if(Date.now()<nextTest)return send(peer,'voiceTest',{error:'Try again in a moment.'});
  nextTest=Date.now()+2000;
  try {
    sampleAudio ||= await voices.render('Welcome to the reef, Luna! Kai, thanks for a hundred likes!',{},new AbortController().signal,settings);
    send(peer,'voiceTest',{audio:sampleAudio,speed:settings.speed});
  } catch { send(peer,'voiceTest',{error:'Check the voice provider, key and connection.'}) }
}
const origin = 'http://127.0.0.1:' + port;
const hosts = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
const game = '/games/111-aquarium/';
const mime = {html:'text/html', css:'text/css', js:'text/javascript', png:'image/png', woff2:'font/woff2'};
const server = createServer(async (req,res) => {
  if (!hosts.has(req.headers.host)) return res.writeHead(403).end();
  let url;
  try { url = new URL(req.url,origin); } catch { return res.writeHead(400).end(); }
  if (url.pathname === '/play') return res.writeHead(302,{Location:game+'?clean=1'}).end();
  if (url.pathname === '/dashboard') return res.writeHead(302,{Location:'/studio/'}).end();
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  let path = url.pathname === '/' ? '/studio/' : url.pathname;
  if (path.endsWith('/')) path += 'index.html';
  const ext = path.split('.').pop();
  if (!/^\/(studio|engine|games\/111-aquarium)\/[\w.-]+$/.test(path) || !Object.hasOwn(mime,ext)) {
    return res.writeHead(404).end();
  }
  try {
    const root=path.startsWith('/studio/') ? '.' : '../..';
    let body = await readFile(new URL(root+path,import.meta.url));
    if(path===game+'index.html')body=body.toString().replace('<html lang="en">','<html lang="en" data-reef-live>');
    res.writeHead(200,{'Content-Type':mime[ext],'Cache-Control':'no-cache'}).end(body);
  } catch { res.writeHead(404).end(); }
});
const sockets = new WebSocketServer({noServer:true,maxPayload:2_000_000});
server.on('upgrade',(req,socket,head) => {
  if (!hosts.has(req.headers.host) || req.headers.origin !== 'http://'+req.headers.host ||
      !['/preview','/overlay','/studio'].includes(req.url)) return socket.destroy();
  sockets.handleUpgrade(req,socket,head,peer => sockets.emit('connection',peer,req));
});
function send(peer,type,data) {
  if (peer?.readyState === WebSocket.OPEN) peer.send(JSON.stringify({type,data}));
}
function broadcast(type,data,role) {
  for (const peer of sockets.clients) if (!role || peer.role === role) send(peer,type,data);
}
let primary, snapshot, savedAt = 0;
// Keep events until the current tank snapshot includes them. Opening or
// refreshing the overlay can transfer ownership between two simulation ticks.
let nextSequence = 0;
const pending = new Map();
const seen = new Set();
function interact(event) {
  if(event.type==='gift') event.raid=settings.shark && event.coins>=settings.threshold;
  // Individual taps must not keep the room silent. Food waves and personal
  // milestones take priority, just like commands, chat and new arrivals.
  if(event.type!=='like' || (speaker.likes.get(String(event.viewer.id||event.viewer.name).toLowerCase())||0)%100+event.count>=100)pauseHost();
  const allowed=event.type!=='comment' || !settings.replies || eligible(event.text);
  speaker.ingest(event,settings,Boolean(onAir() && allowed));
  const sequence = ++nextSequence;
  pending.set(sequence,event);
  send(primary,'event',{sequence,event});
  broadcast('activity',event,'/studio');
}
const live = new Live(event => {
  if (seen.has(event.id)) return;
  seen.add(event.id);
  if (seen.size > 4096) seen.delete(seen.values().next().value);
  interact({type:event.type,viewer:{id:event.user,name:event.name,photoUrl:event.photo},
    text:event.message,count:event.amount,coins:event.coins,giftName:event.giftName,giftId:event.giftId});
},()=>{});
function status() {
  return {status:live.status,handle:live.handle,error:live.error||'',
    settings,voiceReady:ready(),speaking:speaker.count,voiceError:speaker.error,playing:!!primary,
    routerReady:!!routerKey,hosting:speaker.hosting,hostLine:speaker.current?.idle?speaker.current.line:'',
    played,hosted,lastSource,chatPaused:Date.now()<host.chatRetry,voicePaused:Date.now()<voices.retry,
    stale:[...sockets.clients].filter(p=>p.role==='/overlay' && !p.ready && Date.now()-p.joined>2500).length,
    overlays:[...sockets.clients].filter(peer=>peer.role==='/overlay' && peer.ready).length};
}
function stats(){
  if(!snapshot?.tank?.fish)return null;
  const s=snapshot.tank;
  const fish=s.fish.filter(f=>!f.ambient).sort((a,b)=>b.growth-a.growth || b.eats-a.eats);
  return {fishCount:fish.length,totalLikes:s.totalLikes,totalGifts:s.totalGifts,waiting:s.waiting.length,
    hunting:snapshot.hunt,muted:snapshot.muted,raid:s.raid?.name||'',raids:s.raids||0,
    topFeeder:s.topFeeder,likeDrops:s.likeDrops,buffetUntil:s.buffetUntil>Date.now()?s.buffetUntil:0,
    fish:fish.slice(0,5).map(f=>({name:f.name,growth:Math.round(f.growth),stage:f.stage}))};
}
let lastStats;
let lastStatus;
setInterval(()=>{
  if(!onAir() || !settings.host || !snapshot || Date.now()-savedAt>6000){
    if(speaker.hosting)pauseHost();
  } else if(!speaker.count && Date.now()>=quietUntil && Date.now()>=speaker.retry &&
            !snapshot.tank?.raid && snapshot.tank?.phase==='swim'){
    speaker.enqueue('',-1,{idle:true});
  }
  const next = JSON.stringify(status());
  if (next !== lastStatus) broadcast('room',status());
  lastStatus = next;
  const board=stats(), serialized=JSON.stringify(board);
  if(lastStats!==serialized)broadcast('stats',board,'/studio');
  lastStats=serialized;
},300).unref();

// One tank controls collisions, rewards and timers for every connected view.
// The streaming browser takes priority so background tabs cannot stall a LIVE.
function elect() {
  const games = [...sockets.clients].filter(p=>p.ready && p.role!=='/studio' && p.readyState===WebSocket.OPEN);
  const next = games.find(p=>p.role==='/overlay' && !p.hidden) ||
    games.find(p=>p.role==='/overlay') || games.find(p=>!p.hidden) || games[0];
  if (next === primary) return;
  silence();
  send(primary,'owner',false);
  primary = next;
  if (!primary) return;
  if (Date.now()-savedAt > 1800000) snapshot = null;
  if (snapshot) send(primary,'snapshot',snapshot);
  send(primary,'owner',true);
  for (const [sequence,event] of pending) send(primary,'event',{sequence,event});
}
function switchTank(handle) {
  const previous = live.handle;
  if (handle) live.start(handle);
  else live.stop();
  if (handle !== previous) {
    silence(true);
    snapshot = null;
    pending.clear();
    broadcast('tank',handle);
    send(primary,'owner',true);
  }
  broadcast('room',status());
}
// A local launcher may carry a room across an explicitly requested update.
// No HTTP or WebSocket caller can invoke this startup path.
export function resumeSession(saved){
  if(primary || live.handle || !saved?.tank?.fish || !/^[\w.]{2,24}$/.test(saved.room))throw Error('Invalid handoff');
  snapshot=saved;
  savedAt=Date.now();
  nextSequence=saved.lastSequence || 0;
  live.start(saved.room);
}
sockets.on('connection',(peer,req)=>{
  peer.role = req.url;
  peer.joined=Date.now();
  send(peer,'room',status());
  if(peer.role==='/studio')send(peer,'stats',stats());
  if (peer.role!=='/studio') {
    send(peer,'tank',live.handle);
  }
  peer.on('close',elect);
  peer.on('error',()=>peer.terminate());
  peer.on('message',raw=>{
    let packet;
    try {packet=JSON.parse(raw);} catch {return;}
    if (!packet) return;
    const {type,data} = packet;
    if(type==='visibility' && peer.role!=='/studio' && data?.version===2){
      const first=!peer.ready;
      peer.ready=true;
      peer.hidden=!!data.hidden;
      elect();
      if(first && primary!==peer && snapshot)send(peer,'snapshot',snapshot);
      return;
    }
    if(peer===primary && type==='spoken'){
      const item=speaker.current;
      if(!item || item.id!==data?.id)return;
      if(!data.failed){
        played++;
        if(item.idle){hosted++;host.played(item.line);voices.note(item.line)}
      }
      quietUntil=Math.max(quietUntil,Date.now()+(item.idle?settings.gap*1000:Math.max(2200,settings.gap*1000)));
      speaker.done(data?.id,data?.failed?'Click the game to unlock speech, then try again.':'');
      return;
    }
    if (peer===primary && type==='snapshot' && data?.room===live.handle) {
      const s=data.tank;
      if(!Array.isArray(s?.fish))return;
      // Automatic hunts in a mature tank can happen several times a second.
      // They are background motion, even when a fish respawns.
      const activity=[s.phase,s.raids,s.likeDrops,s.catches,s.treasure?.opened,s.chat?.parties,
        s.frenzyEndsAt,data.depth?.hazardUntil].join('/');
      if(lastActivity && lastActivity!==activity)pauseHost(2000);
      lastActivity=activity;
      snapshot=data;
      savedAt=Date.now();
      for (const sequence of pending.keys()) {
        if (sequence > data.lastSequence) break;
        pending.delete(sequence);
      }
      for (const client of sockets.clients) {
        if (client!==peer && client.ready && client.bufferedAmount<128000) send(client,'snapshot',data);
      }
      return;
    }
    if (peer.role!=='/studio') return;
    if(type==='configure'){
      configure(data);
      if(!settings.host)pauseHost();
      if(['fishAudio','fallback','routerChat','replies'].some(k=>typeof data?.[k]==='boolean')){
        silence();sampleAudio=null;host.reset();
      }
      if(!settings.voice || (!live.handle && !settings.practice) || ['comments','joins','likes','gifts'].some(k=>data?.[k]===false))silence();
      if(preferences){
        try {mkdirSync(home,{recursive:true});writeFileSync(preferences,JSON.stringify(settings))} catch {}
      }
      broadcast('room',status());
    }
    if(type==='voiceTest')voiceTest(peer);
    if(type==='skip'){silence();quietUntil=Date.now()+8000}
    if (type==='connect' && typeof data==='string' && /^[\w.]{2,24}$/.test(data)) switchTank(data);
    if (type==='disconnect') switchTank('');
    if (type==='control' && ['crown','frenzy','hunt','reset','mute'].includes(data)) {
      if(data==='reset')silence(true);
      send(primary,'control',data);
    }
    if (type==='sample' && primary && live.status==='Local' && ['gift','comment','like','follow','share','join'].includes(data?.type)) {
      const name=String(data.name||'Coral').trim().slice(0,24)||'Coral';
      interact({type:data.type,viewer:{name},text:String(data.text||'').slice(0,100),
        count:Math.min(1000,Math.max(1,Number(data.count)||1)),
        coins:Math.min(1000000,Math.max(1,Number(data.coins)||1))});
    }
  });
});
function openStudio() {
  if (process.argv.includes('--open')) execFile('explorer.exe',[origin]);
}
server.on('error',async error=>{
  if (error.code==='EADDRINUSE') {
    const page=await fetch(origin).then(r=>r.text()).catch(()=>'');
    if (page.includes('Reef Rush · LIVE Studio')) return openStudio();
  }
  console.error(error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{
  console.log('Reef Rush studio  '+origin);
  openStudio();
});
