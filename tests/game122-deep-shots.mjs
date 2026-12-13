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
page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,300))});
page.on('pageerror',e=>console.log('PAGEERROR',e.message.slice(0,300)));
const ev=(e)=>page.evaluate((x)=>TikLive.emit(x),e);
const cm=(name,text)=>ev({type:'comment',viewer:{name,photoUrl:''},text});
const state=async()=>page.evaluate(()=>window.__tiklive.state());
await page.goto(`http://127.0.0.1:${port}/games/122-starlight-cafe/`);
await page.waitForTimeout(3200);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-deep-idle.png'});
console.log('IDLE',JSON.stringify(await state()));
// queue + duet: song performs, queue others
await cm('Maya','SONG please'); await page.waitForTimeout(600);
await cm('Leo','DANCE please'); await cm('Zahra','JOKE please');
await cm('Rin','SING la la'); await cm('Ana','SING harmony');
await page.waitForTimeout(900);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-deep-duet.png'});
console.log('DUET',JSON.stringify(await state()));
// gift combo + walkins + tip jar
await ev({type:'gift',viewer:{name:'Luna',photoUrl:''},coins:250,giftName:'Galaxy'});
await page.waitForTimeout(500);
await ev({type:'gift',viewer:{name:'Kenji',photoUrl:''},coins:250,giftName:'Galaxy'});
await page.waitForTimeout(1400);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-deep-combo.png'});
console.log('COMBO',JSON.stringify(await state()));
// vote: need 3rd performed song; wait queue drain then songs
await page.waitForTimeout(11500);
await cm('Ivy','SONG again'); await page.waitForTimeout(6000);
await cm('Jay','SONG vote time'); await page.waitForTimeout(800);
await cm('Kim','1'); await cm('Sam','2'); await cm('Noor','1');
await page.waitForTimeout(700);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-deep-vote.png'});
console.log('VOTE',JSON.stringify(await state()));
// mini-game + theme
await page.waitForTimeout(15500);
await cm('Theo','THEME neon'); await page.waitForTimeout(700);
await cm('Ken','GAME time'); await page.waitForTimeout(900);
await page.screenshot({path:'/home/hatch/workspace/your_files/game122-deep-mini.png'});
console.log('MINI',JSON.stringify(await state()));
await browser.close(); server.close();
