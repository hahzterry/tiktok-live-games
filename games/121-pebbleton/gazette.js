// The two lines of each story stay paired. The renderer sends only a story
// index and issue number, never a viewer-supplied headline or reply.
export const stories=[
  ['Ducks need a permit to walk in a row.','Pip filed single file. The paperwork was immaculate.'],
  ['The bakery has a sourdough babysitter.','That starter is twelve years old. It can watch itself.'],
  ['Every ghost must wear squeaky shoes.','The haunting is now a little less surprising.'],
  ['Tuesday has been moved to the weekend.','Monday has already filed an appeal.'],
  ['The town clock runs on compliments.','Tell it it looks timeless. Works every time.'],
  ['Library books can check people out.','A cookbook borrowed me. I had to make soup.'],
  ['A potato has won the staring contest.','Five eyes. Absolutely outrageous.'],
  ['The mayor has banned crumbs on benches.','The pigeons are calling this a personal attack.'],
  ['All public fountains serve hot chocolate.','I need a lifeguard and a very large marshmallow.'],
  ['A goldfish runs the lost and found.','It finds the same hat every morning.'],
  ['The crosswalk is reserved for snails at noon.','We might be here until Thursday.'],
  ['All clouds must give two weeks’ notice.','This drizzle was sent by registered mail.'],
  ['The town jail has a revolving door.','We have arrested the architect three times.'],
  ['Our emergency siren is a very loud goose.','Sometimes it goes off when it sees bread.'],
  ['Every sandwich needs a middle name.','My lunch is called Ham Elizabeth Cheese.'],
  ['The town bus stops for dramatic squirrels.','One just fainted. There goes my lunch break.'],
  ['The barber gives free haircuts to hedges.','My garden has bangs. I need a second opinion.'],
  ['The post office delivers yesterday’s dreams.','Mine arrived in pajamas, holding a trumpet.'],
  ['Parking tickets are written on pancakes.','I ate the evidence. And the receipt.'],
  ['Cats hold every seat on the town council.','Literally. Nobody else has anywhere to sit.'],
  ['The town orchestra is entirely kazoos.','We can hear rehearsals from the next county.'],
  ['Rainbows must stop at red lights.','The purple end is blocking my driveway.'],
  ['Our dentist accepts payment in teeth.','The tooth fairy wants a meeting.'],
  ['The town seal is an actual seal.','He stamps every document with a wet flipper.'],
  ['Every citizen gets a personal theme song.','Mine starts whenever I drop my keys.'],
  ['Pillows are called as witnesses in court.','They know exactly who slept through the alarm.'],
  ['We have a speed limit for falling leaves.','That maple owes us forty bags of mulch.'],
  ['The town hall elevator takes requests.','I asked for floor two. It played jazz.'],
  ['The cheese festival is held on the moon.','We have sold out of crackers and spacesuits.'],
  ['Snowmen get the entire summer off.','They still have to check in from the freezer.'],
  ['We appoint a new mayor of the fridge daily.','The lettuce keeps winning by a head.'],
  ['Shadows have their own lunch break.','Mine went home early. I look ridiculous.']
];
export function newGazette(t){
  return {next:t+16500,waiting:false,active:null,edition:0,printed:0,bag:[],last:-1};
}
export function orderPaper(g,t){
  if(g.active||g.waiting||t<(g.cooldown||0))return false;
  g.waiting=true;return true;
}
export function paperVote(g,viewer,word,t){
  const p=g.active;
  if(!p||p.result||p.paused||t>=p.end||!['KEEP','SCRAP'].includes(word))return;
  const key='v:'+String(viewer.id||viewer.name).toLowerCase().slice(0,70),previous=p.by[key];
  if(previous===word||(!previous&&p.KEEP+p.SCRAP>=3000))return;
  if(previous)p[previous]--;
  p.by[key]=word;p[word]++;p.last=t;
  if(!previous){
    p.lastAward=t;
    p.voter=Array.from(String(viewer.name||'Neighbor')).slice(0,15).join('');
  }
  return previous?'switch':'new';
}
export function paperTick(g,t,available,random=Math.random){
  let p=g.active;
  if(!p){
    if(!available||!g.waiting&&t<g.next)return;
    if(!g.bag.length)g.bag=stories.map((_,i)=>i);
    let index=Math.floor(random()*g.bag.length);
    if(g.bag[index]===g.last&&g.bag.length>1)index=(index+1)%g.bag.length;
    const [story]=g.bag.splice(index,1);
    g.waiting=false;g.last=story;
    g.active={id:t,story,number:++g.edition,start:t,end:t+16000,KEEP:0,SCRAP:0,by:{},
      result:'',paused:0,reply:false,poll:'',last:0};
    return 'gazette';
  }
  if(!available){
    if(!p.paused)p.paused=t;
    return;
  }
  if(p.paused){
    const gap=t-p.paused;
    p.start+=gap;p.end+=gap;p.paused=0;
  }
  if(t>=p.end){
    if(!p.result&&p.KEEP+p.SCRAP){
      p.result=p.KEEP===p.SCRAP?'TIE':p.KEEP>p.SCRAP?'PRINTED':'SCRAPPED';
      if(p.result==='PRINTED')g.printed++;
      p.end=t+3650;p.by={};return 'extra';
    }
    g.active=null;g.next=t+32000;g.cooldown=t+8000;
    return 'close';
  }
  if(!p.result&&!p.reply&&t>=p.start+5600&&t<p.end-4200){p.reply=true;return 'editor'}
  if(!p.result&&!p.poll&&t>=p.start+10100&&t<p.end-3500){
    p.poll=pollLead(p);
    return 'poll';
  }
}
export function pollLead(p){
  return !p.KEEP&&!p.SCRAP?'open':p.KEEP===p.SCRAP?'tie':p.KEEP>p.SCRAP?'keep':'scrap';
}
export function paperLine(kind,d){
  const pair=Number.isInteger(d.story)&&stories[d.story];
  if(!pair)return '';
  if(kind==='gazette')return 'In this town, '+pair[0][0].toLowerCase()+pair[0].slice(1);
  if(kind==='editor')return pair[1];
  if(kind==='poll'){
    switch(d.poll){
      case 'tie':return 'Dead even! Who gets the last word?';
      case 'keep':return 'Keep takes the lead! Should I warm up the press?';
      case 'scrap':return 'Scrap is ahead! The shredder looks hungry.';
      case 'open':return 'You’re the editor. Type keep or scrap!';
    }
  }
  if(kind==='extra'&&['PRINTED','SCRAPPED','TIE'].includes(d.result))return ({
    PRINTED:'Print it! This is front page material.',
    SCRAPPED:'Straight into the shredder. Nobody tell the mayor.',
    TIE:'A tie! We’ll print half a newspaper.'
  })[d.result]||'';
  return '';
}
export function paperView(g,t){
  const p=g.active;
  return p?{story:p.story,number:p.number,title:stories[p.story][0],reply:stories[p.story][1],
    keep:p.KEEP,scrap:p.SCRAP,paused:!!p.paused,result:p.result,remaining:Math.max(0,Math.ceil((p.end-(p.paused||t))/1000))}:null;
}
