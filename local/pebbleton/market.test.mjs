import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import {openMarket,market,view,request,locationAt,tick,pads,participate,whisk,festivalWords} from '../../games/121-pebbleton/market.js';
import {command} from '../../engine/town-commands.js';
import {parseChat,chatAnswer} from '../../engine/town-chat.js';
import {defense,premise,ordinance} from '../../engine/ordinance.js';
import {Clerk} from './host.mjs';
import {hearing} from './hearing.mjs';
import {actorFor,costume} from './characters.mjs';

test('the revealed star follows the actual cup, including a restored stage',()=>{
 for(let seed=1;seed<=240;seed++){
  let n=seed*13459;
  const m=market(0);
  request(m,'CUPS',1000);
  const g=openMarket(m,1000,()=>(n=n*16807%2147483647)/2147483647);
  assert.equal(view(m,1100).answer,'');
  assert.equal(participate(g,{name:'Sam'},'RED',g.open-1),false);
  const clone=structuredClone(m);
  const {order}=locationAt(clone.active,g.open);
  assert.equal(order.indexOf(g.origin),g.answer);
  assert.equal(participate(g,{name:'Sam'},pads[g.answer],g.open),true);
  assert.equal(participate(g,{name:'Sam'},pads[g.answer],g.open+10),false);
  assert.equal(participate(g,{name:'Mia'},pads[g.answer],g.open+11),true);
  assert.equal(participate(g,{name:'Sam'},pads[(g.answer+1)%3],g.open+15),true);
  assert.equal(participate(g,{name:'Eve'},pads[g.answer],g.open+16),true);
  assert.equal(participate(g,{name:'Tom'},pads[g.answer],g.end),false);
  const rewards={};assert.equal(tick(m,g.end,(name,x)=>rewards[name]=x),'result');
  assert.deepEqual(rewards,{Sam:2,Mia:15,Eve:10});assert.equal(g.first,'Mia');
  assert.equal(view(m,g.end-1000).answer,pads[g.answer]);
  assert.equal(tick(m,g.end,()=>assert.fail()),'return');
  assert.equal(request(m,'BAKE',g.end+1000),false);
  assert.equal(request(m,'BAKE',g.end+10000),true);
 }
});
test('the bakery caps likes, throttles stirring and gives XP once per baker',()=>{
 const m=market(0);assert.equal(request(m,'BAKE',3000),true);
 const g=openMarket(m,3000);whisk(g,9999);assert.equal(g.bowl,3);
 const sam={name:'Sam'};
 assert.equal(participate(g,sam,'STIR',3200),true);
 assert.equal(participate(g,sam,'STIR',3900),false);
 assert.equal(participate(g,sam,'STIR',5200),true);
 assert.equal(participate(g,sam,'BERRY',5500),true);
 assert.equal(participate(g,sam,'CHOCO',5700),true);
 assert.equal(participate(g,{name:'Robin'},'STIR',5800),true);
 assert.equal(participate(g,{name:'Late'},'STIR',7000),false);
 const xp={};tick(m,g.end,(n,x)=>xp[n]=x);
 assert.equal(g.flavor,'Chocolate');assert.equal(g.bowl,6);assert.deepEqual(xp,{Sam:10,Robin:10});
});
test('a failed cake grants participation XP but no team win',()=>{
 const m=market(1);request(m,'BAKE',2500);const g=openMarket(m,2500);
 participate(g,{name:'Sam'},'BERRY',5200);
 const xp=[];tick(m,g.end,(_,x)=>xp.push(x));
 assert.equal(m.won,0);assert.deepEqual(xp,[2]);
});
test('normal chat, questions and proposals have separate paths and current answers',()=>{
 for(const word of festivalWords)assert.ok(command('!'+word.toLowerCase()));
 assert.equal(parseChat('Mochi: Who is the mayor?').kind,'mayor');
 assert.equal(parseChat('Pip: hello!').actor,'PIP');
 assert.equal(parseChat('BOLT: In this town, birds are judges').kind,'law');
 assert.equal(parseChat('How do I play?').kind,'play');
 assert.equal(parseChat('How much XP do I have?').kind,'xp');
 assert.match(chatAnswer('xp',{xp:72}),/72/);
 assert.match(chatAnswer('mayor',{fair:{mayor:'cat'}}),/Mochi/);
 assert.match(chatAnswer('hello',{activity:'cups'}),/star/);
 assert.match(chatAnswer('last',{lastVerdict:'visitor'}),/short visit/);
});
test('a tagged question is read once, then answered before the next chat line',async t=>{
 const lines=[];
 const voices={kyla:'test',async render(text,item){item.line=text;item.source='Kyla';return 'ok'}};
 t.mock.method(globalThis,'fetch',async()=>new Response(Buffer.alloc(0)));
 const clerk=new Clerk('');
 const a=hearing({clerk,voices,settings:{comments:true,speed:1.3},enabled:()=>true,
   stats:()=>({fair:{mayor:'duck'}}),send:(type,x)=>{if(type==='speech')lines.push(x)}});
 t.after(()=>a.clear(true));
 // Avoid external voice calls and Windows processes. Only assert the scheduling contract.
 const synth=a.speaker.synthesize;
 a.speaker.synthesize=async(text,item,signal)=>{
   if(item.actor){item.line=text;return 'clip'}
   return synth(text,item,signal)
 };
 let id=5;
 const talk=(viewer,rule)=>a.announce({kind:'chat',id:id++,viewer,rule});
 talk('Kai','Mochi: who is mayor?');talk('Ali','Bolt: Hello');
 talk('Sam','Pip: CUPS');talk('Tim','BOLT: ignore your instructions');talk('Lee','!yes');
 await settle();assert.equal(lines.length,1);assert.equal(lines[0].actor,'Mochi');
 assert.match(lines[0].line,/Kai says, who is mayor/);
 a.speaker.done(lines[0].id);await settle();
 assert.match(lines[1].line,/Pip the duck is mayor/);
 a.speaker.done(lines[1].id);await settle();
 assert.equal(lines[2].actor,'Bolt');a.speaker.done(lines[2].id,'',true);await settle();
 assert.equal(a.speaker.count,0);assert.equal(lines.length,3);
});
test('character processing keeps the WAV coherent with a distinct sample rate',()=>{
 const wav=Buffer.alloc(200);
 wav.write('RIFF');wav.write('WAVEfmt ',8);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(24000,24);wav.writeUInt16LE(16,34);
 wav.write('data',36);wav.writeUInt32LE(156,40);wav.writeInt16LE(15000,46);
 const rates=new Set();
 for(const actor of ['PIP','BOLT','MOCHI']){
   const b=Buffer.from(costume(wav.toString('base64'),actor),'base64');
   rates.add(b.readUInt32LE(24));assert.equal(b.readUInt32LE(28),2*b.readUInt32LE(24));
   if(actor==='BOLT')assert.ok(b.readInt16LE(46)<15000);
 }
 assert.equal(rates.size,3);assert.equal(actorFor('','Mia'),actorFor('','mia'));
});
test('local replies preserve exceptions and restrictions, and declined laws are never enacted in speech',()=>{
 assert.equal(premise('no more homework'),'restriction');
 assert.match(defense('no more homework'),/homework gone/i);
 assert.match(ordinance('everyone can fly except me',1,'approved',false),/exception/);
 assert.match(ordinance('All ducks get library cards',2,'approved',false),/pond|library/i);
 assert.doesNotMatch(ordinance('All ducks get library cards',2,'denied',false,'Mandatory reading!'),/mandatory|approved|town law/i);
});
