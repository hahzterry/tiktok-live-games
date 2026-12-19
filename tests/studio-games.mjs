// Walk the whole library in order with a fake public room. No TikTok or AI calls.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {start} from '../local/studio/serve.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
class FakeRoom {
  status='Local';handle='';serial=0;starts=0;
  constructor(accept){this.accept=accept}
  start(name){this.handle=name;this.status='Live';this.starts++}
  stop(){this.handle='';this.status='Local'}
  emit(type,name,values={}){this.accept({type,name,id:'msg'+(++this.serial),user:name,...values})}
}
const app=await start({port:18981,connector:FakeRoom});
const browser=await chromium.launch();
const problems=[];
const log=(g,e)=>{const s=g+': '+String(e).slice(0,200);problems.push(s);console.log(s)};
let g='studio';
try{
  const ctx=await browser.newContext({viewport:{width:1360,height:910}});
  const p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror',err=>log(g,err));
  p.on('console',msg=>{if(msg.type()==='error')log(g,msg.text())});
  p.on('response',r=>{if(r.status()>=400)log(g,r.url())});
  await p.goto(app.base);
  const ready=slug=>p.waitForFunction(id=>{
    const view=document.querySelector('#stage').contentWindow;
    return window.__tlPanel?.bridgeReady() && view.__tiklive?.gameId===id && !!view.crowdGoal;
  },slug);
  await ready('001-team-clash');
  await p.fill('#channel','https://www.tiktok.com/@example.live/live');
  await p.click('#connect');
  await p.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('@example.live'));
  await p.waitForFunction(()=>document.querySelector('#stage').contentWindow.location.search.includes('studioRoom=live-example.live'));
  assert.equal(app.live.handle,'example.live');
  const games=await p.evaluate(()=>window.TL_CATALOGUE);
  let count=0;
  for(const {slug,num} of games){
    if(process.argv[2] && !process.argv.slice(2).includes(String(num)))continue;
    g=slug;
    try{
      // Selecting the running game again would reload it. A readiness check
      // could then see the outgoing document during the switch.
      if(await p.evaluate(id=>window.__tlPanel.current()?.slug!==id,slug)){
        await p.evaluate(id=>window.__tlPanel.loadGame(id),slug);
        await p.click('#confirmButton');
      }
      await ready(slug);
      const state=()=>p.evaluate(()=>JSON.stringify(document.querySelector('#stage').contentWindow.__tiklive.state()));
      const before=await state();
      const words=await p.evaluate(id=>window.showGuide(id).words,num);
      const commands=num===8 || num===10 ? ['🇧🇷','Japan','Brazil'] : Array(3).fill(words[0]);
      ['Hazel','Nova','Indigo'].forEach((name,i)=>app.live.emit('comment',name,{message:commands[i]}));
      for(const type of ['join','like','gift','follow','share'])app.live.emit(type,'Kai',{amount:100,coins:19,giftName:'Rose'});
      await p.waitForFunction(()=>{
        const frame=document.querySelector('#stage').contentWindow;
        return frame.__tiklive.events.some(e=>e.type==='share'&&e.viewer.name==='Kai');
      });
      const result=await p.evaluate(()=>{
        const w=document.querySelector('#stage').contentWindow;
        const {rally,balanced,doubleSuction,nitro,bloomMultiplier,doubleStamps,frosted,parade,relayActive}=w.__tiklive.state();
        return {events:w.__tiklive.events.map(e=>e.type),power:w.crowdGoal.state(),rally,balanced,doubleSuction,nitro,bloomMultiplier,
          doubleStamps,frosted,parade,relayActive};
      });
      for(const type of ['join','comment','like','gift','follow','share'])assert.ok(result.events.includes(type),type);
      if(num===1)assert.ok(result.rally.A.until>Date.now());
      else assert.equal(result.power.bursts,1);
      if(num===3)assert.ok(result.balanced);
      if(num===4)assert.ok(result.doubleSuction);
      if(num===5)assert.ok(result.nitro);
      if(num===6)assert.ok(result.doubleStamps);
      if(num===7)assert.ok(result.frosted);
      if(num===8)assert.ok(result.parade);
      if(num===9)assert.ok(result.bloomMultiplier>=1.3);
      if(num===10)assert.ok(result.relayActive);
      if(num===2) {
        await p.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.state().jackpot.active);
        for(const name of ['Jay','Jay','Pia','Sage'])app.live.emit('comment',name,{message:'KEY'});
        await p.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.state().jackpot.opened===1);
      }
      const seq=JSON.parse(fs.readFileSync(new URL('../tests/sequences/'+slug+'.json',import.meta.url)));
      for(const step of seq.slice(0,5)) {
        const e=step.event||step;
        app.live.emit(e.type,e.viewer.name,{amount:e.count,coins:e.coins,message:e.text});
      }
      await p.waitForTimeout(350);
      if(before===await state())throw Error('No game state response');
      count++;
      if(num%10===0||num===122)console.log('Checked through',slug);
    }catch(e){log(g,e)}
  }
  assert.equal(app.live.starts,1);
  console.log('Passed',count,'of',process.argv.length>2?process.argv.length-2:games.length,'games. Issues:',problems.length);
  assert.deepEqual(problems,[]);
}finally{await browser.close();app.close()}
