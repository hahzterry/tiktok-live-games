(() => {
  'use strict';
  const ID = '123-card-league', choices = ['BOLT','ORBIT','WAVE'], symbols = {BOLT:'ϟ',ORBIT:'◎',WAVE:'≈'};
  const settings = {roundSeconds:30, maxPlayers:5000,legend:{small:'No vote bonus',medium:'No vote bonus',large:'No vote bonus',likes:'No vote bonus',comment:'BOLT ORBIT WAVE'}};
  const $ = id => document.getElementById(id);
  let votes, players, total, round, last, outcome, expires;
  function length() { return Math.max(10, Math.min(180, Number(TikLive.roundSeconds?.(settings.roundSeconds)) || 30)); }
  function start() { votes={BOLT:0,ORBIT:0,WAVE:0}; players=new Set(); expires=Date.now()+length()*1000; }
  function render() {
    $('round').textContent='ROUND '+String(round).padStart(2,'0');
    $('seconds').textContent=String(Math.max(0,Math.ceil((expires-Date.now())/1000)));
    for(const c of choices) $(c.toLowerCase()).textContent=String(votes[c]);
    $('participants').textContent=total+' plays';
    $('last-result').textContent=outcome;
    if(last){$('latest').dataset.crew=last.crew;$('card-glyph').textContent=symbols[last.crew];$('card-name').textContent=last.name;$('card-crew').textContent=last.crew+' CREW';}
    else {$('latest').dataset.crew='BOLT';$('card-glyph').textContent=symbols.BOLT;$('card-name').textContent='YOUR NAME';$('card-crew').textContent='BOLT CREW';}
  }
  function reset(){total=0;round=1;last=null;outcome='Every crew earns recognition. No paid advantage.';start();render();}
  function tick(){
    if(Date.now()>=expires){
      const max=Math.max(...choices.map(c=>votes[c]));
      const winners=choices.filter(c=>votes[c]===max);
      outcome=max===0?'New round — pick your crew.':winners.length===1?winners[0]+' wins with '+max+' votes. New round!':'Tie: '+winners.join(' / ')+'. New round!';
      round++;start();
    }
    render();
  }
  TikLive.on('comment', ev => {
    tick();const crew=String(ev.text||'').trim().toUpperCase();
    if(!choices.includes(crew))return;
    const name=String(ev.viewer?.name||'Guest').trim().slice(0,32)||'Guest';
    // No viewer data leaves the browser; duplicates deduped by available display identity.
    const key=String(ev.viewer?.platform||ev.platform||'tiktok')+':'+name.toLowerCase();
    if(players.has(key)||players.size>=settings.maxPlayers)return;
    players.add(key);votes[crew]++;total++;last={name,crew};render();
    const el=$('latest');el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
  });
  // Gifts, shares, likes and purchases intentionally do not award votes or cards.
  reset();setInterval(tick,250);
  TikLive.registerGame(ID,{settings,getState:()=>({round,total,votes:{...votes},last:last&&{...last},players:players.size,outcome}),reset});
  window.__tikliveDemoSequence=[{event:{type:'comment',viewer:{name:'Ava'},text:'BOLT'},delayMs:200},{event:{type:'comment',viewer:{name:'Mika'},text:'ORBIT'},delayMs:200},{event:{type:'comment',viewer:{name:'Jules'},text:'WAVE'},delayMs:200}];
})();
