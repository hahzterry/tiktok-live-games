import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {WebSocketServer} from 'ws';
import {Live} from './live.js';
import {Session,channel} from './session.mjs';
import {Warden} from './warden.mjs';
import {Town} from './town.mjs';

const root=new URL('../../',import.meta.url);
const titles=JSON.parse(await readFile(new URL('tools/game-titles.json',root),'utf8'));
const valid=slug => typeof slug==='string' && Object.hasOwn(titles,slug);
const mime={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',
  svg:'image/svg+xml',woff2:'font/woff2',json:'application/json',vrm:'application/octet-stream'};
const local=new Set(['client.js','output.js','studio.css','play.html']);
const staticFile=/^((gallery|engine|games|tests\/sequences)\/[a-zA-Z0-9./_-]+|panel\.(html|css|js)|index\.html|catalogue\.js)$/;
const hooks='<link rel="stylesheet" href="/studio.css"><script src="/client.js"></script>';
export async function start({port=8768,connector=Live,manorServices,townServices,resumeTown}={}) {
  const base='http://127.0.0.1:'+port;
  const hostOK=h=>h==='127.0.0.1:'+port || h==='localhost:'+port;
  const server=createServer(async(req,res)=>{
    const fail=code=>res.writeHead(code).end();
    if(!hostOK(req.headers.host))return fail(403);
    if(!['GET','HEAD'].includes(req.method))return fail(405);
    const u=req.url.split('?')[0];
    let file=u==='/'?'panel.html':u==='/play'?'play.html':u.slice(1);
    if(file.endsWith('/'))file+='index.html';
    const ext=file.split('.').pop();
    if(!Object.hasOwn(mime,ext)||file.includes('..')||file.includes('//')||(!local.has(file)&&!staticFile.test(file)))return fail(404);
    try {
      let body=await readFile(new URL(file,local.has(file)?import.meta.url:root));
      if(file==='panel.html')body=body.toString().replace('<script src="panel.js',hooks+'<script src="panel.js');
      res.writeHead(200,{'Content-Type':mime[ext],'Cache-Control':'no-cache','X-Frame-Options':'SAMEORIGIN',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}).end(body);
    } catch {fail(404)}
  });
  const sockets=new WebSocketServer({noServer:true,maxPayload:1024*1024});
  server.on('upgrade',(r,s,head)=>{
    if(!hostOK(r.headers.host)||r.headers.origin!=='http://'+r.headers.host||
       !['/control','/broadcast'].includes(r.url))return s.destroy();
    sockets.handleUpgrade(r,s,head,p=>sockets.emit('connection',p,r));
  });
  let panel,output,slug=Object.keys(titles)[0],version=0,sceneReady=false,channelId=0;
  let session=new Session(),selected=false,notice='',last='',lastReady,config,hold=false,shark=true,threshold=1000;
  const active=()=>output || panel;
  const isManor=()=>slug==='046-midnight-manor';
  const isTown=()=>slug==='121-pebbleton';
  const cast=new Town(data=>send(active(),'townLine',data),townServices);
  let resumeAudio=false;
  let steady=false;
  const host=new Warden(data=>send(active(),'narration',data),manorServices);
  const live=new connector(raw=>session.accept(raw),()=>{});
  function send(p,type,data) {
    if(p?.readyState!==1)return;
    p.send(JSON.stringify({type,data,version}));
  }
  const snapshot=()=>({
    slug,status:live.status,channel:live.handle,error:live.error || '',output:!!output,
    ready:sceneReady,hold,shark,threshold,stats:session.totals,leader:session.top?.name||'',points:session.top?.points||0,
    people:session.scores.size,queued:session.pending.length,lost:session.dropped,vote:session.tally(),notice,
    manor:isManor()?host.status:null,town:isTown()?{...cast.status,steady}:null
  });
  function update(force=false) {
    const state=snapshot(),key=JSON.stringify(state);
    if(force || key!==last){
      last=key;
      send(panel,'state',state);
      send(output,'state',state);
    }
  }
  function announceScene(p) {
    send(p,'scene',{slug,remote:p!==active(),room:live.handle?'live-'+live.handle:'practice',channelId,config});
  }
  function scene(next=slug) {
    if(!valid(next))return;
    host.clear(next===slug&&isManor()&&!!active());
    cast.clear(next===slug&&isTown()&&!!active());
    if(slug!==next){config=null;session.poll=null}
    slug=next;
    version++;
    sceneReady=false;
    lastReady=null;
    if(panel)announceScene(panel);
    if(output)announceScene(output);
    update(true);
  }
  function room(name) {
    resumeAudio=false;
    host.clear();
    cast.clear();
    session=new Session();
    channelId++;hold=false;notice='';
    if(name)live.start(name);else live.stop();
    scene();
  }
  const clock=setInterval(()=>{
    if(session.poll && Date.now()>=session.poll.end) {
      const winner=session.finishVote();
      notice=winner ? 'Chat picked '+titles[winner] : 'No majority. Staying on '+titles[slug]+'.';
      if(winner)scene(winner);
    }
    const owner=active();
    if(!hold && sceneReady && owner?.readyState===1 && owner.bufferedAmount<240000 && session.pending.length) {
      send(owner,'events',session.pending.splice(0,50));
    }
  },50);
  const ticker=setInterval(update,260);
  sockets.on('connection',(p,req)=>{
    const broadcast=req.url==='/broadcast';
    if((broadcast && output)||(!broadcast && panel)) {
      send(p,'busy',broadcast?'An output is already open. Close it before opening another.':'A control panel is already open. Close it to move controls here.');
      p.close(1000);
      return;
    }
    if(broadcast)output=p;else panel=p;
    p.on('error',()=>p.terminate());
    p.on('close',()=>{
      if(p===output){output=null;scene()}
      if(p===panel){
        panel=null;
        if(!output){sceneReady=false;host.clear();cast.clear()}
      }
    });
    if(broadcast || !output)scene();
    else {
      announceScene(panel);
      if(lastReady)send(panel,'reply',lastReady);
      update(true);
    }
    p.on('message',packet=>{
      let msg;
      try{msg=JSON.parse(packet)}catch{return}
      const {type,data,version:v}=msg||{};
      if(type==='init' && p===panel && !selected) {
        selected=true;
        if(!output && valid(data)&&data!==slug)scene(data);
        return;
      }
      if(v!==version)return;
      if(isTown()&&p===panel&&type==='townCamera'){steady=data===true;update(true);return}
      if(isTown()&&p===panel&&type==='townSpeed'&&Number.isFinite(data)){
        cast.settings.speed=Math.max(1,Math.min(1.6,Math.round(data*20)/20));update(true);return;
      }
      if(isTown()&&p===panel&&type==='townDemo'&&sceneReady&&!live.handle){
        send(active(),'townLine',{type:'caseDemo'});return;
      }
      if(isTown()&&p===panel&&type==='townMarket'&&sceneReady&&['CUPS','BAKE'].includes(data)){
        send(active(),'townLine',{type:'market',data});return;
      }
      if(isTown()&&p===panel&&type==='townToggle'&&sceneReady){
        cast.enable(data===true);update(true);return;
      }
      if(isTown()&&p===active()&&sceneReady&&type==='townCue'){
        if(data&&typeof data==='object')cast.receive(data);
        return;
      }
      if(isManor()&&p===panel&&type==='manorDemo'&&sceneReady&&!live.handle){
        send(active(),'manorDemo');return;
      }
      if(isManor()&&p===panel&&type==='manorToggle'){
        host.enable(data===true);
        update(true);return;
      }
      if(isManor()&&p===active()&&sceneReady){
        if(type==='manorCue'){host.receive(data);return}
        if(type==='manorDone'){host.done(data?.audioId,data?.failed);update();return}
      }
      if(p===active() && type==='ready') {
        if(data?.payload?.gameId!==slug)return;
        sceneReady=true;lastReady=data;
        if(isTown()&&resumeAudio){
          resumeAudio=false;
          cast.enable(true);
        }
        if(output)send(panel,'reply',data);
        update(true);
        return;
      }
      if(p===output && type==='reply') {
        if(data?.tlPanel===1)send(panel,'reply',data);
        return;
      }
      if(p!==panel)return;
      if(type==='select' && valid(data)) {selected=true;notice='';scene(data)}
      if(type==='connect') {
        const name=channel(data);
        if(!name)return send(panel,'error','Enter a valid TikTok username or a public TikTok LIVE link.');
        room(name);
      }
      if(type==='disconnect')room('');
      if(type==='hold'){hold=!!data;update(true)}
      if(type==='shark' && Number.isInteger(data?.threshold) && data.threshold>=1 && data.threshold<=1000000) {
        shark=!!data.enabled;threshold=data.threshold;update(true);
      }
      if(type==='settings' && data?.values)config=data;
      if(type==='cmd' && data?.tlPanel===1 && typeof data.cmd==='string') {
        if(['inject','hostTrigger'].includes(data.cmd)&&live.handle)return;
        if(output)send(output,'cmd',data);
      }
      if(type==='sample' && !live.handle && data?.type) {
        session.accept({type:data.type,name:data.viewer?.name,message:data.text,
          coins:data.coins,amount:data.count,giftName:data.giftName});
      }
      if(type==='vote' && Array.isArray(data) && data.length===2 && data.every(valid) && data[0]!==data[1]) {
        session.vote(data);notice='';update(true);
      }
      if(type==='cancelVote'){session.poll=null;notice='Vote cancelled.';update(true)}
    });
  });
  server.on('close',()=>{clearInterval(clock);clearInterval(ticker);host.clear();cast.clear();live.stop()});
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',resolve);
  }).catch(error=>{clearInterval(clock);clearInterval(ticker);throw error});
  // Only an explicit, one-time handover may restart an existing room. A normal
  // launch stays in practice with all paid speech off.
  if(resumeTown){
    slug='121-pebbleton';selected=true;steady=resumeTown.steady===true;
    if(Number.isFinite(resumeTown.speed))cast.settings.speed=Math.min(1.6,Math.max(1,resumeTown.speed));
    const handle=channel(resumeTown.handle);
    if(handle){room(handle);resumeAudio=resumeTown.voices===true}
  }
  return {base,live,server,close(){for(const p of sockets.clients)p.terminate();server.close()}};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.STUDIO_PORT || 8768);
  const base='http://127.0.0.1:'+port;
  const open=()=>{if(process.argv.includes('--open') && process.platform==='win32')execFile('explorer.exe',[base])};
  try {
    await start({port});
    console.log('TikTok LIVE Games Studio  '+base+'/');
    open();
  }catch(e) {
    if(e.code==='EADDRINUSE' && (await fetch(base).then(r=>r.text()).catch(()=>'')).includes('/client.js'))open();
    else {console.error(e.message);process.exitCode=1}
  }
}
