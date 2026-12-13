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
let errors=0;
page.on('console',m=>{if(m.type()==='error'){errors++;console.log('CONSOLE',m.text().slice(0,300))}});
page.on('pageerror',e=>{errors++;console.log('PAGEERROR',e.message.slice(0,300))});
const ev=(e)=>page.evaluate((x)=>TikLive.emit(x),e);
const cm=(name,text)=>ev({type:'comment',viewer:{name,photoUrl:''},text});
const state=async()=>page.evaluate(()=>window.__tiklive.state());
const shot=async(n)=>{await page.screenshot({path:`/home/hatch/workspace/your_files/game122-pass3-${n}.png`});
  console.log(n.toUpperCase(),JSON.stringify(await state()));};
await page.goto(`http://127.0.0.1:${port}/games/122-starlight-cafe/`);
await page.waitForTimeout(3400);
await cm('Maya','hello café, love the holiday vibe!');
await page.waitForTimeout(700);
await shot('idle');
// poll card (left column) + votes
await cm('Omar','POLL please'); await page.waitForTimeout(600);
await cm('Tara','1'); await cm('Ben','2'); await cm('Ivy','1');
await page.waitForTimeout(700);
await shot('poll');
// gift unlocks crown accessory + badges; solo spotlight
await ev({type:'gift',viewer:{name:'Luna',photoUrl:''},coins:999,giftName:'Lion'});
await page.waitForTimeout(900);
await cm('Mia','SOLO FERN'); await page.waitForTimeout(6500);
await shot('solo');
// leaderboard with badges/streaks
await cm('Noor','BOARD'); await page.waitForTimeout(800);
await shot('board');
// photo mode frame after countdown
await page.waitForTimeout(9500);
await cm('Sam','PHOTO time'); await page.waitForTimeout(4200);
await shot('photo');
// raid walk-ins parade + finale countdown
await page.waitForTimeout(7000);
await cm('RaidQueen','RAID incoming!'); await page.waitForTimeout(1600);
await shot('raid');
await cm('HostFan','FINALE please'); await page.waitForTimeout(2600);
await shot('finale');
console.log('ERRORS',errors);
await browser.close(); server.close();
if(errors) process.exit(1);
