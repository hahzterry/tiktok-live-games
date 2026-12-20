import {getRouterKey,getSpeechKey} from '../speech.mjs';
import {Clerk} from '../pebbleton/host.mjs';
import {Voices} from '../pebbleton/audio.mjs';
import {hearing} from '../pebbleton/hearing.mjs';

const defaults={comments:true,gifts:true,joins:true,likes:true,speed:1.30,routerChat:true,fishAudio:false};
// The shared studio owns the connector. Only the active output can issue cues.
export class Town {
  constructor(deliver,services={}){
    this.deliver=deliver;this.services=services;this.generation=0;
    this.settings={...defaults};
    this.keys=services.keys||(()=>Promise.all([getRouterKey(),getSpeechKey()]));
    this.clear();
  }
  clear(keep=false){
    const resume=keep&&this.on;
    this.generation++;this.desk?.clear(true);
    this.on=this.blocked=this.muted=this.paused=false;
    this.desk=this.clerk=this.voices=this.stats=null;
    this.quiet=0;this.lastAudio='';this.lastRole='';this.heard=0;
    if(resume)this.enable(true);
  }
  async enable(on){
    this.clear();
    if(!on)return;
    this.on=true;
    const active=this.generation;
    const [key,kyla]=await this.keys().catch(()=>['','']);
    if(active!==this.generation)return;
    this.clerk=new Clerk(key);
    this.voices=new Voices(key,kyla,null);
    this.desk=hearing({
      clerk:this.clerk,voices:this.voices,settings:this.settings,enabled:()=>this.active,
      stats:()=>this.stats,quiet:ms=>this.quiet=Math.max(this.quiet,Date.now()+ms),
      onLine:item=>{this.lastAudio=item.source;this.lastRole=item.actor?'Chat':['read','caseStart','lastCall','editor'].includes(item.kind)?'Advocate':'Officer'},
      send:(type,data)=>{if(active===this.generation)this.deliver({type,data})}
    });
    this.quiet=Date.now()+1300;
  }
  get active(){return this.on&&this.desk&&!this.muted&&!this.paused&&!this.blocked}
  get status(){
    const s=this.desk?.speaker;
    return {on:this.on,ready:!!this.desk,muted:this.muted,blocked:this.blocked,paused:this.paused,
      router:this.clerk?.key?(Date.now()<this.clerk.retry?'Local fallback':'OpenRouter'):'Local script',
      used:this.clerk?.used,voice:this.lastAudio||(this.voices?.kyla?'AssemblyAI':'Windows'),
      speed:this.settings.speed,waiting:s?s.count-Number(!!s.current):0,buffered:s?.buffered||0,
      role:this.lastRole,playing:!!s?.current,error:s?.error||'',played:this.heard};
  }
  receive({type,data}={}){
    if(!this.on)return;
    if(type==='audioLock'||type==='mute'||type==='pause'){
      const field=type==='audioLock'?'blocked':type==='mute'?'muted':'paused';
      if(this[field]!==!!data){this[field]=!!data;this.desk?.clear();this.quiet=Date.now()+1600}
      return;
    }
    if(type==='reset'){this.stats=null;this.desk?.clear(true);this.quiet=Date.now()+1600;return}
    if(!this.active)return;
    const {speaker,announce,pause}=this.desk;
    if(type==='announce')announce(data);
    if(type==='thanks'&&['like','gift','join'].includes(data?.type)&&data.viewer?.name){
      speaker.ingest(data,this.settings,true);
    }
    if(type==='spoken'&&speaker.current&&data?.id===speaker.current.id){
      if(!data.failed&&!data.skipped)this.heard++;
      this.quiet=Date.now()+1600;
      if(data.blocked){this.blocked=true;this.desk.clear();return}
      speaker.done(data.id,data.failed?'Skipped damaged audio. Retrying on the next line.':'',data.skipped);
    }
    if(type==='beat'&&data){
      this.stats=data;
      if(speaker.hearing&&['idle','stamp','exit'].includes(data.phase))speaker.release();
      if(data.busy){if(speaker.hosting)pause();return}
      if(!speaker.count&&Date.now()>this.quiet&&Date.now()>speaker.retry)speaker.enqueue('',-1,{idle:true});
    }
  }
}
