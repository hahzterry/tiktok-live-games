// Plain, serializable state. Only the elected game window advances the clock.
export const raceLength=30000, termLength=45000;
const key=v=>'v:'+String(v.id||v.name).toLowerCase();
export function newFair(round=1){
  return {round,duck:0,cat:0,ballots:{},closes:0,mayor:'',until:0,
    cheer:0,lastTeam:'',supporter:'',effect:null,won:0,likes:0,unlocked:0};
}
export function advanceFair(f,t){
  if(f.until&&t>=f.until){
    Object.assign(f,newFair(f.round+1),{effect:f.effect});
  }
  if(f.effect&&f.effect.until<=t)f.effect=null;
  if(f.closes&&t>=f.closes&&!f.mayor){
    f.mayor=f.duck===f.cat?'both':f.duck>f.cat?'duck':'cat';
    f.won=t;
    f.until=t+(f.mayor==='both'?22500:termLength);
    f.closes=0;
    return f.mayor;
  }
  return '';
}
export function vote(f,viewer,choice,t){
  if(f.mayor||f.closes&&t>=f.closes||!['duck','cat'].includes(choice))return '';
  const id=key(viewer),was=f.ballots[id];
  if(was===choice)return '';
  if(was)f[was]--;
  f.ballots[id]=choice;f[choice]++;
  f.closes||=t+raceLength;
  f.cheer=t;f.lastTeam=choice;f.supporter=Array.from(viewer.name).slice(0,15).join('');
  return was?'change':'new';
}
export function bonus(f,team,t){
  return f.until>t&&(f.mayor===team||f.mayor==='both'||f.likes>=100);
}
// Only likes after the milestone get the newly unlocked coffee multiplier.
export function townLikes(f,count,t){
  if(!f.mayor||t>=f.until)return count;
  const double=bonus(f,'cat',t);
  if(f.mayor==='both'||f.likes>=100)return count*2;
  const remaining=100-f.likes;
  f.likes=Math.min(100,f.likes+count);
  if(f.likes===100)f.unlocked=t;
  return count+(double?count:Math.max(0,count-remaining));
}
const laws=[
 ['pizza','Pizza rain',/\b(pizza|pizzas|pepperoni|cheese|pasta|food|tacos?|lunch|bread|eat|burger[s]?)\b/i],
 ['disco','Street disco',/\b(sing|songs?|dance|dancing|music|dj|party|karaoke|rap|guitar|concert|disco|rock)\b/i],
 ['moon','Pajama night',/\b(sleep\w*|naps?|night|moon|bed|pillows?|dream\w*|pyjamas?|pajamas?|midnight|homework|school)\b/i],
 ['hearts','Heart parade',/\b(love\w*|hearts?|kiss\w*|crush|marry|hugs?|cute|friends?|kind\w*|valentine\w*)\b/i],
 ['bubbles','Bubble storm',/\b(water|sea|fish\w*|duck\w*|swim\w*|rain\w*|bubbles?|bath\w*|ocean|pool|shower)\b/i],
 ['sweets','Donut shower',/\b(donuts?|doughnuts?|sugar|cand\w*|ice\s*cream|cakes?|cookies?|sweet\w*|chocolate|pies?|breakfast)\b/i],
 ['paws','Paw parade',/\b(cats?|kittens?|dogs?|pupp\w*|pets?|meow|paws?|animals?|panda\w*)\b/i],
 ['stars','Shooting stars',/./]
];
export function enact(f,entry,t){
  const [kind,title]=laws.find(x=>x[2].test(entry.raw))||laws.at(-1);
  f.effect={kind,title,author:entry.viewer.name,rule:entry.rule||entry.raw,form:entry.id,since:t,until:t+16000,encores:0,by:{},boost:0};
}
export function encore(f,viewer,t){
  const e=f.effect,id=key(viewer);
  if(!e||t>=e.until||e.encores>=2||e.by[id])return 0;
  e.by[id]=true;e.encores++;e.until+=4000;e.boost=t;
  return e.encores;
}
const seconds=(until,t)=>Math.max(0,Math.ceil((until-t)/1000));
export function fairStats(f,t){
  const e=f.effect;
  return {round:f.round,duck:f.duck,cat:f.cat,mayor:f.mayor,likes:f.likes,joint:f.mayor==='both'||f.likes===100,remaining:seconds(f.until||f.closes,t),
    law:e&&e.until>t?{title:e.title,author:e.author,form:e.form,seconds:seconds(e.until,t),encores:e.encores}:null};
}
