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
let errors=0; const fails=[];
page.on('console',m=>{if(m.type()==='error'){errors++;console.log('CONSOLE',m.text().slice(0,300))}});
page.on('pageerror',e=>{errors++;console.log('PAGEERROR',e.message.slice(0,300))});
const ev=(e)=>page.evaluate((x)=>TikLive.emit(x),e);
const cm=(name,text)=>ev({type:'comment',viewer:{name,photoUrl:''},text});
const state=async()=>page.evaluate(()=>window.__tiklive.state());
const box=async(sel)=>page.evaluate((s)=>{const e=document.querySelector(s);
  if(!e)return null;const r=e.getBoundingClientRect();
  return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};},sel);
const overlap=(a,b)=>a&&b&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const check=(label,ok,extra='')=>{console.log((ok?'PASS ':'FAIL ')+label+' '+extra);
  if(!ok)fails.push(label);};
const shot=async(n)=>{await page.screenshot({path:`/home/hatch/workspace/your_files/game122-pass4-${n}.png`});
  console.log(n.toUpperCase(),JSON.stringify(await state()));};
const WORDS={a:'aurora',b:'bubble',c:'cafe',d:'dance',e:'encore',f:'fortune',
  g:'galaxy',h:'honey',i:'iris',j:'jazz',k:'karaoke',l:'latte',m:'moonbeam',
  n:'nebula',o:'order',p:'sparkle',q:'quest',r:'rainbow',s:'starlight',
  t:'twinkle',u:'umbrella',v:'velvet',w:'waltz',x:'xylophone',y:'yellow',z:'zebra'};
// note: p-word must start with p
WORDS.p='peppermint';

await page.goto(`http://127.0.0.1:${port}/games/122-starlight-cafe/`);
await page.waitForTimeout(3400);
await cm('Maya','hello café, love the vibe tonight!');
await cm('Leo','CLAIM');
await page.waitForTimeout(700);
let st=await state();
check('claim counted',st.claims===1,JSON.stringify(st.claims));
check('hype building',st.hype>0,'hype='+st.hype);
const promptBox=await box('.sc-prompt');
check('prompt one line',promptBox.h<84,JSON.stringify(promptBox));
const feedBox=await box('#sc-feed');
check('feed clear of hair (x>=834)',feedBox.x>=834,JSON.stringify(feedBox));
await shot('idle');

// HELP card
await cm('Ana','HELP please'); await page.waitForTimeout(700);
st=await state(); check('help active',st.helpActive===true);
await shot('help');

// dedication song
await page.waitForTimeout(5600);
await cm('Jay','SONG FOR Maya'); await page.waitForTimeout(900);
st=await state();
check('dedication performed',st.dedications>=1&&st.songs>=1,
  `dedications=${st.dedications} songs=${st.songs} line=${st.lastLine}`);
await shot('dedication');

// word chain mini (forced kind), two valid links
await page.waitForTimeout(5600);
await cm('Theo','GAME CHAIN'); await page.waitForTimeout(700);
st=await state(); check('chain mini active',st.miniKind==='chain',st.miniKind);
for(let i=0;i<2;i++){
  const body=await page.evaluate(()=>document.getElementById('sc-mini-body').textContent);
  const m=body.match(/starts? with "([A-Z])"/i)||body.match(/starting with "([A-Z])"/i);
  const letter=(m?m[1]:'s').toLowerCase();
  const ALT={e:'electric',a:'apple',s:'sakura',t:'tempo',y:'yogurt',o:'ocean',m:'melody',n:'nectar',r:'rhythm',l:'lemon'};
  await cm(['Rin','Kim'][i],i&&ALT[letter]?ALT[letter]:WORDS[letter]);
  await page.waitForTimeout(600);
}
st=await state();
check('chain advanced x2',st.chain===2,'chain='+st.chain+' best='+st.chainBest);
await shot('chain');

// spotlight a recent chatter
await cm('Noor','SPOTLIGHT'); await page.waitForTimeout(800);
st=await state(); check('spotlight counted',st.spotlightCount===1);
await shot('spotlight');

// hype flood + finale: MVP vs cast chips, countdown vs Mochi geometry
for(let i=0;i<14;i++) await cm('Fan'+i,'hype hype café love!');
await ev({type:'gift',viewer:{name:'Luna',photoUrl:''},coins:999,giftName:'Lion'});
await ev({type:'like',viewer:{name:'Tapper',photoUrl:''},count:400});
await page.waitForTimeout(900);
st=await state();
check('hype tier up',st.hype>=30,`hype=${st.hype} tier=${st.hypeTier} mult=${st.hypeMult}`);
await page.waitForTimeout(5600); // VIP card + chain expire; encore still live
await cm('HostFan','FINALE please'); await page.waitForTimeout(1600);
const mvp=await box('#tl-fu-mvp'), cast=await box('#sc-cast'),
  cd=await box('#sc-cd'), evt=await box('#sc-event');
console.log('BOXES',JSON.stringify({mvp,cast,cd,evt}));
check('MVP clear of cast chips',!overlap(mvp,cast));
check('MVP stack in top zone (y<600)',mvp.y<600,'mvp y='+mvp.y);
check('MVP clear of event chip',!overlap(mvp,evt));
check('countdown clear of Mochi (bottom<800, right<280)',
  cd.y+cd.h<800&&cd.x+cd.w<280,JSON.stringify(cd));
st=await state(); check('finale countdown running',!!st.countdown,st.countdown);
await shot('finale');

console.log('ERRORS',errors,'FAILS',fails.length,fails.join(','));
await browser.close(); server.close();
if(errors||fails.length) process.exit(1);
