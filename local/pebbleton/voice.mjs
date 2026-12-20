import {silentCommand} from '../../engine/town-commands.js';
import {safe} from '../speech.mjs';
export {getSpeechKey,getRouterKey,speech,safe} from '../speech.mjs';

function remember(map,key,value) {
  if(map.size>=10000)map.delete(map.keys().next().value);
  map.set(key,value);
}
export class Announcer {
  constructor(synthesize,deliver) {
    this.synthesize=synthesize;
    this.deliver=deliver;
    this.serial=0;
    this.likes=new Map();
    this.seen=new Map();
    this.clear(true);
  }
  clear(room=false) {
    for(const item of this.queue||[])item.controller?.abort();
    clearTimeout(this.retryTimer);
    if(room){this.seen.clear();this.likes.clear()}
    this.queue=[];this.welcome=[];this.hearing=false;
    this.current=null;
    this.error='';this.retry=0;
    clearTimeout(this.timer);clearTimeout(this.groupTimer);
  }
  get count(){return this.queue.length+Number(!!this.current)+Number(!!this.welcome.length)}
  get buffered(){return this.queue.filter(x=>x.audio).length}
  discard(test){
    this.queue=this.queue.filter(item=>{
      if(!test(item))return true;
      item.controller?.abort();return false;
    });
  }
  // Preserve the line already on air and the viewer acknowledgements. Only
  // obsolete, unplayed dialogue belongs to the previous scene.
  beginHearing(){
    this.discard(x=>x.turn||x.idle||x.gazette||x.marketId||x.kind==='answer');
    this.hearing=true;
  }
  openTurn(id){
    const line=this.queue.find(x=>x.turn===id&&x.held);
    if(!line)return false;
    line.held=false;
    this.pump();
    return true;
  }
  release(){
    this.discard(x=>x.turn);
    this.hearing=false;
    this.pump();
  }
  get hosting(){return this.queue.some(x=>x.idle)}
  interruptIdle() {
    this.discard(x=>x.idle);
  }
  unique(key,ms) {
    if(Date.now()<(this.seen.get(key)||0))return false;
    remember(this.seen,key,Date.now()+ms);
    return true;
  }
  ingest(ev,settings,active) {
    if(ev.type==='comment' && silentCommand(ev.text))return;
    const id=String(ev.viewer.id||ev.viewer.name).toLowerCase();
    const name=safe(ev.viewer.name,24).replace(/\.\s*/g,' ').trim()||'friend';
    if(ev.type==='like'){
      const previous=this.likes.get(id)||0;
      const total=previous+Math.max(0,Math.floor(ev.count||0));
      remember(this.likes,id,total);
      ev.personLikes=total;
      ev.milestones=Math.floor(total/100)-Math.floor(previous/100);
      if(active && settings.likes && ev.milestones){
        const existing=this.queue.find(x=>x.likeId===id&&!x.controller&&!x.audio);
        const taps=(existing?.taps||0)+ev.milestones*100;
        const text='Thanks, '+name+', for '+taps+' likes!';
        if(existing){existing.text=text;existing.taps=taps}
        else this.enqueue(text,3,{likeId:id,taps});
      }
      return;
    }
    if(!active)return;
    if(ev.type==='comment' && settings.comments) {
      const text=safe(ev.text,100);
      if (/[\p{L}\p{N}]/u.test(text) && this.unique('say:'+id+':'+text.toLowerCase(),8000))
        this.enqueue(name+' says, '+text,1,{comment:text,idKey:id,viewer:ev.viewer.name});
    } else if(ev.type==='join' && settings.joins && this.unique('join:'+id,120000)) {
      this.welcome.push(name);
      if(this.welcome.length===1)this.groupTimer=setTimeout(()=>this.greet(),700);
      if(this.welcome.length>=5)this.greet();
    } else if(ev.type==='gift' && settings.gifts) {
      const group=this.queue.find(x=>x.givers&&x.givers.length<3&&!x.controller&&!x.audio);
      if(group){
        if(!group.givers.includes(name))group.givers.push(name);
        group.text='Thanks for the gifts, '+group.givers.join(', ')+'!';
      }else this.enqueue('Thank you for the gift, '+name+'!',3,{givers:[name]});
    }
  }
  greet(){
    clearTimeout(this.groupTimer);
    if(!this.welcome.length)return;
    const last=this.welcome.pop();
    this.enqueue('Welcome, '+(this.welcome.length?this.welcome.join(', ')+' and ':'')+last+'!',0);
    this.welcome=[];
  }
  enqueue(text,priority,meta={}) {
    if(meta.idle&&this.count)return;
    if(!meta.idle)this.interruptIdle();
    const lifetime=meta.lifetime??(meta.turn?11500:priority===3?45000:priority===0?30000:16500);
    const item={...meta,text,priority,expires:Date.now()+lifetime,id:++this.serial};
    this.queue.push(item);
    this.queue.sort((a,b)=>b.priority-a.priority||a.id-b.id);
    if(this.queue.length>24){
      const lowest=this.queue.at(-1).priority;
      const drop=this.queue.find(x=>x.priority===lowest&&!x.audio&&!x.controller);
      this.discard(x=>x===(drop||this.queue.at(-1)));
    }
    this.pump();
  }
  // Synthesis can finish out of order. Only the first eligible clip can play,
  // and its matching completion message is required before the next starts.
  pump(){
    const now=Date.now();
    this.discard(x=>x.expires<=now);
    const next=this.queue[0];
    if(!this.current&&next?.audio&&!next.held&&(!this.hearing||next.turn)){
      const item=this.current=this.queue.shift();
      this.timer=setTimeout(()=>this.done(item.id,'Audio player timed out'),22000);
      this.deliver({id:item.id,audio:item.audio,boost:Math.min(.14,this.queue.length*.035)});
    }
    if(now<this.retry){
      clearTimeout(this.retryTimer);
      this.retryTimer=setTimeout(()=>this.pump(),this.retry-now+10);
      this.retryTimer.unref?.();
      return;
    }
    // Leave one slot for the next time-sensitive line during a hearing.
    let running=this.queue.filter(x=>x.controller).length;
    let loaded=running+this.buffered;
    for(const item of this.queue.slice(0,3)){
      if(item.controller||item.audio)continue;
      if(!item.turn&&(running>=(this.hearing?1:2)||(loaded>=3&&item!==this.queue[0])))break;
      if(item.turn&&running>=2){
        const low=this.queue.find(x=>x.controller&&!x.turn);
        if(!low)break;
        low.controller.abort();delete low.controller;running--;loaded--;
      }
      this.prepare(item);running++;loaded++;
    }
  }
  async prepare(item){
    const controller=item.controller=new AbortController();
    const stale=()=>controller.signal.aborted||item.controller!==controller;
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]);
    try{
      const audio=await this.synthesize(item.text,item,signal);
      if(stale())return;
      if(!audio||signal.aborted)throw Error('No audio');
      delete item.controller;
      item.audio=audio;this.error='';
    }catch(e){
      if(stale())return;
      delete item.controller;
      if(item.turn||item.idle||item.retried||item.expires<Date.now()+3500)
        this.discard(x=>x===item);
      else item.retried=true;
      this.error='A voice clip failed. Continuing with the next line.';
      this.retry=Date.now()+(item.idle?2600:700);
    }
    this.pump();
  }
  done(id,error='',skipped=false){
    if(this.current?.id!==id)return;
    clearTimeout(this.timer);
    const ended=this.current;
    this.current=null;
    this.error=error;
    if(!error&&!skipped)ended.after?.();
    this.pump();
  }
}
