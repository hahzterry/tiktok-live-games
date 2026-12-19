import {Announcer,speech} from './voice.mjs';
import {applicant} from './reader.mjs';
import {clean} from './host.mjs';
import {command} from '../../engine/town-commands.js';
import {spokenRule} from '../../engine/ordinance.js';
import {caseLine} from '../../games/121-pebbleton/casebook.js';
import {paperLine} from '../../games/121-pebbleton/gazette.js';

// Both studios use the same two chairs and one audio lane. Only a stage can
// request the fixed cues below. No pass, name, gift or verdict goes to chat AI.
export function hearing({clerk,voices,settings,enabled,send,stats,onLine=()=>{},quiet=()=>{}}){
  const reviews=new Set();
  // Only stock newspaper dialogue is eligible. Never retain viewer speech.
  const pressAudio=new Map();
  const speaker=new Announcer(async(text,item,signal)=>{
    const stock=item.gazette&&!settings.fishAudio&&voices.kyla;
    const key=stock&&item.kind+' '+text;
    if(stock&&pressAudio.has(key)){
      item.line=text;item.source=item.kind==='editor'?'Audrey':'Kyla';
      return pressAudio.get(key);
    }
    function remember(audio){
      if(stock&&audio&&audio.length<530000&&!signal.aborted&&['Audrey','Kyla'].includes(item.source))
        pressAudio.set(key,audio);
      return audio;
    }
    if(['read','caseStart','lastCall','editor'].includes(item.kind)){
      item.line=item.kind==='read'?await clerk.hearing(item.case,settings.routerChat,signal):text;
      if(voices.kyla&&!settings.fishAudio){
        try{
          item.source='Audrey';
          return remember(await speech(voices.kyla,item.line,AbortSignal.any([signal,AbortSignal.timeout(3300)]),'aai-audrey'));
        }catch{signal.throwIfAborted()}
      }
      try{
        item.source='Applicant · David';
        return await applicant(item.line,signal);
      }catch{signal.throwIfAborted();item.pitch=true;text=item.line}
    }
    if(item.idle)text=await clerk.idle(stats()||{},settings.routerChat,signal);
    return remember(await voices.render(text,item,signal,settings));
  },clip=>{
    const item=speaker.current;
    onLine(item);
    const speed=Math.min(1.6,settings.speed+(item.idle?0:clip.boost));
    send('speech',{...clip,line:item.line,turn:item.turn,caseId:item.caseId,paperId:item.gazette,pitch:item.pitch,kind:item.kind||'host',speed});
  });
  function clear(room=false){
    speaker.clear(room);clerk.reset();reviews.clear();send('silence');
  }
  function pause(ms=2000){
    quiet(ms);
    speaker.interruptIdle();
  }
  function announce(data){
    if(!enabled()||!data||!['prepare','read','verdict','storm','coffee','filed','parade','caseStart','evidence','lastCall','solved','resume','gazette','editor','poll','extra'].includes(data.kind))return;
    const {kind,id}=data;
    if(!Number.isSafeInteger(id)||id<=0)return;
    const tag=kind+'-'+id;
    if(reviews.has(tag))return;
    reviews.add(tag);if(reviews.size>1000)reviews.delete(reviews.values().next().value);
    pause(2200);
    if(['gazette','editor','poll','extra'].includes(kind)){
      const text=paperLine(kind,data);
      if(text){
        speaker.discard(x=>x.gazette);
        speaker.enqueue(text,2,{kind,gazette:id,lifetime:kind==='poll'?2400:kind==='extra'?3100:4200});
      }
      return;
    }
    if(['caseStart','evidence','lastCall','solved','resume'].includes(kind)){
      // Evidence is deterministic. Speech generation never chooses the culprit.
      const first=clean(data.first,16).split(' ')[0];
      const line=caseLine(kind,{...data,first});
      if(kind!=='resume'&&!line)return;
      speaker.beginHearing();
      if(kind==='resume'){speaker.release();return}
      speaker.enqueue(line,4,{turn:id,caseId:id,kind});
      return;
    }
    const line={storm:'Paperwork everywhere! Three different people type file, quick!',
      filed:'Desk cleared! You saved my coffee.',coffee:'Coffee time! My approval odds just went up!',
      parade:'Parade time! Three neighbors, type wave to fill the square with fireworks!'};
    if(line[kind]){
      speaker.enqueue(line[kind],2,{kind});
      return;
    }
    if(!settings.comments)return;
    if(kind==='read'||kind==='prepare'){
      const rule=clean(spokenRule(data.rule),92);
      if(!rule||command(rule)||!clean(data.rule,92))return;
      if(kind==='read'){
        send('readDue',{turn:id});
        if(speaker.openTurn(id))return;
      }
      const turn=clerk.prepare(id,rule,settings.routerChat);
      speaker.beginHearing();
      speaker.enqueue(rule,4,{kind:'read',turn:id,case:turn,held:kind==='prepare'});
    }else if(['approved','denied','jail','visitor','hold'].includes(data.result)){
      const ruling=(data.jury===true?'Unanimous! ':'')+clerk.verdict(id,data.result,data.gold===true);
      speaker.beginHearing();
      send('ruling',{turn:id,line:ruling});
      speaker.enqueue(ruling,4,{kind,turn:id});
    }
  }
  return {speaker,announce,clear,pause};
}
