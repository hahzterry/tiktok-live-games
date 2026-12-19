// Drives the real dashboard with an isolated loopback room. No external APIs.
import assert from 'node:assert/strict';
import {start} from '../local/studio/serve.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
class Demo {
  handle='';status='Local';
  start(handle){this.handle=handle;this.status='Live'}
  stop(){this.handle='';this.status='Local'}
}
const server=await start({port:18966,connector:Demo});
const b=await chromium.launch();
try{
  const page=await b.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12500);
  const click=id=>page.click('#'+id);
  const section=name=>page.click('[data-tab="'+name+'"]');
  const ready=slug=>page.waitForFunction(id=>window.__tlPanel?.bridgeReady()&&window.__tlPanel.current().slug===id,slug);
  const dims=async (width,height)=>{
    await page.setViewportSize({width,height});
    await page.waitForTimeout(165);
    const overflow=await page.evaluate(()=>['topbar','layout','stageActions','tabs','manageCol','settingsCol','statusCol','gamesCol']
      .filter(id=>{const el=document.getElementById(id);return el.scrollWidth>el.clientWidth+1}));
    assert.deepEqual(overflow,[],width+'px horizontal overflow in '+overflow.join(', '));
  };
  await page.goto(server.base+'/#121-pebbleton');await ready('121-pebbleton');
  assert.equal(await page.locator('#gameList .game').count(),122);
  assert.equal(await page.locator('#gameList .game').first().getAttribute('data-slug'),'121-pebbleton');
  assert.ok(await page.locator('#stageWrap').evaluate(e=>e.offsetHeight>innerHeight*.7));
  await click('btnFav');await page.click('[data-list=favorites]');
  assert.equal(await page.locator('#gameList .game').count(),1);
  await page.click('[data-list=all]');await click('collapse');await page.keyboard.press('/');
  await page.fill('#q','pebbleton');assert.equal(await page.locator('#gameList .game').count(),1);
  await page.fill('#q','');await click('btnMute');await page.waitForSelector('#btnMute[aria-pressed=true]');
  await click('btnMute');await page.waitForSelector('#btnMute[aria-pressed=false]');
  await click('btnPause');await page.waitForSelector('#pauseFlag:visible');await click('btnPause');
  await page.waitForSelector('#pauseFlag',{state:'hidden'});
  await click('caseDemo');await page.fill('#guest','Max');
  await page.click('[data-guess="1"]');await page.click('[data-guess="3"]');
  await click('gift');await click('joinTest');
  await page.waitForFunction(()=>document.querySelector('#stage').contentWindow.__tiklive?.state()?.mystery?.counts[2]===1);
  await section('status');await page.waitForSelector('#eventLog li[data-cat=gift]');
  await page.click('[data-logfilter=gift]');
  assert.equal(await page.locator('#eventLog li:visible').count(),1);
  await section('settings');await click('scopeGame');await page.locator('#settingsCol summary').first().click();
  await page.fill('#f-smallMax','30');await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>__tlPanel.effective('121-pebbleton').tierThresholds.smallMax),30);
  await click('btnClearOverrides');await page.click('#confirmAction button[value=cancel]');
  assert.equal(await page.evaluate(()=>__tlPanel.effective('121-pebbleton').tierThresholds.smallMax),30);
  await click('btnClearOverrides');await click('confirmButton');
  await page.waitForSelector('#btnClearOverrides',{state:'hidden'});
  await dims(390,844);await section('games');await page.fill('#q','111');await page.click('#gameList .game');
  await ready('111-aquarium');await section('manage');await page.waitForSelector('#shark:visible');
  await click('btnReset');await page.keyboard.press('Escape');
  await page.fill('#channel','example.viewer.longname');await click('connect');
  await page.waitForFunction(()=>document.querySelector('#roomStatus').textContent.includes('Live'));
  await page.waitForSelector('#try',{state:'hidden'});
  for(const [w,h] of [[360,780],[600,850],[900,960],[961,670],[1120,730],[1366,768],[1728,1080]])await dims(w,h);
  await page.fill('#q','121');await page.click('#gameList .game');
  await page.click('#confirmAction button[value=cancel]');await ready('111-aquarium');
  await page.click('#gameList .game');await click('confirmButton');await ready('121-pebbleton');
  await click('disconnect');await page.waitForSelector('#try:visible');
  assert.deepEqual(errors,[]);
  console.log('PASS library, stage, audio, practice, event log, overrides, live safeguards and responsive layout.');
}finally{await b.close();server.close()}
