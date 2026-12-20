import {nightWatch} from './lineup.js';
import {votingMs} from './casebook.js';

export function mysteryStage(solo,pick,again){
  const $=id=>document.getElementById(id),view=$('mystery'),stage=$('stage');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const fixedCamera=new URLSearchParams(location.search).get('camera')==='fixed';
  const notes=view.querySelectorAll('#evidence b'),bar=$('timebar').firstElementChild;
  const label=(el,value)=>{if(el.textContent!==value)el.textContent=value};
  const short=name=>Array.from(name).slice(0,13).join('');
  let animator,last=0,key=0,vote=0,replay=false;
  const badges=[1,2,3].map(n=>{
    const el=document.createElement(solo?'button':'div');
    el.innerHTML='<i>'+n+'</i><b></b><small></small>';
    if(solo)el.onclick=()=>choose(n);
    $('suspects').appendChild(el);
    return el;
  });
  function choose(n){
    if(view.hidden||view.classList.contains('solved'))return;
    vote=n;pick(n);
  }
  if(solo){
    window.addEventListener('keydown',e=>{
      if(!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^[123]$/.test(e.key)&&
        !e.target.matches('input,textarea,[contenteditable]'))choose(Number(e.key));
    });
    $('replayCase').onclick=()=>{again();replay=true};
  }
  function hide(){
    if(!view.hidden){stage.classList.remove('inCase');view.hidden=true;key=0}
  }
  function render(s,t,now,fixed,waiting){
    const still=fixed||fixedCamera||reduced.matches;
    if(key!==s.id){
      key=s.id;last=-1000;vote=0;replay=false;
      view.hidden=false;stage.classList.add('inCase');
      label($('caseNumber'),'NIGHT WATCH   •   CASE '+String(s.number).padStart(2,'0'));
      label($('caseTitle'),'Who took the '+s.missing+'?');
      label(notes[0],'No '+s.clearHat);
      badges.forEach((el,i)=>label(el.children[1],s.suspects[i].name));
      animator||=nightWatch($('lineup').getContext('2d'));
    }
    animator.frame(s,t,now,still);
    if(t-last<70)return;
    last=t;
    const left=Math.max(0,s.start+votingMs-now),clock=Math.ceil((s.closed?s.end-now:left)/1000);
    view.classList.toggle('fixed',still);
    view.classList.toggle('urgent',!s.closed&&clock<=5);
    view.classList.toggle('solved',s.closed);
    bar.style.transform='scaleX('+(s.closed?1:left/votingMs)+')';
    label($('caseTime'),Math.max(0,clock)+'s');
    badges.forEach((el,i)=>{
      el.classList.toggle('chosen',vote===i+1);
      el.classList.toggle('caught',s.closed&&s.answer===i+1);
      if(solo)el.disabled=s.closed;
      const n=s.counts[i];
      label(el.lastElementChild,s.closed&&s.answer===i+1?'CAUGHT!':n===1?'1 vote':n+' votes');
    });
    notes[1].parentElement.classList.toggle('waiting',!s.second);
    label(notes[1],s.second?'No '+s.clearItem:'In '+Math.max(1,Math.ceil((s.signalAt-now)/1000))+'s');
    const name=s.suspects[s.answer-1].name;
    const latest=s.latest,own=solo&&vote>0;
    label($('caseAction'),s.closed?'It was '+name+'!':solo?'Pick 1, 2 or 3':'Type 1, 2 or 3');
    label($('caseHint'),s.closed?
      (own?(vote===s.answer?'You got it!  +'+(s.first==='You'?15:10)+' XP':'Your pick was '+s.suspects[vote-1].name):
       s.first?short(s.first)+' solved it first!  +15 XP':'The thief got away!'):
      latest?(own?'You picked ':short(latest.name)+' picked ')+s.suspects[latest.choice-1].name+'   ·   You can switch':
      'Rule out two suspects   ·   First gets 15 XP');
    label($('caseTip'),s.closed?
      (s.solved+' of '+s.voters+' solved it'+(waiting?'   •   '+waiting+' in line':'')):
      s.sponsor?'Thanks, '+short(s.sponsor)+'!   •   Gift parade next':
      solo?'Select a name or press its number':
      !s.second?(s.fast?'Early clue unlocked!':s.likes+' / 50 likes to speed up clue two'):
      s.finalCall?'Last call!   •   '+s.voters+(s.voters===1?' guess':' guesses'):
      'Correct picks get 10 XP   •   First gets 15');
    $('replayCase').hidden=!(solo&&s.closed&&!waiting);
    label($('replayCase'),replay?'Next case queued':'New case');
  }
  return {render,hide};
}
