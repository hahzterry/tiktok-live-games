export const ruling={approved:'Approved!',visitor:'Thirty second pass!',hold:'Back in line!',denied:'Denied!',jail:'Town jail!'};
const props=['tiny top hats','matching roller skates','a pocket orchestra','emergency pancakes','a bedtime curfew','polka dot capes','a gold kazoo','a library card','mandatory nap breaks','an emotional support duck','velvet slippers','a spare mustache','a pastry permit','a bicycle bell','a signed apology','a parade license','a glitter inspection','a miniature helmet','a cheese passport','an umbrella escort','purple rain boots','official pudding rations','a backup banana','a brass trumpet','a tiny bow tie','a weekly talent show','a waffle tax','a ceremonial bucket','scented stationery','a bubble bath','a crown of daisies','a complimentary baguette'];
const topics=[
 [/pizza|cheese|crust/i,'Pizza night','every slice'],[/dog|puppy|woof/i,'Puppy business','every dog'],[/cat|kitten|meow/i,'Cat business','every cat'],
 [/money|million|rich|dollar|coins?|cash/i,'Big money','every coin'],[/school|homework|exam/i,'Homework again','every pencil'],
 [/sleep|bed|nap/i,'Nap time','every pillow'],[/duck|goose|geese/i,'Pond politics','every duck'],
 [/coffee|latte/i,'Coffee emergency','every mug'],[/crown|king|mayor/i,'Royal ambitions','every mayor'],
 [/dance|music|sing/i,'Concert time','every singer'],[/hurry|urgent|please|plz/i,'In a rush','every speedster'],
 [/love|crush|marry/i,'Romance paperwork','every love letter'],[/\?{2,}/,'Question parade','every question mark']
];
export function spokenRule(raw){
 const words=String(raw||'').replace(/(.)\1{3,}/giu,'$1$1').replace(/([!?.;,])\1+/g,'$1').trim().split(/\s+/);
 const out=[];for(const w of words){
   if(out.length>=12)break;
   if(out.length>=2&&out.slice(-2).every(x=>x.toLowerCase()===w.toLowerCase()))continue;
   out.push(Array.from(w).slice(0,19).join(''));
 }
 return out.join(' ').slice(0,88);
}
export function ordinance(raw,id,result,gold,custom=''){
 const text=spokenRule(raw);
 let pair=topics.find(p=>new RegExp('\\b(?:'+p[0].source+')(?:es|s)?\\b','i').test(text));
 if(!pair&&/[?]/.test(text)&&!/\p{L}/u.test(text))pair=topics.at(-1);
 const key=text.match(/[\p{L}\p{N}]{3,}/gu)?.find(w=>!/^(this|everyone|town|have|the|are|you|should|must|rule|need|will|can|except|and|all|every|gets|that|become|not|for|but|with|your|get)$/i.test(w))?.slice(0,16);
 const echo=pair?.[1]||(key?key[0].toUpperCase()+key.slice(1)+' talk':'Quite the proposal');
 const law=custom||((pair?.[2]||'every '+(key||'town')+' permit')+' needs '+props[(id*17+text.length)%props.length]);
 return echo+'? Town law! '+law[0].toUpperCase()+law.slice(1).replace(/[.,?! ]+$/,'')+'. '+(gold?'Gold pass approved!':ruling[result]);
}
