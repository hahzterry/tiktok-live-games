import {Announcer,speech} from './voice.mjs';
import {applicant} from './reader.mjs';
import {clean} from './host.mjs';
import {command} from '../../engine/town-commands.js';
import {spokenRule,stripped} from '../../engine/ordinance.js';
import {parseChat,cast} from '../../engine/town-chat.js';
import {actorFor,character} from './characters.mjs';
import {marketLine} from '../../games/121-pebbleton/market.js';
import {caseLine} from '../../games/121-pebbleton/casebook.js';
import {paperLine} from '../../games/121-pebbleton/gazette.js';

// Both studios use the same two chairs and one audio lane. Only a stage can
// request the fixed cues below. No pass, name, gift or verdict goes to chat AI.
export function hearing({clerk,voices,settings,enabled,send,stats,onLine=()=>{},quiet=()=>{}}){
  const reviews=new Set();
  // Only stock newspaper dialogue is eligible. Never retain viewer speech.
  const pressAudio=new Map();
  const speaker=new Announcer(async(text,item,signal)=>{
    if(item.actor)return character(text,item,signal,voices,settings);
    if(item.reply){text=await item.reply;signal.throwIfAborted()}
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
    send('speech',{...clip,line:item.line,turn:item.turn,caseId:item.caseId,paperId:item.gazette,marketId:item.marketId,actor:cast[item.actor],viewer:item.viewer,pitch:item.pitch,kind:item.kind||'host',speed});
  });
  const shortName=s=>clean(s,18).replace(/\d{3,}/g,'').replace(/[.!?]+/g,' ').trim().split(' ')[0]||'Neighbor';
  // Conversation is separate from the rule queue. Respond only after the
  // listener heard the question. Late answers expire instead of talking over a case.
  function chat(data){
    if(!settings.comments||!data.viewer||!clean(data.rule,120))return;
    const {kind,text,actor}=parseChat(data.rule);
    const name=shortName(data.viewer),key=String(data.viewer).toLowerCase();
    const line=clean(spokenRule(text,17),120);
    if(kind==='law'||!line||command(text)||command(line)||!/\p{L}/u.test(line))return;
    if(!speaker.unique('message:'+key,4200)||!speaker.unique('repeat:'+key+line.toLowerCase(),23000))return;
    const snapshot={...stats(),xp:Math.min(999999,Math.max(0,Number(data.xp)||0))};
    const meta={kind:'comment',actor:actorFor(actor,name),viewer:name,lifetime:17500};
    if(kind!=='chat'){
      const session=clerk.controller.signal;
      const answer=clerk.response(kind,line,snapshot,settings.routerChat,session);
      meta.after=()=>{
        if(!session.aborted&&enabled()&&!speaker.hearing)speaker.enqueue('',3,{kind:'answer',reply:answer,lifetime:5400});
      };
    }
    speaker.enqueue(name+' says, '+line,1,meta);
  }
  function clear(room=false){
    speaker.clear(room);clerk.reset();reviews.clear();send('silence');
  }
  function pause(ms=2000){
    quiet(ms);
    speaker.interruptIdle();
  }
  function announce(data){
    if(!enabled()||!data||!['prepare','read','verdict','storm','coffee','filed','parade','caseStart','evidence','lastCall','solved','resume','gazette','editor','poll','extra','chat','start','action','last','result'].includes(data.kind))return;
    const {kind,id}=data;
    if(!Number.isSafeInteger(id)||id<=0)return;
    const tag=kind+'-'+id;
    if(reviews.has(tag))return;
    reviews.add(tag);if(reviews.size>1000)reviews.delete(reviews.values().next().value);
    pause(2200);
    if(kind==='chat'){chat(data);return}
    if(['start','action','last','result'].includes(kind)){
      const line=marketLine(kind,{...data,first:data.first?shortName(data.first):''});
      speaker.discard(x=>x.marketId);
      if(line)speaker.enqueue(line,3,{kind,marketId:id,lifetime:kind==='last'?1900:kind==='result'?3100:4300});
      return;
    }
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
      const rule=clean(spokenRule(stripped(data.rule),17),120);
      if(!rule||command(rule)||!clean(data.rule,120)||!/\p{L}/u.test(rule))return;
      if(kind==='read'){
        send('readDue',{turn:id});
        if(speaker.openTurn(id))return;
      }
      const turn=clerk.prepare(id,rule,settings.routerChat);
      speaker.beginHearing();
      if(kind==='prepare'&&data.viewer&&!data.repeat){
        const name=shortName(data.viewer);
        turn.reader=true;
        speaker.enqueue(name+' says, '+rule,5,{kind:'guest',turn:id,actor:actorFor(data.actor,name),viewer:name,lifetime:2600});
      }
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
