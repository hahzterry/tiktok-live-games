// Browser integration using local fake credentials and a silent test clip.
import assert from 'node:assert/strict';
import {start} from '../local/studio/serve.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const sample=Buffer.alloc(32044);
sample.write('RIFF');sample.writeUInt32LE(sample.length-8,4);sample.write('WAVEfmt ',8);
sample.writeUInt32LE(16,16);sample.writeUInt16LE(1,20);sample.writeUInt16LE(1,22);
sample.writeUInt32LE(8000,24);sample.writeUInt32LE(16000,28);sample.writeUInt16LE(2,32);
sample.writeUInt16LE(16,34);sample.write('data',36);sample.writeUInt32LE(32000,40);
let requests=[],speech=[];
class Fake {
  handle=''; status='Local';
  start(handle){this.handle=handle;this.status='Live'}
  stop(){this.handle='';this.status='Local'}
}
const app=await start({port:18938,connector:Fake,manorServices:{
  keys:async()=>['fake-chat','fake-voice'],
  route:async(_,data)=>{requests.push(data);return data.viewerText?'First collect three keys.':'ECHO|Double rescues!'},
  speech:async(_,text)=>{speech.push(text);return sample.toString('base64')}
}});
const browser=await chromium.launch(),errors=[];
try{
  const page=async path=>{
    const p=await browser.newPage({viewport:{width:1380,height:920}});
    p.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await p.goto(app.base+path);return p;
  };
  const panel=await page('/#046-midnight-manor');
  const ready=p=>p.waitForFunction(()=>document.querySelector('#stage')?.contentWindow?.__tiklive?.gameId==='046-midnight-manor');
  const perk=p=>p.waitForFunction(()=>document.querySelector('#stage')?.contentWindow?.__tiklive?.state()?.perk==='ECHO');
  await ready(panel);
  await panel.waitForSelector('#talk:enabled');
  assert.equal(requests.length,0);
  await panel.click('#talk');await perk(panel);
  await panel.waitForFunction(()=>document.querySelector('#hostState').textContent.includes('Speaking'));
  assert.equal(requests.length,1);assert.equal(speech.length,1);
  await panel.evaluate(()=>document.querySelector('#stage').contentWindow.TikLive.audio.setMuted(true));
  await panel.waitForFunction(()=>!document.querySelector('#hostState').textContent.includes('Speaking'));
  await panel.fill('#guest','Rae');await panel.fill('#line','2');await panel.click('#try .btn-accent');
  await panel.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.state().players===1);
  assert.equal(requests.length,1);
  await panel.fill('#line','How do I win?');await panel.click('#try .btn-accent');
  await panel.waitForFunction(()=>document.querySelector('#stage').contentWindow.document.querySelector('#line').textContent.includes('Rae'));
  assert.equal(speech.length,1);
  assert.equal(requests.length,2);
  assert.doesNotMatch(JSON.stringify(requests),/Rae|danger|fake-chat/);
  await panel.evaluate(()=>document.querySelector('#stage').contentWindow.TikLive.audio.setMuted(false));
  const obs=await page('/play');await ready(obs);await perk(obs);
  assert.ok(await obs.evaluate(()=>document.querySelector('#stage').contentWindow.document.querySelector('#stage').classList.contains('broadcast')));
  await panel.waitForSelector('#monitor:visible');
  await panel.click('#vaultDemo');
  await obs.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.state().vault?.practice);
  assert.ok(await obs.evaluate(()=>document.querySelector('#stage').contentWindow.document.querySelector('#treasure').hidden===false));
  await panel.fill('#channel','one.room');await panel.click('#connect');
  await panel.waitForFunction(()=>document.querySelector('#talk').getAttribute('aria-pressed')==='false');
  await ready(obs);
  assert.equal(await panel.isVisible('#vaultDemo'),false);
  await panel.click('#talk');await perk(obs);
  await panel.click('#disconnect');
  await panel.waitForFunction(()=>document.querySelector('#talk').getAttribute('aria-pressed')==='false');
  await obs.close();await ready(panel);
  await panel.click('#sample');
  await panel.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive.state().players>=3);
  assert.equal((await fetch(app.base+'/local/studio/warden.mjs')).status,404);
  assert.deepEqual(errors,[]);
  console.log('PASS studio AI opt-in, chat filtering, muted captions, door picks, OBS handoff, disconnect and demo.');
}finally{await browser.close();app.close()}
