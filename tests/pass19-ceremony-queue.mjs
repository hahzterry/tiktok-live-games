// Pass-19 ceremony queue proof: card yielded to a modal waits, queued
// big-gift card shows after. node tests/pass19-ceremony-queue.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const cand=[process.env.PLAYWRIGHT_MODULE,new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs',import.meta.url).href].filter(Boolean);
  for(const c of cand){try{({chromium}=await import(c));break}catch{}}
  if(!chromium) throw new Error('Playwright not found');
}
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
const server=http.createServer((req,res)=>{let fp=path.join(ROOT,decodeURIComponent(req.url.split('?')[0]));
  if(fs.existsSync(fp)&&fs.statSync(fp).isDirectory())fp=path.join(fp,'index.html');
  fs.readFile(fp,(e,d)=>{if(e){res.writeHead(404);res.end()}else{res.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'application/octet-stream'});res.end(d)}})});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const browser=await chromium.launch({args:['--use-gl=swiftshader']});
const page=await browser.newPage({viewport:{width:540,height:960}});
await page.goto(`http://127.0.0.1:${port}/games/001-team-clash/`,{waitUntil:'load'});
await page.waitForTimeout(900);
const probe=()=>page.evaluate(()=>{const p=window.TikLive.featuresUI.pass16Probe();
  const c=document.getElementById('tl-fu-ceremony');
  return {...p,cards:window.__tikliveCards,yielded:c.classList.contains('tl-card-yielded'),text:c.textContent.slice(0,90)}});
await page.evaluate(()=>{
  const stage=document.getElementById('stage');
  const m=document.createElement('div');m.id='p19-modal';m.setAttribute('data-tl-card','3');
  m.style.cssText='position:absolute;left:200px;top:600px;width:680px;height:300px;background:#222;color:#fff;z-index:60;font-size:48px';
  m.textContent='MODAL';stage.appendChild(m);
  const v=n=>({name:n,photoUrl:''});
  window.TikLive.emit({type:'gift',viewer:v('FirstWhale'),coins:999,giftName:'Lion'});
  window.TikLive.emit({type:'gift',viewer:v('SecondWhale'),coins:999,giftName:'Lion'});
});
await page.waitForTimeout(900);
console.log('during modal',JSON.stringify(await probe()));
await page.evaluate(()=>document.getElementById('p19-modal').remove());
await page.waitForTimeout(700);
console.log('after modal (first should show)',JSON.stringify(await probe()));
await page.waitForTimeout(3400);
console.log('after 2.8s (second should show)',JSON.stringify(await probe()));
await browser.close();server.close();
