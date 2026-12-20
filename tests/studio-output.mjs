import assert from 'node:assert/strict';
import {start} from '../local/studio/serve.mjs';
import {RoomConnection} from '../local/connector.mjs';
import {EventEmitter} from 'node:events';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
let connector;
class Room extends RoomConnection{
  constructor(ingest,onResume){
    super(class Fake extends EventEmitter{
      async connect(){connector=this}
      async disconnect(){}
    },ingest,onResume);
  }
}
const {base,close}=await start({port:18983,connector:Room});
const browser=await chromium.launch(),errors=[];
try{
  const ctx=await browser.newContext({viewport:{width:1440,height:960}});
  ctx.setDefaultTimeout(11000);
  ctx.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  });
  const panel=await ctx.newPage();
  const ready=slug=>panel.waitForFunction(s=>window.__tlPanel?.current()?.slug===s && window.__tlPanel.bridgeReady(),slug);
  const command=(cmd,payload)=>panel.evaluate(([k,v])=>window.__tlPanel.bridge(k,v),[cmd,payload]);
  const active=(page,name)=>page.waitForFunction(n=>document.querySelector('#stage').contentWindow.__tiklive?.events?.some(e=>e.viewer.name===n),name);
  await panel.goto(base);await ready('001-team-clash');
  await panel.fill('#guest','Ada');await panel.fill('#line','A GO');await panel.click('#try button[type=submit], #try .btn-accent');
  await active(panel,'Ada');
  await panel.click('#hold');await panel.click('#likes');
  await panel.waitForFunction(()=>document.querySelector('#routing').textContent.includes('waiting'));
  await panel.click('#hold');
  await panel.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.events.some(e=>e.count===100));
  const obs=await browser.newPage({viewport:{width:540,height:960}});
  obs.on('pageerror',e=>errors.push(e.message));
  await obs.goto(base+'/play');
  await panel.waitForSelector('#monitor:visible');
  await ready('001-team-clash');
  assert.equal(await panel.getAttribute('#stage','src'),'about:blank');
  await panel.fill('#guest','Rosie');await panel.click('#gift');await active(obs,'Rosie');
  await command('configSet',{values:{roundSeconds:65}});
  assert.equal((await command('configGet')).roundSeconds,65);
  assert.equal((await command('status')).gameId,'001-team-clash');
  await panel.click('#btnMute');
  await obs.waitForFunction(()=>document.querySelector('#stage').contentWindow.TikLive.audio.isMuted());
  await panel.waitForSelector('#btnMute[aria-pressed=true]');
  await panel.click('#btnMute');
  await obs.waitForFunction(()=>!document.querySelector('#stage').contentWindow.TikLive.audio.isMuted());
  console.log('PASS practice, hold, release, single output, remote controls');
  await panel.fill('#channel','@first.room');await panel.click('#connect');
  await panel.waitForFunction(()=>document.querySelector('#roomStatus').textContent==='@first.room · Live');
  await ready('001-team-clash');
  const original=connector;
  const chat=(name,comment)=>connector.emit('chat',{user:{displayId:name,id:name},comment});
  chat('Taylor','A');await active(obs,'Taylor');
  await panel.click('#startVote');
  await obs.waitForFunction(()=>document.querySelector('#stage').contentDocument?.querySelector('#studioVote'));
  chat('Taylor','!1');chat('Red','!2');chat('Taylor','!2');
  await panel.waitForFunction(()=>document.querySelector('#voteText').textContent.includes('!2   2'));
  assert.equal(await obs.evaluate(()=>document.querySelector('#stage').contentWindow.__tiklive.events.filter(e=>/^![12]/.test(e.text)).length),0);
  await panel.waitForFunction(()=>window.__tlPanel.current().slug==='121-pebbleton',null,{timeout:35000});
  await ready('121-pebbleton');
  chat('NewTown','DUCK');await active(obs,'NewTown');
  assert.equal(connector,original);
  assert.equal((await command('status')).gameId,'121-pebbleton');
  console.log('PASS live vote, revised ballots, automatic game switch and stable connection');
  await panel.fill('#channel','second.room');await panel.click('#connect');
  await panel.waitForFunction(()=>document.querySelector('#roomStatus').textContent==='@second.room · Live');
  await ready('121-pebbleton');
  original.emit('chat',{user:{displayId:'Late'},comment:'CAT'});
  chat('Zephyr','CAT');await active(obs,'Zephyr');
  const names=await obs.evaluate(()=>document.querySelector('#stage').contentWindow.__tiklive.events.map(e=>e.viewer.name));
  assert.deepEqual(names,['Zephyr']);
  assert.match(await obs.evaluate(()=>document.querySelector('#stage').contentWindow.TikLive.roomKey('score')),/second\.room/);
  await panel.click('#disconnect');await panel.waitForFunction(()=>document.querySelector('#roomStatus').textContent==='Practice');
  await obs.close();
  await panel.waitForSelector('#monitor',{state:'hidden'});await ready('121-pebbleton');
  await panel.fill('#guest','Oscar');await panel.click('#likes');await active(panel,'Oscar');
  for(const url of ['/local/studio/serve.mjs','/local/reef/voice.mjs','/local/pebbleton/studio/','/.git/config','/studio.test.mjs'])assert.equal((await fetch(base+url)).status,404);
  assert.deepEqual(errors,[]);
  console.log('PASS channel isolation, late events, disconnect, return from OBS and server file protection');
}finally{await browser.close();close()}
