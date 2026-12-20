import {speech} from './voice.mjs';
import {applicant} from './reader.mjs';
import {cast} from '../../engine/town-chat.js';

const voices={PIP:'aai-eve',MOCHI:'aai-buford',BOLT:'aai-george'};
export function actorFor(preferred,name){
  if(Object.hasOwn(cast,preferred))return preferred;
  let hash=17;
  for(const ch of name.toLowerCase())hash=(hash*31+ch.codePointAt(0))>>>0;
  return ['PIP','MOCHI','BOLT'][hash%3];
}
// Keep the stream mono PCM. The browser's pitch-preserving tempo control
// operates on the finished character voice, independently of the effect.
export function costume(audio,actor){
  const b=Buffer.from(audio,'base64');
  if(b.length<48||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',12,16)!=='fmt '||
    b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt16LE(34)!==16)return audio;
  const hz=b.readUInt32LE(24);
  if(hz<8000||hz>96000)return audio;
  const rate=Math.round(hz*({PIP:1.18,MOCHI:.94,BOLT:1.02}[actor]||1));
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);
  if(actor==='BOLT'){
    const header=b.indexOf('data',36);
    if(header>=36&&header+8<=b.length){
      const first=header+8,end=Math.min(b.length,first+b.readUInt32LE(header+4));
      // Soft ring modulation keeps consonants clear.
      for(let i=first;i+1<end;i+=2){
        const wave=.69+.31*Math.sin((i-first)*Math.PI*58/rate);
        b.writeInt16LE(Math.round(b.readInt16LE(i)*wave),i);
      }
    }
  }
  return b.toString('base64');
}
export async function character(text,item,signal,services,settings){
  const actor=item.actor;
  item.line=text;item.source=cast[actor];
  if(services.kyla&&!settings.fishAudio){
    try{
      const audio=await speech(services.kyla,text,AbortSignal.any([signal,AbortSignal.timeout(2900)]),voices[actor]);
      signal.throwIfAborted();
      return costume(audio,actor);
    }catch{signal.throwIfAborted()}
  }
  try{
    const audio=await applicant(text,signal,actor==='PIP');
    item.source+=' · local';
    return costume(audio,actor);
  }catch{signal.throwIfAborted()}
  return costume(await services.render(text,item,signal,settings),actor);
}
