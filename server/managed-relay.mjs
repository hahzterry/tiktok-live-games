// Run only on an operator-controlled persistent machine; never distribute its token to creators.
import {createRequire} from 'node:module';
import {normalize} from '../local/connector.mjs';
if(process.env.ENABLE_MANAGED_RELAY!=='true')throw Error('Operator approval required: set ENABLE_MANAGED_RELAY=true only after connector authorization review.');
const require=createRequire(new URL('../local/studio/package.json',import.meta.url));
const {TikTokLiveConnection}=require('tiktok-live-connector');
const endpoint=new URL('/api/platform',process.env.APP_URL),token=process.env.LIVEMINI_BRIDGE_TOKEN;
if(!token||endpoint.protocol!=='https:')throw Error('HTTPS APP_URL and relay token required');
async function call(action,data) {
 const url=new URL(endpoint);url.searchParams.set('action',action);
 const r=await fetch(url,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error(action+' returned '+r.status);return r.json()
}
const active=new Map();
async function close(s){active.delete(s.id);s.stopped=true;clearInterval(s.timer);try{await s.conn.disconnect()}catch{}}
async function start(row){
 const s={...row,allowed:false,stopped:false};active.set(s.id,s);
 try{
  const conn=s.conn=new TikTokLiveConnection(s.handle,{processInitialData:false,enableExtendedGiftInfo:false,signApiKey:process.env.EULER_API_KEY});
  for(const [source,type] of Object.entries({chat:'comment',gift:'gift',like:'like',member:'join',share:'share',follow:'follow'}))conn.on(source,d=>{
   // Never invent a provider event ID for analytics. Skip unresolved streaks.
   const mid=d.common?.msgId||d.msgId;if(!mid||String(mid)==='0'||!s.allowed||s.stopped)return;
   const raw=normalize(type,d,s.handle);const viewer=d.user?.id||d.user?.userId||d.user?.uniqueId||d.user?.displayId;
   if(!raw||!viewer)return;
   call('relay-event',{session_id:s.id,room_id:s.room,event_id:String(mid),viewer_id:String(viewer),type,coins:Math.min(10000000,Math.max(0,Math.floor(raw.coins||0))),count:Math.min(1000000,Math.max(1,Math.floor(raw.amount||1))),text:raw.message,gift_name:raw.giftName,gift_id:raw.giftId}).catch(()=>{});
  });
  const end=()=>{s.allowed=false;call('relay-end',{session_id:s.id}).catch(()=>{});close(s)};
  conn.on('streamEnd',end);conn.on('disconnected',end);conn.on('error',()=>{});
  await conn.connect();if(s.stopped)return; s.room=String(conn.roomId||'');if(!s.room)throw Error('No upstream room ID');
  async function lease(){if(s.stopped||s.inflight)return;s.inflight=true;try{const r=await call('relay-lease',{session_id:s.id,room_id:s.room});s.allowed=r.allowed;if(!r.allowed)await close(s)}catch{s.allowed=false}finally{s.inflight=false}}
  await lease();if(!s.stopped)s.timer=setInterval(lease,10000);
 }catch{await close(s)}
}
let busy=false;async function queue(){
 if(busy)return;busy=true;
 try{const rows=await call('relay-queue');const available=rows.filter(r=>r.state==='live'||Date.parse(r.created_at)>Date.now()-900000);const ids=new Set(available.map(r=>r.id));
 for(const s of active.values())if(!ids.has(s.id))await close(s);
 for(const row of available)if(!active.has(row.id)&&active.size<Number(process.env.LM_MAX_ROOMS||10))void start(row);
 }catch{for(const s of active.values())s.allowed=false}finally{busy=false}
}
setInterval(queue,15000);void queue();console.log('Managed relay running; awaiting approved creator sessions.');
