// These lines run on the stage as well as in the voice server. Each situation
// has a case for the proposal, a consequence and an objection.
export const ruling={approved:'Approved!',visitor:'Thirty second pass!',hold:'Back in line!',denied:'Denied!',jail:'Town jail!'};
const cases=[
 [/\b(ducks?|geese)\b.*\b(librar\w*|books?)\b/i,'Ducks could borrow books about migrating instead of asking directions.','Library books leave the pond in waterproof bags.','We still have twelve soggy library books.'],
 [/\b(pizza|slice\w*)\b.*\b(umbrella\w*|rain)\b/i,'An umbrella would save the pizza from soggy crust.','Fold the umbrellas before slicing the pizza.','The umbrellas keep poking holes in the pizza boxes.'],
 [/\b(ducks?|geese)\b.*\b(glasses|shades)\b/i,'The ducks could finally face the sunset without squinting.','Every duck gets a tiny lens cloth.','A duck in shades just walked into a lamp.'],
 [/\b(cat|cats|kitty|mochi|kitten)\b.*\b(mayor|king|president|queen)\b|\bmayor\b.*\bcats?\b/i,'A cat would finally get the mice into negotiations.','The cat can take office after the election.','The mice have asked for a recount.'],
 [/\b(duck|pip)\b.*\b(mayor|king|president)\b/i,'A duck would fix the potholes by calling them ponds.','Pip still needs to win the election.','The council cannot agree on a translator for quacks.'],
 [/\b(cheap|free|money|pay|cost)\b.*\bpizzas?\b|\bpizzas?\b.*\b(cheap|free|money|pay|cost)\b/i,'Free pizza means nobody has to skip lunch.','The bakery gets a lunch budget for those slices.','Who is paying the pizza chef?'],
 [/\b(homework|school|classes|exams?)\b/i,'Think of the extra time for field trips.','The teachers want this on the school calendar.','The teachers have requested a parent meeting.'],
 [/\b(sleep|bedtime|naps?|pajamas?|dreams?)\b/i,'A rested town makes fewer spelling mistakes before breakfast.','Someone still has to set the alarm.','Even the alarm clock fell asleep during the vote.'],
 [/\b(danc\w*|disco|sing\w*|music|songs?)\b/i,'The town band has been waiting for this moment.','Save room for a dance floor in the square.','The library downstairs just filed a noise complaint.'],
 [/\b(coffee|latte|espresso)\b/i,'The night shift could finally keep both eyes open.','The cafe gets a second espresso machine.','My hands already shake when I stamp things.'],
 [/\b(ducks?|goose|geese|pond)\b/i,'The pond committee has been quacking about this for weeks.','Send a copy to the pond committee.','The pond committee walked out in single file.'],
 [/\b(cats?|kittens?|mochi)\b/i,'The cats signed the petition with tiny paw prints.','Collect the paw prints before the ink dries.','The cats knocked my copy off the desk.'],
 [/\b(dogs?|pups?|puppies|puppy)\b/i,'Every tail at the park just started wagging.','Put a copy by the dog park gate.','The dogs ate the only signed copy.'],
 [/\b(pizzas?|cheese|bread|cakes?|donuts?|burgers?|cookies?|tacos?)\b/i,'The kitchen volunteers are already tying their aprons.','The kitchen gets one practice batch.','The kitchen is still cleaning up the last experiment.'],
 [/\b(money|rich|dollars?|gold|coins?)\b/i,'Think what the town could do with that budget.','Show the town treasurer your math first.','The town treasury contains one button.'],
 [/\b(love|marry|soulmates?|friends?|dating)\b/i,'Nobody should feel left out at the town picnic.','Everyone gets to choose for themselves.','The town cannot decide that for someone else.'],
 [/\b(party|parties|parade|visitors?)\b/i,'New neighbors would feel welcome on their first day.','Leave a path through the square for the parade.','The parade band needs a day off.']
];
export function spokenRule(raw,limit=12){
 const words=String(raw||'').replace(/(.)\1{3,}/giu,'$1$1').replace(/([!?.;,])\1+/g,'$1').trim().split(/\s+/);
 const out=[];for(const w of words){
   if(out.length>=limit)break;
   if(out.length>=2&&out.slice(-2).every(x=>x.toLowerCase()===w.toLowerCase()))continue;
   out.push(Array.from(w).slice(0,19).join(''));
 }
 return out.join(' ').slice(0,limit===12?88:120);
}
export function stripped(raw){
 return String(raw||'').trim().replace(/^(?:in th(?:is|e) town|this town)\b[\s,:-]*/i,'');
}
export function premise(raw){
 const rule=stripped(raw);
 if(/\b(except|apart from|unless|but me|only I)\b/i.test(rule))return 'exception';
 if(/\b(ban(?:ned)?|forbid\w*|never|nobody|no|not|cannot|can['’]t|don['’]t|stop|outlaw\w*|illegal|prohibit\w*|without)\b/i.test(rule))return 'restriction';
 return 'proposal';
}
export function subjects(raw){
 return [...new Set((stripped(raw).toLowerCase().match(/[\p{L}]{3,}/gu)||[]).map(w=>w.replace(/ies$/,'y').replace(/([^s])s$/,'$1').replace(/^(rain|snow|storm|wind|sleep)y$/,'$1'))
   .filter(w=>!/^(?:the|thi|that|town|all|every|everyone|everybody|must|should|need|get|got|have|ha|make|free|can|let|for|and|with|please|rule|law|wear|only|allowed|they|not|are|will|would|could|you|your|give|except|become|there|want|from|about|where|what|how|our|their|like|into|take|i'm|them|very|just|one|more|because|than|never|ban|illegal|who|here|say|put|any|out|off|keep|may|but|really|people|able|also|does|wants|too|day|everyday|need|always|why|really|much|new|now|being|shall|when|did|even|was|can|has|each|doesn|don|anything|some|too|anyone|best|right|still)$/.test(w)))];
}
function brief(rule){
 if(premise(rule)==='exception')return [null,'That exception gives one person a choice. Keep it in.','Write the exception in big letters this time.','One exception and everyone wants a special pass.'];
 if(premise(rule)==='restriction'){
   if(/homework/.test(rule.toLowerCase()))return [null,'With homework gone, evenings belong to the kids again.','Return those worksheets to the recycling bin.','The teachers want a substitute for homework first.'];
   return [null,'Try the restriction for one day and count the complaints.','Put up signs before anyone gets a warning.','That restriction would leave half the town in trouble.'];
 }
 return cases.find(row=>row[0].test(rule));
}
const appeals=['Let one street try it before the whole town does.','Give it a week. Even the skeptics can try it.','I volunteer to test this one myself.','Let the neighbors try it during the weekend fair.'];
export function defense(rule,id=0){
 return brief(rule)?.[1]||appeals[Math.abs(id)%appeals.length];
}
export function ordinance(raw,id,result,gold,custom=''){
 const rule=stripped(raw);
 const allowed=gold||result==='approved', subject=subjects(rule)[0];
 const lines=brief(rule);
 let note=allowed?(custom||lines?.[2]):lines?.[3];
 if(result==='hold')note='Bring a second signature and try again.';
 if(result==='visitor')note='Try a short visit before we change the rules.';
 if(result==='jail')note='The town guard would like a word about this one.';
 if(!note)note=subject&&/^[a-z]{3,17}$/.test(subject)?
   (allowed?'I’ll file this under “'+subject+'” for a one-week trial.':'The “'+subject+'” proposal needs a trial run first.'):
   (allowed?'We’ll try it for a week.':'I need a plan the whole town can follow.');
 return note.replace(/[.,! ]+$/,'').replace(/([^?])$/,'$1.')+' '+(gold?'Gold pass approved!':ruling[result]);
}
