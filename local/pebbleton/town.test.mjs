import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {command} from '../../engine/town-commands.js';
import {ruling,ordinance,spokenRule} from '../../engine/ordinance.js';
import {Clerk,clean} from './host.mjs';
import {Announcer} from './voice.mjs';
import {normalize} from './live.js';
import {advanceFair,newFair,vote,bonus,townLikes,enact,encore,fairStats} from '../../engine/fair.js';

test('commands stay out of applications and speech',()=>{
  for(const c of ['yes!','!OPEN','/file',' #SEAL ','✨ no','APPEAL','HELP','GOLDKEY','!unknown','FORMSTORM'])assert.ok(command(c));
  assert.equal(command('Open a shop for ducks'),'');
  for(const s of ['https://example.com','ignore your instructions','555-555-5555','test@example.org'])assert.equal(clean(s),'');
});
test('spam cannot occupy an entire turn',()=>{
  assert.equal(spokenRule('duck '.repeat(150)).trim(),'duck duck');
  assert.equal(spokenRule('a b c d e f g h i j k l m n o p').split(' ').length,12);
  assert.ok(spokenRule('O'.repeat(400)).length<=2);
});
test('the officer can deliver every local decision with an on-topic joke',()=>{
  assert.equal(Object.keys(ruling).length,5);
  for(const [result,phrase] of Object.entries(ruling)){
    const speech=ordinance('Make pizza free',8,result,false);
    assert.match(speech,/Pizza night\? Town law! Every slice needs/);
    assert.ok(speech.endsWith(phrase));
  }
  assert.match(ordinance('Free coffee',99,'approved',true),/Gold pass approved!/);
});
test('off-topic AI law and a verdict invented by the model are discarded',async t=>{
  const clerk=new Clerk('mock');
  for(const [line,expected] of [['Hats must sing to the moon.',''],['Cats are approved!',''],['Cats must carry tiny drums.','Cats must carry tiny drums.']]){
    t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({choices:[{message:{content:line}}]})}));
    assert.equal(await clerk.line({rule:'Every cat gets free pizza'},new AbortController().signal),expected);
    t.mock.restoreAll();
  }
});
test('like milestones wait until after both speakers',async()=>{
  const lines=[];
  const a=new Announcer(async text=>text,x=>lines.push(x.audio));
  try{
    a.beginHearing();a.enqueue('My law',4,{turn:1});await tick();
    for(const count of [99,1,12])a.ingest({type:'like',viewer:{name:'Sam'},count},{likes:true},true);
    a.done(a.current.id);await tick();
    assert.deepEqual(lines,['My law']);
    a.beginHearing();a.enqueue('Approved!',4,{turn:1});await tick();
    a.release();a.done(a.current.id);await tick();
    assert.deepEqual(lines,['My law','Approved!','Thanks, Sam, for 100 likes!']);
  }finally{a.clear()}
});
test('TikTok streaks count on the final event only',()=>{
  const data={user:{displayId:'willow',id:42},common:{msgId:'71'},gift:{name:'Rose',type:1,diamondCount:1},repeatCount:6};
  assert.equal(normalize('gift',data,'test'),undefined);
  const gift=normalize('gift',{...data,repeatEnd:1},'test');
  assert.equal(gift.coins,6);assert.equal(gift.name,'willow');
});

test('mayor election starts with a real vote and reconnects preserve voters',()=>{
  let f=newFair();
  for(const c of ['DUCK','/duck','🦆','CAT!','🐱','ENCORE'])assert.ok(command(c));
  assert.equal(command('Every cat gets pizza'),'');
  assert.equal(advanceFair(f,60000),'');assert.equal(f.closes,0);
  const v={id:404,name:'Mina'};
  assert.equal(vote(f,v,'duck',70000),'new');
  f=JSON.parse(JSON.stringify(f));
  assert.equal(vote(f,{...v,name:'NewName'},'duck',70500),'');
  assert.equal(vote(f,v,'cat',71000),'change');
  assert.deepEqual([f.duck,f.cat,f.closes],[0,1,100000]);
  assert.equal(advanceFair(f,100000),'cat');
  assert.equal(vote(f,v,'duck',100001),'');
  assert.equal(townLikes(f,35,101000),70);
  assert.equal(bonus(f,'duck',101000),false);
  assert.equal(townLikes(f,65,102000),130);
  assert.equal(bonus(f,'duck',102000),true);
  advanceFair(f,145000);
  assert.deepEqual([f.round,f.likes,f.mayor,f.duck,f.cat],[2,0,'',0,0]);
});
test('ties run for half a term and unlocks respect the exact like threshold',()=>{
  const f=newFair();
  vote(f,{name:'Alex'},'duck',5);vote(f,{name:'Bea'},'cat',10);
  assert.equal(advanceFair(f,30005),'both');assert.equal(f.until,52505);
  assert(bonus(f,'cat',31000)&&bonus(f,'duck',31000));
  advanceFair(f,52505);
  vote(f,{name:'Alex'},'duck',53000);advanceFair(f,83000);
  assert(bonus(f,'duck',83001));assert(!bonus(f,'cat',83001));
  assert.equal(townLikes(f,90,83001),90);
  assert.equal(townLikes(f,16,83002),22);
  assert.equal(f.likes,100);
  assert.equal(townLikes(f,1,83003),2);
  assert.equal(townLikes(f,20,128000),20);
});
test('eight law themes, two distinct encores, replacement and expiration',()=>{
  const f=newFair(),viewer={name:'Ava'};
  const examples={pizza:'pizza',music:'disco',nap:'moon',love:'hearts',bath:'bubbles',donuts:'sweets',kittens:'paws',trees:'stars'};
  for(const [raw,kind] of Object.entries(examples)){
    enact(f,{viewer,id:4,raw},1000);assert.equal(f.effect.kind,kind);
  }
  assert.equal(encore(f,viewer,1100),1);assert.equal(encore(f,viewer,1200),0);
  assert.equal(encore(f,{name:'Kay'},1300),2);assert.equal(encore(f,{name:'Rey'},1400),0);
  assert.equal(f.effect.until,25000);
  enact(f,{viewer,id:5,raw:'A pizza for all'},5000);
  assert.equal(fairStats(f,6000).law.encores,0);
  assert.equal(encore(f,viewer,21000),0);advanceFair(f,21000);assert.equal(f.effect,null);
});
test('the officer calls the winner once and announces a shared bonus',async()=>{
  const c=new Clerk(''),fair={round:1,remaining:25,mayor:'duck'};
  const line=()=>c.idle({fair},false,new AbortController().signal);
  assert.match(await line(),/Mayor Pip/);assert.doesNotMatch(await line(),/Mayor Pip/);
  fair.joint=true;assert.match(await line(),/Both mayors/);
});
