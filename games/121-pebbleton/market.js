// Wall-clock games with serializable state for a second stage taking over.
export const pads=['RED','BLUE','GREEN'];
export const festivalWords=['CUPS','BAKE','STIR','BERRY','CHOCO',...pads];
export function market(t){return {active:null,waiting:'',next:t+64000,cooldown:0,round:0,won:0}}
export function request(m,word,t){
 if(!['CUPS','BAKE'].includes(word)||m.active||m.waiting||t<m.cooldown)return false;
 m.waiting=word;return true;
}
export function openMarket(m,t,random=Math.random){
 const game=m.waiting||(m.round%2?'BAKE':'CUPS');
 m.waiting='';m.round++;
 const cups=game==='CUPS',origin=Math.floor(random()*3),swaps=[];
 let pos=origin;
 for(let i=0;i<4;i++){
   let a=[0,1,2][Math.floor(random()*3)];
   if(i===0||i===3)a=pos;
   const b=(a+1+Math.floor(random()*2))%3;
   swaps.push([a,b]);pos=pos===a?b:pos===b?a:pos;
 }
 const open=cups?t+9000:t;
 return m.active={id:t,start:t,game,origin,swaps,answer:pos,open,end:open+(cups?12500:18500),closed:false,
  cue:false,bowl:0,bonus:0,likes:0,players:0,counts:[0,0,0],votes:{},last:'',lastAt:0,first:'',winners:0};
}
export function stepOf(g,t){
 if(g.closed)return 'result';
 if(g.game==='BAKE')return 'mix';
 return t<g.start+3800?'show':t<g.open?'shuffle':'pick';
}
export function participate(g,viewer,word,t){
 if(!g||g.closed||t<g.open||t>=g.end)return false;
 const cups=g.game==='CUPS',i=(cups?pads:['BERRY','CHOCO']).indexOf(word);
 if(i<0&&(cups||word!=='STIR'))return false;
 if(word==='STIR'&&g.bowl>=6)return false;
 const key='@'+String(viewer.id||viewer.name).toLowerCase().slice(0,72);
 let v=g.votes[key];
 if(!v){
   if(g.players>=2000)return false;
   g.players++;
   v=g.votes[key]={name:String(viewer.name||'Neighbor').slice(0,32),pick:-1,stir:0,time:0};
 }
 if(i===-1){
   if(v.stir&&t-v.stir<1200)return false;
   v.stir=t;g.bowl++;
 }else{
   if(i===v.pick)return false;
   if(v.pick>=0)g.counts[v.pick]--;
   v.pick=i;g.counts[i]++;v.time=t;
 }
 g.lastAt=t;g.last=Array.from(v.name).slice(0,14).join('')+(i===-1?' stirred!':' chose '+word);
 return true;
}
export function whisk(g,n){
 if(!g||g.closed||g.game!=='BAKE')return;
 g.likes+=Math.max(0,n);
 const earned=Math.min(3,Math.floor(g.likes/20));
 g.bowl=Math.min(6,g.bowl+earned-g.bonus);g.bonus=earned;
}
export function tick(m,t,award){
 const g=m.active;
 if(!g)return;
 const cups=g.game==='CUPS';
 if(t>=g.end){
   if(g.closed){
     m.active=null;m.cooldown=t+9000;m.next=t+72000;
     return 'return';
   }
   g.closed=true;g.end=t+5200;
   if(!cups)g.flavor=g.counts[0]===g.counts[1]?'Swirl':g.counts[0]>g.counts[1]?'Berry':'Chocolate';
   const votes=Object.values(g.votes);
   const fastest=cups?votes.filter(v=>v.pick===g.answer).sort((a,b)=>a.time-b.time)[0]:null;
   g.first=fastest?.name||'';
   for(const v of votes){
     const hit=cups?v.pick===g.answer:g.bowl>=6;
     if(hit)g.winners++;
     award(v.name,hit?(v===fastest?15:10):2);
   }
   if(g.winners)m.won++;
   g.votes={};
   return 'result';
 }
 if(!g.cue&&t>=g.open+(cups?0:9300)&&g.end-t>4200){g.cue=true;return 'action'}
 if(cups&&g.cue&&!g.final&&g.end-t<6000&&g.end-t>4000){g.final=true;return 'last'}
}
export function view(m,t){
 const g=m.active;if(!g)return null;
 return {game:g.game,stage:stepOf(g,t),players:g.players,counts:g.counts.slice(),bowl:g.bowl,remaining:Math.max(0,Math.ceil((g.end-t)/1000)),
  answer:g.closed&&g.game==='CUPS'?pads[g.answer]:'',first:g.first,winners:g.winners,flavor:g.flavor};
}
export function marketLine(cue,d){
 const cups=d.game==='CUPS';
 if(!cups&&d.game!=='BAKE')return '';
 if(cue==='last')return d.players?'Last guesses! You can still switch colors.':'Take a guess! Red, blue, or green?';
 if(cue==='start')return cups?'Follow the little star. Watch where its cup goes!':'Cake emergency! Type stir six times together to save our sponge.';
 if(cue==='action')return cups?'Which spot has the star? Red, blue or green?':d.bowl===6?
   'The batter is ready! Type berry or choco for frosting.':'Keep stirring! A few more turns and we can bake.';
 if(cue!=='result')return '';
 if(cups){
   if(!pads.includes(d.answer))return '';
   return d.answer[0]+d.answer.slice(1).toLowerCase()+' had the star! '+(d.first?'Fastest eyes in town belong to '+d.first+'!':'The little rascal slipped past us!');
 }
 return d.bowl===6&&['Berry','Chocolate','Swirl'].includes(d.flavor)?
   d.flavor+' cake! Somebody guard it from the mayor.':'We made soup. I’m going to need a smaller spoon.';
}
export function locationAt(g,t){
 const order=[0,1,2],step=Math.max(0,Math.min(4,(t-g.start-3800)/1300));
 for(let i=0;i<Math.floor(step);i++){
   const [a,b]=g.swaps[i];[order[a],order[b]]=[order[b],order[a]];
 }
 return {order,pair:g.swaps[Math.floor(step)],u:step%1};
}
