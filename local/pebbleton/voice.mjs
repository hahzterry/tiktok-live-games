import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {silentCommand} from '../../engine/town-commands.js';

// Never put credentials in the served tree, URL, logs, settings or a socket packet.
export const getSpeechKey=()=>localKey('ASSEMBLYAI_API_KEY','voice.xml');
export const getRouterKey=()=>localKey('OPENROUTER_API_KEY','router.xml');
async function localKey(env,file) {
  if (process.env[env]) return process.env[env].trim();
  if (process.platform!=='win32' || !existsSync(join(process.env.LOCALAPPDATA,'ReefRush',file))) return '';
  const command="$s=Import-Clixml -LiteralPath (Join-Path $env:LOCALAPPDATA 'ReefRush\\"+file+"'); [System.Net.NetworkCredential]::new('', $s).Password";
  try {
    const {stdout}=await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:8000});
    return stdout.trim();
  } catch {return ''}
}

export async function speech(key,text,signal) {
  if(!key) throw Error('AssemblyAI key unavailable');
  const response=await fetch('https://tts.us.assemblyai.com/v1/speech',{
    method:'POST',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(6500)]):AbortSignal.timeout(6500),
    headers:{Authorization:key,'Content-Type':'application/json'},
    body:JSON.stringify({text,voice_id:'aai-kyla',model:'assemblyai-tts-1-1',container:'wav',stream:false})
  });
  if (!response.ok) throw Error('AssemblyAI returned '+response.status);
  const audio=Buffer.from(await response.arrayBuffer());
  if(audio.length<48 || audio.toString('ascii',0,4)!=='RIFF') throw Error('Invalid audio');
  return audio.toString('base64');
}

// Drop links, contact details, common abuse and credential-like sequences.
export function safe(raw,length) {
  const s=String(raw||'').normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu,' ');
  if(/https?:|www\.|\w+@\w+|(?:\d[\s().+-]*){8}|[a-f\d]{24,}|(?:\.com|\.net|\.gg|\.org)\b|<[^>]*>|\b(?:fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fagg\w*|kys|password|api key)\b/i.test(s))return '';
  return Array.from(s.replace(/[^\p{L}\p{M}\p{N} .,'!?-]/gu,' ').replace(/([!?.])\1+/g,'$1').replace(/\s+/g,' ').trim()).slice(0,length).join('');
}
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
    this.pending?.controller?.abort();
    if(room){this.seen.clear();this.likes.clear()}
    this.epoch=(this.epoch||0)+1;
    this.queue=[];this.welcome=[];this.hearing=false;
    this.ready=this.current=this.pending=null;
    this.error='';this.retry=0;
    clearTimeout(this.timer);clearTimeout(this.groupTimer);
  }
  get count(){return this.queue.length+Number(!!this.pending)+Number(!!this.ready)+Number(!!this.current)+Number(!!this.welcome.length)}
  // Keep acknowledgements queued until the officer finishes the ruling.
  beginHearing(){
    const queued=[...this.queue,this.pending,this.ready].filter(x=>x&&!x.turn&&!x.idle);
    const welcome=this.welcome;
    this.clear();
    this.hearing=true;
    this.queue=queued;
    this.welcome=welcome;
    if(welcome.length)this.greet();
  }
  release(){
    this.hearing=false;
    this.pump();
  }
  get hosting(){return !!(this.current?.idle || this.pending?.idle || this.ready?.idle)}
  interruptIdle() {
    // Idle speech is admitted only into an empty pipeline. Remove just that
    // job even if a group welcome or viewer clip has arrived in the meantime.
    if(!this.hosting)return false;
    const playing=!!this.current?.idle;
    if(playing){clearTimeout(this.timer);this.current=null}
    if(this.ready?.idle)this.ready=null;
    if(this.pending?.idle){this.pending.controller.abort();this.pending=null}
    return playing;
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
      if(active && settings.likes && ev.milestones)
        this.enqueue('Thanks, '+name+', for '+(ev.milestones*100)+' likes!',3);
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
      this.enqueue('Thank you for the gift, '+name+'!',3);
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
    if(meta.idle && this.count)return;
    if(Date.now()<this.retry)return;
    const expires=Date.now()+(priority>=2?21000:15000);
    this.queue.push({...meta,text,priority,expires,id:++this.serial});
    this.queue.sort((a,b)=>b.priority-a.priority||a.id-b.id);
    if(this.queue.length>10){
      const lowest=this.queue.at(-1).priority;
      this.queue.splice(this.queue.findIndex(e=>e.priority===lowest),1);
    }
    this.pump();
  }
  // Only one clip playing and one synthesized ahead. Stale chat never builds
  // a minutes-long backlog. A generation change invalidates in-flight audio.
  pump() {
    if(this.ready && Date.now()>this.ready.expires)this.ready=null;
    if(!this.current && this.ready){
      this.current=this.ready;
      this.ready=null;
      const id=this.current.id;
      this.timer=setTimeout(()=>this.done(id,'Audio player timed out'),20000);
      this.deliver({id,audio:this.current.audio,boost:Math.min(.31,this.queue.length*.065)});
    }
    if(this.pending || this.ready)return;
    this.queue=this.queue.filter(e=>e.expires>Date.now());
    if(this.hearing&&!this.queue[0]?.turn)return;
    const item=this.queue.shift();
    if(!item)return;
    const epoch=this.epoch;
    this.pending=item;
    item.controller=new AbortController();
    this.synthesize(item.text,item,item.controller.signal).then(audio=>{
      if(epoch!==this.epoch || this.pending!==item)return;
      this.pending=null;
      this.error='';
      this.ready={...item,audio};
      this.pump();
    }).catch(e=>{
      if(epoch!==this.epoch || this.pending!==item)return;
      if(item.idle){
        this.pending=null;this.error='Host voice unavailable. Retrying shortly.';
        this.retry=Date.now()+4000;
        return;
      }
      this.error=/^AssemblyAI /.test(e.message)?e.message:'Voice unavailable. Check connection.';
      this.retry=Date.now()+10000;
      this.queue=[];this.pending=null;
    });
  }
  done(id,error='') {
    if(this.current?.id!==id)return;
    clearTimeout(this.timer);
    this.current=null;
    if(error) {this.clear();this.error=error;this.retry=Date.now()+6000;return}
    this.error='';
    this.pump();
  }
}
