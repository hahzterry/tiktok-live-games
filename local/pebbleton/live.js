import { TikTokLiveConnection } from 'tiktok-live-connector';
import { randomUUID } from 'node:crypto';

function viewerPhoto(user) {
  for(const avatar of [user.avatarLarge,user.avatarMedium,user.avatarThumb,user.profilePicture,user.profilePictureUrl]){
    const urls=typeof avatar==='string'?[avatar]:avatar?.urlList||avatar?.url||[];
    const valid=(Array.isArray(urls)?urls:[urls]).find(url=>typeof url==='string' && /^https?:\/\//i.test(url));
    if(valid)return valid;
  }
  return '';
}

export function normalize(type,d,handle) {
  const u=d.user||d, g=d.giftDetails||d.gift||{}, info=d.extendedGiftInfo||{};
  if(type==='gift' && Number(g.giftType??g.type??d.giftType)===1 && !Number(d.repeatEnd)) return;
  const amount=Math.max(1,Number(d.repeatCount)||1);
  const id=d.common?.msgId||d.msgId;
  // The v3 decoder uses displayId for the handle. Nicknames can be shared.
  const account=u.uniqueId||u.displayId;
  const userId=[u.id,u.userId].find(value => value && String(value)!=='0');
  const name=account||u.nickname||(userId?'Viewer '+String(userId).slice(-6):'Guest');
  const giftId=String(d.giftId||g.id||'');
  const messageId=id && String(id)!=='0'?id:randomUUID();
  return {id:[handle,type,messageId,giftId].join('/'),type,
    user:String(userId||name),name,
    photo:viewerPhoto(u),giftName:info.name||g.giftName||g.name||d.giftName||'',giftId,
    message:type==='comment'?String(d.comment??d.content??''):type==='gift'?(info.name||g.giftName||g.name||'Gift')+(amount>1?' × '+amount:''):'',
    coins:amount*Number(info.diamond_count??g.diamondCount??d.diamondCount??1),amount:Math.max(1,Number(d.likeCount??d.count)||1)};
}

function connectionError(error) {
  const causes=error.config?.requestErrs || [];
  if (causes.some(cause => /user_not_found/i.test(cause.message))) {
    return 'TikTok could not find this account. Disconnect and check the @username.';
  }
  if (error.constructor.name==='UserOfflineError' || /retrieve room id/i.test(error.message)) {
    return 'Waiting for a public LIVE. Check the @username and start your stream. Retrying automatically.';
  }
  if (error.reason==='Rate Limited') return 'The connection service is rate limiting requests. Retrying automatically.';
  return String(error.message||'Connection failed').replace(/https?:\/\/\S+/g,'[service]').slice(0,180);
}

export class Live {
  constructor(ingest,onResume) {this.ingest=ingest;this.onResume=onResume;this.status='Local';this.handle='';this.version=0;}
  stop() {
    this.version++; clearTimeout(this.timer);
    const old=this.conn; this.conn=null; this.handle=''; this.status='Local'; this.error='';
    if(old) Promise.resolve(old.disconnect()).catch(()=>{});
  }
  start(handle) {
    this.stop(); this.handle=handle; this.status='Connecting';
    const version=this.version;
    const attempt=async(delay=2000)=>{
      if(version!==this.version) return;
      const conn=new TikTokLiveConnection(handle,{processInitialData:false,enableExtendedGiftInfo:false,signApiKey:process.env.EULER_API_KEY});
      this.conn=conn;
      const current=()=>version===this.version && this.conn===conn;
      const retry=()=>{
        if(!current()) return;
        this.conn=null; this.status='Reconnecting';
        if(!this.error)this.error='The room connection closed.';
        Promise.resolve(conn.disconnect()).catch(()=>{});
        this.timer=setTimeout(()=>attempt(Math.min(delay*2,30000)),delay);
      };
      for(const [source,type] of Object.entries({chat:'comment',gift:'gift',like:'like',member:'join',share:'share',follow:'follow'}))
        conn.on(source,d=>{if(current()){const e=normalize(type,d,handle); if(e){if(conn.roomId)e.roomId=String(conn.roomId);this.ingest(e,this.status!=='Live');}}});
      conn.on('error',()=>{if(current() && this.status!=='Live')this.error='Connector reported a room or network error.';});
      conn.on('streamEnd',()=>{
        if (!current()) return;
        this.conn=null;
        this.status='Ended';
        this.error='The LIVE has ended. Disconnect to return to practice.';
      });
      conn.on('disconnected',retry);
      try { await conn.connect(); if(!current()){await conn.disconnect();return;} this.status='Live';this.error='';this.onResume(conn.roomId,Number(conn.roomInfo?.data?.create_time||0)*1000,handle); }
      catch(e){if(current()){this.error=connectionError(e);retry();}}
    };
    attempt();
  }
}
