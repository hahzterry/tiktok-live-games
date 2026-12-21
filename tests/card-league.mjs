import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1080,height:1920}});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8901/games/123-card-league/');
 await page.waitForFunction(()=>Boolean(window.__tiklive));
 await page.evaluate(()=>{
  const emit=(name,text)=>window.TikLive.emit({type:'comment',viewer:{name},text});
  emit('Ava','BOLT');emit('Ava','ORBIT');emit('Mika','WAVE');
  window.TikLive.emit({type:'gift',viewer:{name:'Kai'},coins:999});
 });
 const state=await page.evaluate(()=>window.__tiklive.state());console.log(state);
 assert.equal(state.total,2);assert.deepEqual(state.votes,{BOLT:1,ORBIT:0,WAVE:1});
 await page.screenshot({path:'/tmp/livemini-card-league.png'});
 await page.goto('http://127.0.0.1:8901/collectibles/');
 await page.fill('#name','Ava');
 await page.selectOption('#crew','ORBIT');await page.selectOption('#finish','textured');
 assert.equal(await page.textContent('#preview-name'),'Ava');assert.equal(await page.textContent('#price'),'$24.99');
 await page.route('**/api/cards?action=checkout',r=>r.fulfill({json:{error:'Test: commerce not configured'},status:503}));
 await page.check('#consent');await page.click('#checkout');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Test: commerce'));
 assert.equal(await page.isEnabled('#checkout'),true);
 await page.goto('http://127.0.0.1:8901/collectibles/verify.html#'+'x'.repeat(43));
 assert.deepEqual(errors,[]);
 console.log('PASS browser game votes, gift isolation, preview, checkout error and verify UI');
}finally{await browser.close();}
