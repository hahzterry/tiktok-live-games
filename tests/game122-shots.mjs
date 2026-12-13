import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT='/home/hatch/workspace/tiktok-live-games';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.vrm':'model/gltf-binary'};
const server=http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split('?')[0]);
 let f=path.join(ROOT,u==='/'?'index.html':u);
 if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d);});});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
let chromium; try{({chromium}=await import('playwright'));}catch{({chromium}=await import(new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs',import.meta.url).href));}
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1080,height:1920}});
page.on('console',m=>console.log('CONSOLE',m.type(),m.text().slice(0,200)));
page.on('pageerror',e=>console.log('PAGEERROR',e.message.slice(0,300)));
await page.goto(`http://127.0.0.1:${port}/games/122-starlight-cafe/?sim=1`);
await page.waitForTimeout(3500);
console.log('STATE1',JSON.stringify(await page.evaluate(()=>window.TikLive&&TikLive.gameState?TikLive.gameState():null)));
console.log('AVATAR',JSON.stringify(await page.evaluate(()=>window.StarAvatar?StarAvatar.state:null)));
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-idle.png'});
await page.evaluate(()=>{TikLive.emit({type:'gift',viewer:{name:'Luna',photoUrl:''},coins:999,giftName:'Lion'});});
await page.waitForTimeout(1400);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-gift.png'});
await page.evaluate(()=>{TikLive.emit({type:'comment',viewer:{name:'Maya',photoUrl:''},text:'SONG please Gigi!'});});
await page.waitForTimeout(1600);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-song.png'});
console.log('STATE2',JSON.stringify(await page.evaluate(()=>{const g=TikLive.getGame&&TikLive.getGame('122-starlight-cafe');return g?g.getState():null;})));
await browser.close(); server.close();
