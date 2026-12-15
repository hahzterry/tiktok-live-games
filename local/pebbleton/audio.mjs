import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {speech} from './voice.mjs';
import {applicant} from './reader.mjs';
import {reusable,tips} from './host.mjs';

const model='fish-audio/s3-pro:free';
const mp3=b=>b?.length>1000 && (b.toString('ascii',0,3)==='ID3'||(b[0]===255&&(b[1]&224)===224));
const filename=text=>createHash('sha256').update(model+'\n'+text).digest('hex')+'.mp3';

export class Voices {
  constructor(routerKey,kylaKey,home){
    this.router=routerKey;this.kyla=kylaKey;
    this.directory=home?join(home,'host-audio'):null;
    this.clips=new Map();this.kylaClips=new Map();this.last=[];this.retry=0;
  }
  async load(){
    if(!this.directory)return;
    await Promise.all([...reusable].map(async text=>{
      try{
        const b=await readFile(join(this.directory,filename(text)));
        if(mp3(b))this.clips.set(text,b.toString('base64'));
      }catch{}
    }));
  }
  async fish(text,signal,cache=false) {
    if(cache && this.clips.has(text))return this.clips.get(text);
    if(Date.now()<this.retry)throw Error('Speech cooldown');
    const r=await fetch('https://openrouter.ai/api/v1/audio/speech',{
      method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(4200)]),
      headers:{Authorization:'Bearer '+this.router,'Content-Type':'application/json'},
      body:JSON.stringify({model,input:text,response_format:'mp3',provider:{only:['fish-audio']}})
    });
    if(!r.ok){
      this.retry=Date.now()+(r.status===429?120000:30000);
      throw Error('Speech unavailable');
    }
    const b=Buffer.from(await r.arrayBuffer());
    if(!mp3(b))throw Error('No audio');
    const audio=b.toString('base64');
    // Never cache a viewer utterance, name, model response or stateful score.
    if(cache && reusable.has(text)){
      this.clips.set(text,audio);
      if(this.directory){
        mkdir(this.directory,{recursive:true}).then(()=>writeFile(join(this.directory,filename(text)),b)).catch(()=>{});
      }
    }
    return audio;
  }
  async render(text,item,signal,settings){
    try{
      return await this.remote(text,item,signal,settings);
    }catch(e){
      signal.throwIfAborted();
      if(process.platform!=='win32')throw e;
      item.line=text;item.source='Zira · local';
      return applicant(text,signal,true);
    }
  }
  async remote(text,item,signal,settings){
    signal.throwIfAborted();
    const fixed=item.idle && reusable.has(text);
    item.line=text;
    if(settings.fishAudio && this.router){
      try {
        item.source='Fish S3';
        return await this.fish(text,signal,fixed);
      } catch {
        signal.throwIfAborted();
        if(this.retry<Date.now())this.retry=Date.now()+10000;
        if(item.idle && this.clips.size>=5){
          const all=[...this.clips.keys()].filter(t=>tips.has(t));
          const options=all.filter(t=>all.length===1||!this.last.slice(-Math.min(15,all.length-1)).includes(t));
          if(options.length){
            item.line=options[Math.floor(Math.random()*options.length)];
            item.source='Fish S3 · saved';
            return this.clips.get(item.line);
          }
        }
        if(!settings.fallback)throw Error('Speech unavailable');
      }
    }
    if(settings.fishAudio&&!settings.fallback)throw Error('Local backup');
    item.source='Kyla';
    if(fixed && this.kylaClips.has(text))return this.kylaClips.get(text);
    const audio=await speech(this.kyla,text,signal);
    if(fixed)this.kylaClips.set(text,audio);
    return audio;
  }
  note(text){if(reusable.has(text))this.last=[...this.last.slice(-15),text]}
}
