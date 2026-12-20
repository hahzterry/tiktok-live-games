// All times in this file are wall-clock milliseconds. Only the elected game
// window changes the case. The officer gets evidence from this fixed vocabulary.
export const hats=['crown','top hat','red cap','sun hat'];
export const objects=['key','donut','letter','mug'];
export const detectives=['Pip','Mochi','Clover'];
export const missing=['stamp','gavel','trophy','cake'];
export const votingMs=20000, revealMs=5800, restMs=90000;
export function newBook(){
  return {number:0,next:0,pending:false,active:null,wins:0,offset:0};
}
function drawThree(choices,random){
  const bag=choices.slice();
  return Array.from({length:3},()=>bag.splice(Math.floor(random()*bag.length),1)[0]);
}
export function requestCase(book,t){
  if(book.active||book.pending||book.next>t)return false;
  book.pending=true;return true;
}
export function openCase(book,t,random=Math.random){
  if(!book.pending||book.active)return;
  book.number++;book.pending=false;
  const names=drawThree(detectives,random),wardrobe=drawThree(hats,random),props=drawThree(objects,random);
  const [hit,alibi1,alibi2]=drawThree([0,1,2],random);
  return book.active={id:t,start:t,number:book.number,missing:missing[(book.number-1)%missing.length],
    suspects:names.map((name,i)=>({name,hat:wardrobe[i],item:props[i]})),
    clearHat:wardrobe[alibi1],clearItem:props[alibi2],answer:hit+1,signalAt:t+8200,
    second:false,finalCall:false,likes:0,fast:false,closed:false,choices:{},counts:[0,0,0],
    voters:0,serial:0,latest:null,first:'',solved:0};
}
export function guess(c,t,viewer,choice){
  if(!c||c.closed||t>=c.start+votingMs||![1,2,3].includes(choice))return false;
  const key='v:'+String(viewer.id||viewer.name||'').slice(0,64).toLowerCase();
  const old=c.choices[key];
  if(old?.choice===choice||(!old&&c.voters>=3000))return false;
  if(old)c.counts[old.choice-1]--;
  else c.voters++;
  const name=Array.from(String(viewer.name||'Guest')).slice(0,24).join('');
  c.counts[choice-1]++;
  c.choices[key]={name,choice,order:++c.serial};
  c.latest={name,choice,at:t};
  return true;
}
export function hurry(c,t,amount){
  if(!c||c.second||c.fast||t>=c.signalAt)return;
  c.likes=Math.min(50,c.likes+Math.max(0,Math.floor(Number(amount)||0)));
  if(c.likes>=50){
    c.fast=true;c.signalAt=Math.min(c.signalAt,Math.max(c.start+4650,t+200));
  }
}
export function tickCase(book,t,reward){
  const c=book.active;
  if(!c)return;
  if(!c.closed&&t>=c.start+votingMs){
    c.second=true;c.closed=true;c.end=t+revealMs;
    const correct=Object.values(c.choices).filter(v=>v.choice===c.answer).sort((a,b)=>a.order-b.order);
    c.first=correct[0]?.name||'';c.solved=correct.length;
    if(c.solved)book.wins++;
    c.choices={};
    correct.forEach((v,i)=>reward(v.name,i===0?15:10));
    return 'solved';
  }
  if(c.closed&&t>=c.end){
    book.active=null;book.next=t+restMs;book.offset+=t-c.start;
    return 'resume';
  }
  if(!c.second&&t>=c.signalAt){c.second=true;return 'evidence'}
  if(!c.finalCall&&t>=c.start+13400&&t<c.start+votingMs-3900){
    c.finalCall=true;
    return 'lastCall';
  }
}
// Hide undisclosed clues, identities of voters and the solution from public state.
export function caseView(book,t){
  const c=book.active;
  if(!c)return null;
  return {number:c.number,missing:c.missing,suspects:c.suspects,
    clearHat:c.clearHat,clearItem:c.second?c.clearItem:'',likes:c.likes,fast:c.fast,
    remaining:Math.max(0,Math.ceil(((c.closed?c.end:c.start+votingMs)-t)/1000)),
    voters:c.voters,counts:c.counts.slice(),closed:c.closed,
    answer:c.closed?c.answer:0,first:c.first,solved:c.solved};
}
export function caseLine(kind,d){
  if(kind==='caseStart'&&missing.includes(d.missing)&&hats.includes(d.hat))
    return 'The '+d.missing+' is gone! The thief was not wearing a '+d.hat+'.';
  if(kind==='evidence'&&objects.includes(d.item))
    return 'The thief had no '+d.item+' either. Type one, two, or three!';
  if(kind==='lastCall'){
    if(d.vote==='empty')return 'First detective gets fifteen points! Pick one, two, or three!';
    if(d.vote==='split')return 'A split vote! Check the hats and the objects!';
    return 'Last call, detectives! You can still change your guess.';
  }
  if(kind==='solved'&&detectives.includes(d.culprit)){
    return d.first?d.first+' spotted '+d.culprit+' first! Fifteen points!':'It was '+d.culprit+'! Back to the town hall.';
  }
  return '';
}
