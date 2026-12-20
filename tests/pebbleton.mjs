// Actual Studio and OBS browser-source protocol, no TikTok connection or API credits.
import assert from 'node:assert/strict';
import {start} from '../local/studio/serve.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
class Fake{
  handle='';status='Local';
  start(name){this.handle=name;this.status='Live'}
  stop(){this.handle='';this.status='Local'}
}
const wav=Buffer.alloc(16044);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);
wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
const requests=[],clips=[],errors=[];
const original=global.fetch;
global.fetch=async (url,req)=>{
  if(String(url).startsWith('http://127.0.0.1'))return original(url,req);
  const body=JSON.parse(req.body);
  if(url==='https://openrouter.ai/api/v1/chat/completions'){
    const [role,text]=body.messages;
    const {rule,pitch}=JSON.parse(text.content);
    requests.push({rule,pitch,role:role.content});
    const content=pitch?'Every pizza must fold its umbrella indoors.':'A pizza umbrella gives protection from the rain!';
    return Response.json({choices:[{message:{content}}]});
  }
  if(url==='https://tts.us.assemblyai.com/v1/speech'){clips.push(body);return new Response(wav)}
  throw Error('Unexpected URL');
};
const app=await start({port:18931,connector:Fake,townServices:{keys:async()=>['mock','mock']}});
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
try{
  const page=async url=>{
    const p=await b.newPage({viewport:{width:1450,height:900}});p.setDefaultTimeout(14000);
    p.on('pageerror',e=>errors.push(e.message));await p.goto(app.base+url);return p;
  };
  const panel=await page('/#121-pebbleton');
  await panel.waitForSelector('#cast:enabled');
  const stage=await page('/play');
  const ready=()=>stage.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive?.gameId==='121-pebbleton');
  await ready();
  const frame=()=>stage.frames().find(x=>x.url().includes('121-pebbleton'));
  const shot=label=>frame().waitForFunction(s=>__tiklive.state().shot===s,label);
  const state=()=>frame().evaluate(()=>__tiklive.state());
  const sample=(name,text,type='comment')=>panel.evaluate(e=>gameStudio.sample(e),{type,viewer:{name},text,count:100,coins:550});
  assert.equal(clips.length,0);
  await frame().evaluate(()=>{
    window.aired=[];
    addEventListener('message',({data:m})=>{
      if(m?.townHost===1&&m.type==='speech')window.aired.push({line:m.data.line,speed:m.data.speed,kind:m.data.kind});
    });
  });
  assert.equal(await panel.locator('#voiceRate').inputValue(),'1.3');
  await panel.fill('#voiceRate','1.40');
  await panel.click('#cast');
  await panel.waitForFunction(()=>document.querySelector('#castStatus').textContent.includes('Ready'));
  await sample('Mango','Every pizza gets an umbrella');
  await shot('advocate');
  for(const [name,text] of [['A','YES'],['B','YES'],['B','NO'],['C','YES'],['D','YES']])await sample(name,text);
  await frame().waitForFunction(()=>__tiklive.state().yes===3&&__tiklive.state().no===1);
  assert.equal((await state()).queue,0);
  await sample('B','YES!');
  await shot('officer');
  await shot('seal');await frame().waitForFunction(()=>__tiklive.state().phase==='stamp');
  assert.equal((await state()).jury,true);assert.equal((await state()).lastVerdict,'approved');
  assert.equal(requests.length,2);assert.ok(requests[1].pitch.includes('protection'));
  assert.ok(requests[0].role.includes('advocate'));assert.ok(requests[1].role.includes('Officer Stamps'));
  assert.match(clips[0].text,/Mango says, Every pizza gets an umbrella/);
  assert.match(clips[0].voice_id,/^aai-(eve|buford|george)$/);
  assert.deepEqual(clips.slice(1).map(c=>c.voice_id),['aai-audrey','aai-kyla']);
  assert.match(clips[2].text,/Unanimous!.*fold its umbrella indoors.*Approved!/);
  await panel.check('#steady');await shot('square');
  await panel.click('#caseDemo');
  const caseWait=fn=>frame().waitForFunction(fn,null,{timeout:26000});
  await caseWait(()=>__tiklive.state().phase==='mystery');
  assert.equal((await state()).mystery.answer,0);
  assert.equal((await state()).mystery.clearItem,'');
  await sample('Dot','MYSTERY');
  await sample('Jude','1');await sample('Jude','2');
  await sample('Luna','All ducks get a library card');
  await sample('Kai','', 'gift');
  await caseWait(()=>__tiklive.state().mystery?.clearItem);
  const paused=await state(),m=paused.mystery;
  assert.deepEqual(m.counts,[0,1,0]);assert.ok(m.fast);
  assert.deepEqual(paused.queueNames,['Kai','Luna']);assert.equal(paused.current,null);
  const n=m.suspects.findIndex(v=>v.hat!==m.clearHat&&v.item!==m.clearItem)+1;
  await sample('Jude',String(n));await sample('Sky',String(n));
  await caseWait(()=>__tiklive.state().mystery?.closed);
  const solved=await state();
  assert.equal(solved.mystery.first,'Jude');assert.equal(solved.mystery.answer,n);
  assert.equal(solved.fanXP.Jude.xp,15);assert.equal(solved.fanXP.Sky.xp,10);
  assert.equal(solved.hazardInMs,paused.hazardInMs);
  assert.equal(requests.length,2);
  await caseWait(()=>__tiklive.state().current==='Kai');
  // Gift thanks can be synthesized during the mystery but can only air after it.
  const first=await frame().evaluate(()=>window.aired[0]);
  assert.equal(first.kind,'guest');
  const aired=await frame().evaluate(()=>window.aired.slice(1,7));
  assert.deepEqual(aired.map(a=>a.kind),['read','verdict','caseStart','evidence','lastCall','solved']);
  assert.ok(aired.every(a=>a.speed>=1.4&&a.speed<=1.6));
  assert.deepEqual(aired.slice(2).map(a=>clips.find(c=>c.text===a.line)?.voice_id),['aai-audrey','aai-kyla','aai-audrey','aai-kyla']);
  assert.ok(aired[2].line.includes(m.clearHat));assert.ok(aired[3].line.includes(m.clearItem));
  assert.ok(aired[4].line.includes('Last call'));assert.ok(aired[5].line.includes('Jude'));
  await sample('Dot','MYSTERY');
  assert.equal((await state()).caseQueued,false);assert.equal((await state()).caseWins,1);
  console.log('PASS Night Watch ballots, speech, cooldown, frozen timers and priority queue.');
  for(const name of ['Robin','Robin','June','Ali'])await sample(name,'WAVE');
  await frame().waitForFunction(()=>__tiklive.state().parade?.won);
  assert.equal((await state()).parade.count,3);
  assert.equal((await state()).parade.tier,3);
  await frame().waitForFunction(()=>__tiklive.state().phase==='read');
  assert.equal((await state()).shot,'square');assert.equal((await state()).currentGold,true);
  await frame().evaluate(()=>TikLive.audio.setMuted(true));
  await panel.waitForFunction(()=>document.querySelector('#castStatus').textContent.includes('Muted'));
  await panel.fill('#channel','sample.live');await panel.click('#connect');
  await panel.waitForFunction(()=>document.querySelector('#cast').getAttribute('aria-pressed')==='false');
  await stage.waitForFunction(()=>document.querySelector('#stage').contentWindow.location.search.includes('live-sample.live'));
  await ready();assert.equal((await state()).parade,null);
  console.log('PASS both agents, voting, camera changes, mute, channel reset, WAVE and gold priority.');
  await stage.close();await panel.close();

  const solo=await b.newPage({viewport:{width:390,height:844}});
  solo.setDefaultTimeout(15000);solo.on('pageerror',e=>errors.push(e.message));
  await solo.goto(app.base+'/games/121-pebbleton/?fact=1');
  await solo.click('#keep');await solo.click('#scrap');
  await solo.evaluate(()=>{
    for(const name of ['A','B','B'])TikLive.emit({type:'comment',text:'KEEP',viewer:{name}});
  });
  assert.deepEqual(await solo.evaluate(()=>{
    const s=__tiklive.state();
    return [s.gazette.keep,s.gazette.scrap,s.fanXP.You.xp,s.queue];
  }),[2,1,3,0]);
  // One damaged clip followed by a six-second clip must recover without
  // a new click or a fixed five-second cut-off.
  const long=Buffer.alloc(96044);
  wav.copy(long,0,0,44);long.writeUInt32LE(long.length-8,4);long.writeUInt32LE(long.length-44,40);
  const played=await solo.evaluate(async audio=>{
    const player=createSpeaker();
    const play=audio=>new Promise(resolve=>player.play({kind:'host',speed:1,audio},(failed,locked)=>resolve([failed,locked])));
    return [await play('YmFk'),await play(audio)];
  },long.toString('base64'));
  assert.deepEqual(played,[[true,false],[false,false]]);
  await solo.waitForFunction(()=>__tiklive.state().gazette?.result==='PRINTED');
  assert.deepEqual(await solo.evaluate(()=>[__tiklive.state().printed,__tiklive.state().coffee]),[1,15]);
  console.log('PASS newspaper vote switches, XP, coffee, damaged audio recovery and long speech.');
  await solo.route('**/*.webp',route=>route.abort());
  await solo.goto(app.base+'/games/121-pebbleton/?clean=1');
  await solo.waitForFunction(()=>window.__tiklive?.gameId==='121-pebbleton');
  await solo.evaluate(()=>{
    const fire=(name,text)=>TikLive.emit({type:'comment',viewer:{name},text});
    fire('Luna','Every duck gets a library card');
    TikLive.emit({type:'like',viewer:{name:'Sam'},count:100});
  });
  await solo.waitForFunction(()=>__tiklive.state().parade&&__tiklive.state().shot==='advocate');
  await solo.evaluate(()=>{
    for(let i=0;i<3;i++)TikLive.emit({type:'comment',viewer:{id:i+21,name:'J'+i},text:'NO'});
  });
  await solo.waitForFunction(()=>__tiklive.state().phase==='stamp');
  assert.deepEqual(await solo.evaluate(()=>[__tiklive.state().lastVerdict,__tiklive.state().shot]),['visitor','seal']);
  await solo.emulateMedia({reducedMotion:'reduce'});
  await solo.waitForFunction(()=>__tiklive.state().shot==='square');
  const stress=await solo.evaluate(()=>{
    for(let i=0;i<85;i++)TikLive.emit({type:'gift',viewer:{name:'Gifter'+i},coins:200});
    for(let i=0;i<300;i++)TikLive.emit({type:'comment',text:'WAVE',viewer:{name:'Waver'+i}});
    const s=__tiklive.state();
    return [s.queue,s.gifts,s.parade.count];
  });
  assert.equal(stress[0],64);assert.equal(stress[1],85);assert.ok(stress[2]<=3);
  await solo.waitForFunction(()=>__tiklive.state().currentGold);
  console.log('PASS art fallback, accessible camera, visitor ruling, 100 likes, 85 gifts and 300 chat commands.');
  assert.deepEqual(errors,[]);
}finally{global.fetch=original;await b.close();app.close()}
